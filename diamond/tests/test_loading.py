"""Exercise the real main.js controller with a fake DOM and injected scene loader.

These are unit tests, not substitutes for real-browser WebGL checks.
Only the ES imports are replaced; main.js control flow runs unchanged.
"""
from pathlib import Path
import re
import unittest

import quickjs

ROOT = Path(__file__).resolve().parents[1]
HARNESS = """
function classList() {
  const set = new Set();
  return { add: (...n) => n.forEach(x => set.add(x)), remove: (...n) => n.forEach(x => set.delete(x)),
           contains: n => set.has(n), toggle: (n, on) => (on ? set.add(n) : set.delete(n)) };
}
let focused = null;
function element(tag = "div") {
  return {
    tagName: tag.toUpperCase(), hidden: false, textContent: "", dataset: {}, listeners: {}, attrs: {},
    style: { setProperty() {} }, classList: classList(), children: [], parentElement: null,
    addEventListener(name, callback) { this.listeners[name] = callback; },
    removeEventListener(name, callback) { if (this.listeners[name] === callback) delete this.listeners[name]; },
    setAttribute(name, value) { this.attrs[name] = value; },
    removeAttribute(name) { delete this.attrs[name]; },
    focus() { focused = this; },
    append(...kids) { kids.forEach(k => { k.parentElement = this; this.children.push(k); }); },
    replaceChildren(...kids) { this.children = []; this.append(...kids); },
    closest() { return this.card; },
    querySelector(selector) {
      if (selector === ".node-back") return this.children[0];
      return this.child || (this.child = element());
    },
  };
}
const elements = {};
["#stage", "#scene-mount", "#node-layer", "#scene-status", "#sound-toggle", "#start-3d", "#enter", "#enter-silent", "main"]
  .forEach(id => elements[id] = element());
const fakePanels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({
  getBoundingClientRect: () => ({ top: i * 1000 - window.scrollY, height: 1000 }),
  querySelector: () => (i > 0 && i < 9 ? element() : null),
}));
const boxes = [1, 2, 3, 4, 5, 6, 7, 8].map(n => {
  const box = element();
  box.dataset.layer = String(n);
  box.card = element();
  box.append(element("p")); // stands in for the no-JavaScript copy in index.html
  return box;
});
const reducedMedia = { matches: INITIAL_REDUCED, addEventListener(n, cb) { this.change = cb; } };
const wideMedia = { matches: true, addEventListener() {} };
const window = {
  scrollY: 0, innerHeight: 800, listeners: {}, location: { search: "" },
  matchMedia: q => (q.includes("reduce") ? reducedMedia : wideMedia),
  addEventListener(name, callback) { this.listeners[name] = callback; },
  scrollTo(x, y) { this.scrollY = typeof x === "object" ? x.top : y; },
};
const document = {
  documentElement: { classList: classList(), scrollHeight: 10000, clientHeight: 800, style: { setProperty() {} } },
  body: { classList: classList() },
  querySelector: id => elements[id],
  querySelectorAll: selector => (selector === "[data-stop]" ? fakePanels : selector === ".nodes[data-layer]" ? boxes : []),
  createElement: tag => element(tag),
  hidden: false, listeners: {},
  addEventListener(name, callback) { this.listeners[name] = callback; },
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
const amb = { enabled: false, inside: false, lowered: false, hidden: false, unlocks: 0, insideChanges: 0 };
function createAmbience(url) {
  amb.url = url;
  return {
    unlock() { amb.unlocks++; },
    setEnabled(on) { amb.enabled = on; },
    setInside(on) { if (on !== amb.inside) amb.insideChanges++; amb.inside = on; },
    setLowered(on) { amb.lowered = on; },
    setHidden(on) { amb.hidden = on; },
    wake() { amb.wakes = (amb.wakes || 0) + 1; },
  };
}
function requestAnimationFrame(callback) { callback(); }
class ResizeObserver { observe() {} }
const console = { warn() {} };
let selections = [], sceneOptions = null;
let loads = 0, disposals = 0, failLoad = false, failureCallback, impact, finishIntro, lastProgress = null, introPlayed = 0;
async function loadSceneForTest() {
  loads++;
  if (failLoad) throw new Error("Simulated module failure");
  return { createScene(mount, onFailure, options) {
    failureCallback = onFailure;
    sceneOptions = options;
    return {
      setProgress(f) { lastProgress = f; },
      setLayout() {},
      setNodes() {},
      select(layer, index, opts) { selections.push(layer === null ? null : [layer, index, opts.turn]); },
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
        self.assertRegex(main, r'await import\("\./scene\.js(\?v=[\w.-]+)?"\)')
        main = "\n".join(line for line in main.splitlines() if not line.startswith("import "))
        main = re.sub(r'await import\("\./scene\.js[^"]*"\)', "await loadSceneForTest()", main)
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

    def scroll_to(self, y):
        self.js.eval(f"window.scrollY = {y}; window.listeners.scroll()")

    def ev(self, expr):
        return self.js.eval(f"JSON.stringify({expr})")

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

    # ---------- Sound: clink + ambience ----------

    def amb(self, key):
        return self.js.eval(f"amb.{key}")

    def toggle(self):
        return self.js.eval('elements["#sound-toggle"].attrs["aria-pressed"]')

    def enter_and_land(self, button="#enter"):
        self.js.eval(f'elements["{button}"].listeners.click()')
        self.drain()
        self.js.eval("impact()")
        self.drain()
        self.js.eval("finishIntro()")
        self.drain()

    def test_no_sound_on_page_load(self):
        self.setup_context()
        self.assertEqual(self.toggle(), "false")
        self.assertFalse(self.amb("enabled"))
        self.assertEqual(self.amb("unlocks"), 0)
        self.assertEqual(self.js.eval("plays"), 0)
        self.assertTrue(self.amb("url").endswith("assets/glass-orbit-ambience.wav"))

    def test_enter_silently_runs_the_same_intro_with_no_audio(self):
        self.setup_context()
        self.enter_and_land("#enter-silent")
        self.assertEqual(self.js.eval("introPlayed"), 1)
        self.assertEqual(self.js.eval("plays"), 0)  # no clink
        self.assertEqual(self.amb("unlocks"), 0)
        self.assertFalse(self.amb("enabled"))
        self.assertEqual(self.toggle(), "false")
        self.assertIsNone(self.js.eval('elements["#enter"].listeners.click'))  # one entry only

    def test_ambience_only_inside_the_stone_after_the_intro(self):
        self.setup_context()
        self.js.eval('elements["#enter"].listeners.click()')
        self.drain()
        self.assertTrue(self.amb("enabled"))
        self.assertEqual(self.amb("unlocks"), 1)  # unlocked inside the click
        self.scroll_to(3100)  # even if scrolled during the fall
        self.assertFalse(self.amb("inside"))
        self.scroll_to(0)
        self.js.eval("impact(); finishIntro()")
        self.drain()
        self.assertFalse(self.amb("inside"))  # resting on the homepage
        self.scroll_to(1100)
        self.assertTrue(self.amb("inside"))
        changes = self.amb("insideChanges")
        for y in (1600, 2100, 3600, 5100, 7100, 8100):  # travel through the layers
            self.scroll_to(y)
            self.assertTrue(self.amb("inside"))
        self.assertEqual(self.amb("insideChanges"), changes)  # never restarted
        self.scroll_to(9100)  # pulled back out for "now"
        self.assertFalse(self.amb("inside"))
        self.scroll_to(4100)  # and back in, scrolling up
        self.assertTrue(self.amb("inside"))
        self.scroll_to(0)
        self.assertFalse(self.amb("inside"))

    def test_story_lowers_ambience_and_sound_toggle_works_from_it(self):
        self.setup_context()
        self.enter_and_land()
        plays = self.js.eval("plays")
        self.scroll_to(1100)
        self.js.eval("sceneOptions.onNodeClick(0, 2)")
        self.assertTrue(self.amb("lowered"))
        self.js.eval('elements["#sound-toggle"].listeners.click()')
        self.assertEqual(self.toggle(), "false")
        self.assertFalse(self.amb("enabled"))
        self.js.eval('elements["#sound-toggle"].listeners.click()')
        self.assertEqual(self.toggle(), "true")
        self.assertTrue(self.amb("enabled"))
        self.assertEqual(self.amb("unlocks"), 2)
        self.assertEqual(self.js.eval("plays"), plays)  # no clink replay, no intro
        self.assertEqual(self.js.eval("introPlayed"), 1)
        self.assertFalse(self.js.eval(f"{self.DETAIL1}.hidden"))  # the story stays open
        self.js.eval(f"{self.DETAIL1}.children[0].listeners.click()")  # Back
        self.assertFalse(self.amb("lowered"))

    def test_hidden_tab_silences_ambience(self):
        self.setup_context()
        self.js.eval("document.hidden = true; document.listeners.visibilitychange()")
        self.assertTrue(self.amb("hidden"))
        self.js.eval("document.hidden = false; document.listeners.visibilitychange()")
        self.assertFalse(self.amb("hidden"))
        self.assertEqual(self.amb("wakes"), 1)  # iOS may have interrupted audio
        self.js.eval("document.listeners.touchend()")
        self.assertEqual(self.amb("wakes"), 2)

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
                self.scroll_to(y)
                self.assertAlmostEqual(self.js.eval("lastProgress"), expected, places=6)

    def test_address_bar_resize_does_not_move_the_journey(self):
        # Phone browsers change innerHeight and fire "resize" as the address
        # bar slides away mid-swipe; the layout (and the journey) must not move.
        self.setup_context(gate=False)
        self.scroll_to(5600)
        before = self.js.eval("lastProgress")
        self.js.eval("window.innerHeight = 720; window.listeners.resize()")
        self.drain()
        self.scroll_to(5600)
        self.assertEqual(self.js.eval("lastProgress"), before)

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

    # ---------- Nodes ----------

    BOX1 = "boxes[0]"
    BUTTONS1 = "boxes[0].children[1].children.map(li => li.children[0])"
    DETAIL1 = "boxes[0].children[2]"

    def test_all_layers_are_live(self):
        self.setup_context()
        for n in range(1, 9):
            with self.subTest(layer=n):
                count = self.js.eval(f"boxes[{n - 1}].children.length")
                # Every layer: title, buttons, detail (the plain copy is replaced).
                self.assertEqual(count, 3)
        names = self.ev(f"{self.BUTTONS1}.map(b => b.textContent)")
        self.assertEqual(names, '["Architectural Drafting at McKee","Autodesk AutoCAD Certified User","Model Councilman",'
                                '"Model Assemblyman","Internship with Senator Andrew J. Lanza","SkillsUSA New York State President"]')

    def test_phone_sheet_starts_closed_and_remembers_the_choice(self):
        self.setup_context()
        self.assertTrue(self.root_has("has-sheet"))
        self.assertFalse(self.root_has("sheet-open"))
        self.assertEqual(self.js.eval("sheetToggles.length"), 8)
        self.assertEqual(self.ev("sheetToggles.map(b => b.attrs['aria-expanded'])"), '[' + ','.join(['"false"'] * 8) + ']')
        self.js.eval("sheetToggles[2].listeners.click()")
        self.assertTrue(self.root_has("sheet-open"))
        # One choice for every layer.
        self.assertEqual(self.ev("sheetToggles.map(b => b.attrs['aria-expanded'])"), '[' + ','.join(['"true"'] * 8) + ']')
        self.js.eval("sheetToggles[5].listeners.click()")
        self.assertFalse(self.root_has("sheet-open"))

    def test_opening_a_node_opens_the_sheet_and_closing_it_closes_the_story(self):
        self.setup_context(gate=False)
        self.drain()
        self.js.eval("sceneOptions.onNodeClick(0, 1)")
        self.assertTrue(self.root_has("sheet-open"))
        self.assertFalse(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.js.eval("sheetToggles[0].listeners.click()")
        self.assertFalse(self.root_has("sheet-open"))
        self.assertTrue(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.assertTrue(self.js.eval("selections[selections.length - 1] === null"))  # stone eases back

    def open_node(self, i):
        self.js.eval(f"{self.BUTTONS1}[{i}].listeners.click()")
        self.scroll_to(self.js.eval("window.scrollY"))  # our own smooth scroll arrives

    def test_selecting_opens_story_with_skills_and_turns_stone(self):
        self.setup_context()
        self.open_node(2)
        self.assertFalse(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.assertEqual(self.js.eval(f"{self.DETAIL1}.children[1].textContent"), "Model Councilman")
        self.assertTrue(self.js.eval(f"{self.DETAIL1}.children[2].textContent").startswith("I sat in the council chamber"))
        self.assertEqual(self.js.eval(f"{self.DETAIL1}.children[3].children[0].textContent"),
                         "Skills demonstrated: Legislative debate · Public speaking · Bill review")
        self.assertTrue(self.js.eval(f"{self.DETAIL1}.children[4].hidden"))  # no link given
        self.assertEqual(self.ev("selections[selections.length - 1]"), "[0,2,true]")
        self.assertEqual(self.js.eval("window.scrollY"), 1100)  # brought to layer 1
        self.assertTrue(self.js.eval(f"focused === {self.DETAIL1}.children[0]"))  # Back to layer

    def test_scrolling_on_closes_story_and_hands_back_to_scroll(self):
        self.setup_context()
        self.open_node(0)
        self.scroll_to(1120)  # a nudge keeps it open
        self.assertFalse(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.scroll_to(1200)
        self.assertTrue(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.assertEqual(self.ev("selections[selections.length - 1]"), "null")

    def test_back_returns_to_list(self):
        self.setup_context()
        self.open_node(1)
        self.js.eval(f"{self.DETAIL1}.children[0].listeners.click()")
        self.assertTrue(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.assertEqual(self.ev("selections[selections.length - 1]"), "null")
        self.assertTrue(self.js.eval(f"focused === {self.BUTTONS1}[1]"))

    def test_drag_is_released_when_scrolling_resumes(self):
        self.setup_context()
        self.scroll_to(1100)
        self.js.eval("sceneOptions.onInspect()")
        self.scroll_to(1130)
        self.assertNotEqual(self.ev("selections[selections.length - 1]"), "null")
        self.scroll_to(1300)
        self.assertEqual(self.ev("selections[selections.length - 1]"), "null")

    def test_reduced_motion_opens_story_without_turning(self):
        self.setup_context(reduced=True)
        self.js.eval('elements["#start-3d"].listeners.click()')
        self.drain()
        self.scroll_to(1100)
        self.open_node(0)
        self.assertEqual(self.ev("selections[selections.length - 1]"), "[0,0,false]")

    def test_story_works_without_3d(self):
        self.setup_context(fail=True)
        self.open_node(3)
        self.assertFalse(self.js.eval(f"{self.DETAIL1}.hidden"))
        self.assertEqual(self.js.eval("window.scrollY"), 0)  # no 3D, no jump


if __name__ == "__main__":
    unittest.main(verbosity=2)
