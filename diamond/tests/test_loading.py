"""Exercise the real main.js controller with a fake DOM and injected scene loader.

These are unit tests, not substitutes for real-browser WebGL checks.
Only the ES imports are replaced; main.js control flow runs unchanged.
"""
from pathlib import Path
import unittest

import quickjs

ROOT = Path(__file__).resolve().parents[1]
HARNESS = """
function classList() {
  const set = new Set();
  return { add: (...n) => n.forEach(x => set.add(x)), remove: (...n) => n.forEach(x => set.delete(x)),
           contains: n => set.has(n) };
}
function element() {
  return {
    hidden: true, textContent: "", dataset: {}, listeners: {}, attrs: {}, style: { setProperty() {} },
    classList: classList(),
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attrs[name] = value; },
    querySelector() { return this.child || (this.child = element()); },
  };
}
const elements = {};
["#stage", "#scene-mount", "#scene-status", "#sound-toggle", "#start-3d", "main"]
  .forEach(id => elements[id] = element());
const fakePanels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({
  getBoundingClientRect: () => ({ top: i * 1000 - window.scrollY, height: 1000 }),
  querySelector: () => (i > 0 && i < 9 ? element() : null),
}));
const reducedMedia = { matches: INITIAL_REDUCED, addEventListener(n, cb) { this.change = cb; } };
const wideMedia = { matches: true, addEventListener() {} };
const window = {
  scrollY: 0, innerHeight: 800, listeners: {}, location: { search: "" },
  matchMedia: q => (q.includes("reduce") ? reducedMedia : wideMedia),
  addEventListener(name, callback) { this.listeners[name] = callback; },
  scrollTo(x, y) { this.scrollY = y; },
};
const document = {
  documentElement: { classList: classList(), scrollHeight: 10000, style: { setProperty() {} } },
  body: { classList: classList() },
  querySelector: id => elements[id],
  querySelectorAll: () => fakePanels,
};
document.documentElement.classList.add("intro-pending");
class URLSearchParams { get() { return null; } }
let plays = 0, blockSound = false;
class Audio {
  play() { plays++; return blockSound ? Promise.reject(new Error("blocked")) : Promise.resolve(); }
}
function requestAnimationFrame(callback) { callback(); }
class ResizeObserver { observe() {} }
const console = { warn() {} };
let loads = 0, disposals = 0, failLoad = false, failureCallback, impact, lastProgress = null, introPlayed = 0;
async function loadSceneForTest() {
  loads++;
  if (failLoad) throw new Error("Simulated module failure");
  return { createScene(mount, onFailure) {
    failureCallback = onFailure;
    return {
      setProgress(f) { lastProgress = f; },
      setLayout() {},
      playIntro(onImpact) { introPlayed++; impact = onImpact; return new Promise(() => {}); },
      dispose() { disposals++; },
    };
  } };
}
"""


class Controller(unittest.TestCase):
    def setup_context(self, reduced=False, fail=False, block_sound=False):
        self.js = quickjs.Context()
        mapping = (ROOT / "scroll-state.mjs").read_text().replace("export ", "")
        main = (ROOT / "main.js").read_text()
        self.assertIn('await import("./scene.js")', main)
        main = main.replace('import { progressAt, journeyState } from "./scroll-state.mjs";', "")
        main = main.replace('await import("./scene.js")', "await loadSceneForTest()")
        self.js.eval(mapping)
        self.js.eval(HARNESS.replace("INITIAL_REDUCED", str(reduced).lower()))
        self.js.eval(f"failLoad = {str(fail).lower()}; blockSound = {str(block_sound).lower()};")
        self.js.eval(main)
        self.drain()

    def drain(self):
        for _ in range(40):
            if not self.js.execute_pending_job():
                break

    def mode(self):
        return self.js.eval('elements["#stage"].dataset.mode')

    def root_has(self, name):
        return self.js.eval(f'document.documentElement.classList.contains("{name}")')

    def test_arrival_loads_3d_and_plays_falling_intro(self):
        self.setup_context()
        self.assertEqual(self.js.eval("loads"), 1)
        self.assertEqual(self.mode(), "interactive")
        self.assertEqual(self.js.eval("introPlayed"), 1)
        self.assertTrue(self.root_has("intro-pending"))  # white screen while it falls
        self.js.eval("impact()")
        self.drain()
        self.assertEqual(self.js.eval("plays"), 1)  # landing sound on impact
        self.assertFalse(self.root_has("intro-pending"))

    def test_blocked_audio_turns_sound_toggle_off(self):
        self.setup_context(block_sound=True)
        self.js.eval("impact()")
        self.drain()
        self.assertEqual(self.js.eval('elements["#sound-toggle"].attrs["aria-pressed"]'), "false")
        self.assertFalse(self.js.eval('elements["#sound-toggle"].hidden'))

    def test_scroll_drives_scene_progress(self):
        self.setup_context()
        self.js.eval("window.scrollY = 5100; window.listeners.scroll()")
        self.assertAlmostEqual(self.js.eval("lastProgress"), 5.0, places=6)
        self.js.eval("window.scrollY = 2600; window.listeners.scroll()")
        self.assertAlmostEqual(self.js.eval("lastProgress"), 2.5, places=6)

    def test_reduced_motion_does_not_auto_load(self):
        self.setup_context(reduced=True)
        self.assertEqual(self.js.eval("loads"), 0)
        self.assertEqual(self.mode(), "static")
        self.assertFalse(self.js.eval('elements["#start-3d"].hidden'))
        self.js.eval('elements["#start-3d"].listeners.click()')
        self.drain()
        self.assertEqual(self.js.eval("loads"), 1)
        self.assertEqual(self.js.eval("introPlayed"), 0)  # opt-in skips the falling intro

    def test_module_failure_keeps_readable_static_page(self):
        self.setup_context(fail=True)
        self.assertEqual(self.mode(), "static")
        self.assertFalse(self.root_has("intro-pending"))
        self.assertTrue(self.js.eval('elements["#sound-toggle"].hidden'))

    def test_context_loss_and_reduced_motion_dispose_scene(self):
        self.setup_context()
        self.js.eval("failureCallback()")
        self.assertEqual(self.js.eval("disposals"), 1)
        self.assertEqual(self.mode(), "static")
        self.setup_context()
        self.js.eval("reducedMedia.matches = true; reducedMedia.change()")
        self.assertEqual(self.js.eval("disposals"), 1)
        self.assertEqual(self.mode(), "static")


if __name__ == "__main__":
    unittest.main(verbosity=2)
