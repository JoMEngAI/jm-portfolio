"""Exercise the production controller with a fake DOM and injected module loader.

These are unit tests, not substitutes for browser/WebGL acceptance checks.
Only the ES imports are replaced; actual main.js control flow is executed.
"""
from pathlib import Path
import unittest

import quickjs

ROOT = Path(__file__).resolve().parents[1]
HARNESS = """
const elements = {};
function element() {
  return {
    hidden: true, disabled: false, textContent: "", dataset: {}, listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
  };
}
["#explore", "#scene-container", "#scene-status", "#angle-value",
 "#layer-label", "#scene-mount", "main"].forEach(id => elements[id] = element());
const fakeChapters = [0, 400, 800, 1200, 1600, 2000, 2400, 2800].map(top => ({
  getBoundingClientRect: () => ({ top: top - window.scrollY }),
}));
const media = {
  matches: INITIAL_REDUCED,
  addEventListener(name, callback) { this.change = callback; },
};
const window = {
  scrollY: 0, innerHeight: 800, listeners: {},
  matchMedia: () => media,
  addEventListener(name, callback) { this.listeners[name] = callback; },
};
const document = {
  querySelector: id => elements[id],
  querySelectorAll: () => fakeChapters,
};
function requestAnimationFrame(callback) { callback(); }
class ResizeObserver { observe() {} }
const console = { warn() {} };
let loads = 0, renders = 0, disposals = 0, failLoad = false, failureCallback;
async function loadSceneForTest() {
  loads++;
  if (failLoad) throw new Error("Simulated module failure");
  return {createScene(mount, onFailure) {
    failureCallback = onFailure;
    return {
      render(state) { renders++; },
      dispose() { disposals++; },
    };
  }};
}
"""


class LoadingController(unittest.TestCase):
    def setup_context(self, reduced=False):
        self.js = quickjs.Context()
        mapping = (ROOT / "scroll-state.mjs").read_text().replace("export ", "")
        main = (ROOT / "main.js").read_text()
        self.assertIn('await import("./scene.js")', main)
        main = main.replace('import { sampleScroll } from "./scroll-state.mjs";', "")
        main = main.replace('await import("./scene.js")', "await loadSceneForTest()")
        self.js.eval(mapping)
        self.js.eval(HARNESS.replace("INITIAL_REDUCED", str(reduced).lower()))
        self.js.eval(main)

    def drain(self):
        for _ in range(30):
            if not self.js.execute_pending_job():
                break

    def click(self):
        self.js.eval('elements["#explore"].listeners.click()')
        self.drain()

    def test_no_scene_load_before_click(self):
        self.setup_context()
        self.assertEqual(self.js.eval("loads"), 0)
        self.assertFalse(self.js.eval('elements["#explore"].hidden'))
        self.click()
        self.assertEqual(self.js.eval("loads"), 1)
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "interactive")
        self.assertGreater(self.js.eval("renders"), 0)

    def test_reduced_motion_prevents_module_load(self):
        self.setup_context(reduced=True)
        self.click()
        self.assertEqual(self.js.eval("loads"), 0)
        self.assertTrue(self.js.eval('elements["#explore"].hidden'))
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "reduced")

    def test_module_failure_keeps_fallback_and_allows_retry(self):
        self.setup_context()
        self.js.eval("failLoad = true")
        self.click()
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "unavailable")
        self.assertFalse(self.js.eval('elements["#explore"].disabled'))
        self.assertEqual(self.js.eval('elements["#explore"].textContent'), "Retry 3D")
        self.js.eval("failLoad = false")
        self.click()
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "interactive")

    def test_reduced_motion_disposes_active_scene(self):
        self.setup_context()
        self.click()
        self.js.eval("media.matches = true; media.change()")
        self.assertEqual(self.js.eval("disposals"), 1)
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "reduced")

    def test_context_loss_restores_fallback(self):
        self.setup_context()
        self.click()
        self.js.eval("failureCallback()")
        self.assertEqual(self.js.eval("disposals"), 1)
        self.assertEqual(self.js.eval('elements["#scene-container"].dataset.mode'), "unavailable")
        self.assertEqual(self.js.eval('elements["#explore"].textContent'), "Retry 3D")


if __name__ == "__main__":
    unittest.main(verbosity=2)
