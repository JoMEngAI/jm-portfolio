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
    removeAttribute(name) { delete this.attrs[name]; },
    focus() {},
    append() {},
    querySelector() { return this.child || (this.child = element()); },
  };
}
const elements = {};
["#stage", "#scene-mount", "#node-layer", "#scene-status", "#sound-toggle", "#start-3d", "#enter", "main"]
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
  querySelectorAll: selector => (selector === "[data-stop]" ? fakePanels : []),
};
if (GATE) document.documentElement.classList.add("awaiting-enter", "intro-pending");
class URLSearchParams { get() { return null; } }
let plays = 0, blockSound = false;
class Audio {
  constructor() { this.muted = false; }
  play() {
    if (!this.muted) plays++;
    return blockSound ? Promise.reject(new Error("blocked")) : Promise.resolve();
  }
  pause() {}
}
function requestAnimationFrame(callback) { callback(); }
class ResizeObserver { observe() {} }
const console = { warn() {} };
let loads = 0, disposals = 0, failLoad = false, failureCallback, impact, finishIntro, lastProgress = null, introPlayed = 0;
async function loadSceneForTest() {
  loads++;
  if (failLoad) throw new Error("Simulated module failure");
  return { createScene(mount, onFailure) {
    failureCallback = onFailure;
    return {
      setProgress(f) { lastProgress = f; },
      setLayout() {},
      setNodes() {},
      select() {},
      showPositions() {},
      playIntro(onImpact) { introPlayed++; impact = onImpact; return new Promise(r => { finishIntro = r; }); },
      dispose() { disposals++; },
    };
  } };
}
"""


class Controller(unittest.TestCase):
    def setup_context(self, reduced=False, fail=False, block_sound=False, gate=True):
        self.js = quickjs.Context()
        main = (ROOT / "main.js").read_text()
        self.assertIn('await import("./scene.js")', main)
        main = "\n".join(line for line in main.splitlines() if not line.startswith("import "))
        main = main.replace('await import("./scene.js")', "await loadSceneForTest()")
        main = main.replace("import.meta.url", '"http://test/diamond/main.js"')
        for module in ("scroll-state.mjs", "nodes.mjs", "content.js"):
            self.js.eval((ROOT / module).read_text().replace("export ", ""))
        self.js.eval("class URL { constructor(p, base) { this.href = base + '/../' + p; } }")
        self.js.eval(HARNESS.replace("INITIAL_REDUCED", str(reduced).lower()).replace("GATE", str(gate and not reduced).lower()))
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

    def test_question_waits_then_yes_plays_the_drop(self):
        self.setup_context()
        self.assertEqual(self.js.eval("loads"), 1)  # loaded behind the question
        self.assertEqual(self.mode(), "interactive")
        self.assertTrue(self.root_has("awaiting-enter"))
        self.assertEqual(self.js.eval("introPlayed"), 0)  # nothing falls until "Yes"
        self.js.eval('elements["#enter"].listeners.click()')
        self.drain()
        self.assertFalse(self.root_has("awaiting-enter"))
        self.assertTrue(self.root_has("intro-pending"))  # white screen while it falls
        self.assertEqual(self.js.eval("introPlayed"), 1)
        self.assertEqual(self.js.eval("plays"), 0)  # the unlock play is muted
        self.js.eval("impact()")
        self.drain()
        self.assertEqual(self.js.eval("plays"), 1)  # landing sound on impact
        self.assertTrue(self.root_has("intro-pending"))  # pause on the stone alone
        self.js.eval("finishIntro()")
        self.drain()
        self.assertFalse(self.root_has("intro-pending"))

    def test_blocked_audio_turns_sound_toggle_off(self):
        self.setup_context(block_sound=True)
        self.js.eval('elements["#enter"].listeners.click()')
        self.drain()
        self.js.eval("impact()")
        self.drain()
        self.assertEqual(self.js.eval('elements["#sound-toggle"].attrs["aria-pressed"]'), "false")
        self.assertFalse(self.js.eval('elements["#sound-toggle"].hidden'))

    def test_scroll_drives_scene_progress_with_holds(self):
        self.setup_context()
        # Anchors sit at 0, 1100, 2100, ... (panel centres); stop 5 is at 5100.
        for y, expected in ((5100, 5.0), (5350, 5.0), (5600, 5.5), (5850, 6.0), (2600, 2.5)):
            with self.subTest(scroll=y):
                self.js.eval(f"window.scrollY = {y}; window.listeners.scroll()")
                self.assertAlmostEqual(self.js.eval("lastProgress"), expected, places=6)

    def test_reduced_motion_does_not_auto_load(self):
        self.setup_context(reduced=True)
        self.assertEqual(self.js.eval("loads"), 0)
        self.assertEqual(self.mode(), "static")
        self.assertFalse(self.root_has("awaiting-enter"))
        self.assertFalse(self.js.eval('elements["#start-3d"].hidden'))
        self.js.eval('elements["#start-3d"].listeners.click()')
        self.drain()
        self.assertEqual(self.js.eval("loads"), 1)
        self.assertEqual(self.js.eval("introPlayed"), 0)  # opt-in skips the falling intro

    def test_module_failure_removes_question_and_keeps_static_page(self):
        self.setup_context(fail=True)
        self.assertEqual(self.mode(), "static")
        self.assertFalse(self.root_has("awaiting-enter"))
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
