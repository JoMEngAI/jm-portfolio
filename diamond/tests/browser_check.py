"""Browser acceptance checks. Requires Playwright and its Chromium browser.

DIAMOND_TEST_URL selects the running development page. Screenshots are written
to /tmp only, not shipped as website content. No source files are modified.
"""
import hashlib
import json
import os
from pathlib import Path
import unittest
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

URL = os.environ["DIAMOND_TEST_URL"]
METRICS = {}
CONTEXT_COUNTER = """
window.__diamondWebGLCalls = 0;
const originalGetContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function(type, ...args) {
  if (String(type).startsWith('webgl')) window.__diamondWebGLCalls++;
  return originalGetContext.call(this, type, ...args);
};
"""


class DiamondBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        options = {
            "headless": True,
            "args": ["--no-sandbox", "--disable-dev-shm-usage",
                     "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        }
        if os.environ.get("DIAMOND_CHROMIUM"):
            options["executable_path"] = os.environ["DIAMOND_CHROMIUM"]
        cls.browser = cls.playwright.chromium.launch(**options)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        print("\nOBSERVED BROWSER METRICS\n" + json.dumps(METRICS, indent=2))

    def new_page(self, **options):
        context = self.browser.new_context(
            viewport={"width": 1440, "height": 1000}, **options)
        self.addCleanup(context.close)
        context.add_init_script(CONTEXT_COUNTER)
        page = context.new_page()
        requests = []
        errors = []
        page.on("request", lambda request: requests.append(request.url))
        page.on("pageerror", lambda error: errors.append(str(error)))
        return context, page, requests, errors

    def open_page(self, page):
        response = page.goto(URL, wait_until="networkidle")
        self.assertEqual(response.status, 200)
        self.assertEqual(page.locator("[data-chapter] h2").count(), 8)
        self.assertTrue(page.locator("#diamond-still").evaluate(
            "image => image.complete && image.naturalWidth > 0"))

    def enable(self, page):
        page.locator("#explore").click()
        page.wait_for_selector('#scene-container[data-mode="interactive"]')
        self.assertEqual(page.locator("canvas").count(), 1)

    def scroll(self, page, y):
        page.evaluate("y => window.scrollTo(0, y)", y)
        page.wait_for_timeout(150)
        return page.evaluate("""() => ({
          y: scrollY,
          angle: document.querySelector('canvas')?.dataset.angle,
          reveal: document.querySelector('canvas')?.dataset.reveal,
          mapped: document.querySelector('#scene-container').dataset.angle,
        })""")

    def test_desktop_lazy_keyboard_and_four_stop_scroll(self):
        _, page, requests, errors = self.new_page()
        self.open_page(page)
        self.assertFalse(any("/scene.js" in r or "/vendor/" in r for r in requests))
        self.assertEqual(page.evaluate("window.__diamondWebGLCalls"), 0)
        self.assertEqual(page.locator("canvas").count(), 0)
        self.assertEqual(page.locator("#scene-container").get_attribute("data-angle"), "0.000000000")
        for _ in range(10):
            page.keyboard.press("Tab")
            if page.locator("#explore").evaluate("el => el === document.activeElement"):
                break
        self.assertTrue(page.locator("#explore").evaluate("el => el === document.activeElement"))
        self.assertEqual(page.locator("#explore").evaluate(
            "el => getComputedStyle(el).outlineStyle"), "solid")
        page.keyboard.press("Enter")
        page.wait_for_selector('#scene-container[data-mode="interactive"]')
        self.assertTrue(any("/vendor/three.module.min.js" in r for r in requests))
        anchors = page.evaluate("""() => {
          const tops = [1,2,3,4].map(n =>
            document.querySelector('#chapter-'+n).getBoundingClientRect().top + scrollY);
          const focus = Math.min(innerHeight * .45, tops[0]);
          return tops.map(top => top - focus);
        }""")
        stops = []
        for y, angle in zip(anchors, (0, 45, 90, 135)):
            state = self.scroll(page, y)
            self.assertAlmostEqual(float(state["angle"]), angle, delta=0.15)
            self.assertEqual(state["angle"], state["mapped"])
            stops.append(state)
        halfway = self.scroll(page, (anchors[1] + anchors[2]) / 2)
        self.assertAlmostEqual(float(halfway["angle"]), 67.5, delta=0.15)
        page.wait_for_timeout(1400)
        idle = self.scroll(page, halfway["y"])
        self.assertEqual(idle, halfway)
        reverse = self.scroll(page, halfway["y"] - 150)
        self.assertLess(float(reverse["angle"]), float(halfway["angle"]))
        returned = self.scroll(page, halfway["y"])
        self.assertEqual(returned, halfway)
        box = page.locator("#scene-container").bounding_box()
        self.assertGreater(box["y"] + box["height"], 0)
        self.assertLess(box["y"], 1000)
        page.screenshot(path="/tmp/diamond-desktop-interactive.png")
        for n in (5, 8):
            state = self.scroll(page, page.locator(f"#chapter-{n}").evaluate(
                "el => el.getBoundingClientRect().top + scrollY"))
            self.assertEqual(float(state["angle"]), 135)
        self.assertFalse(errors, errors)
        METRICS["desktop"] = {
            "stops": stops, "midpoint": halfway, "idle": idle,
            "reverse": reverse, "return": returned,
            "webgl_calls_after_click": page.evaluate("window.__diamondWebGLCalls"),
            "page_errors": errors,
        }
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_selector('#scene-container[data-mode="reduced"]')
        self.assertEqual(page.locator("canvas").count(), 0)
        self.assertTrue(page.locator("#explore").is_hidden())
        self.assertTrue(page.locator("#diamond-still").is_visible())

    def test_mobile_layout_keyboard_and_sticky_scene(self):
        _, page, _, errors = self.new_page()
        for width in (320, 390, 760):
            page.set_viewport_size({"width": width, "height": 844})
            self.open_page(page)
            self.assertTrue(page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"),
                f"Horizontal overflow at {width}px")
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(URL, wait_until="networkidle")
        for _ in range(10):
            page.keyboard.press("Tab")
            if page.locator("#explore").evaluate("el => el === document.activeElement"):
                break
        self.assertTrue(page.locator("#explore").evaluate("el => el === document.activeElement"))
        self.assertNotEqual(page.locator("#explore").evaluate(
            "el => getComputedStyle(el).outlineStyle"), "none")
        page.keyboard.press("Enter")
        page.wait_for_selector('#scene-container[data-mode="interactive"]')
        y = page.locator("#chapter-3").evaluate(
            "el => el.getBoundingClientRect().top + scrollY - innerHeight * .45")
        self.scroll(page, y)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        box = page.locator(".stage").bounding_box()
        self.assertGreaterEqual(box["y"], 0)
        self.assertLess(box["y"] + box["height"], 844)
        page.screenshot(path="/tmp/diamond-mobile-interactive.png")
        METRICS["mobile"] = {"widths_without_overflow": [320, 390, 760], "sticky_stage": box}
        self.assertFalse(errors, errors)

    def test_resume_link_and_keyboard_download(self):
        context, page, _, _ = self.new_page()
        self.open_page(page)
        link = page.get_by_role("link", name="Download résumé")
        self.assertEqual(link.get_attribute("href"), "../assets/resume/Joseph-Mendoza-Resume.pdf")
        response = context.request.get(urljoin(URL, link.get_attribute("href")))
        self.assertEqual(response.status, 200)
        self.assertIn("application/pdf", response.headers["content-type"])
        original = Path("assets/resume/Joseph-Mendoza-Resume.pdf").read_bytes()
        self.assertEqual(hashlib.sha256(response.body()).digest(), hashlib.sha256(original).digest())
        link.focus()
        with page.expect_download() as download:
            page.keyboard.press("Enter")
        self.assertEqual(download.value.suggested_filename, "Joseph-Mendoza-Resume.pdf")
        self.assertIsNone(download.value.failure())

    def test_reduced_motion_skips_three_and_webgl(self):
        _, page, requests, errors = self.new_page(reduced_motion="reduce")
        self.open_page(page)
        self.assertTrue(page.locator("#explore").is_hidden())
        self.assertTrue(page.locator("#diamond-still").is_visible())
        self.assertEqual(page.locator("#scene-container").get_attribute("data-mode"), "reduced")
        self.assertEqual(page.evaluate("window.__diamondWebGLCalls"), 0)
        self.assertFalse(any("/scene.js" in r or "/vendor/" in r for r in requests))
        self.assertFalse(errors, errors)

    def test_javascript_disabled_fallback(self):
        _, page, requests, _ = self.new_page(java_script_enabled=False)
        self.open_page(page)
        self.assertTrue(page.locator("#explore").is_hidden())
        self.assertTrue(page.locator("#diamond-still").is_visible())
        self.assertEqual(page.locator("canvas").count(), 0)
        self.assertFalse(any("/scene.js" in r or "/vendor/" in r for r in requests))
        page.get_by_role("link", name="Career timeline").click()
        self.assertTrue(page.url.endswith("#timeline"))

    def test_failed_dependency_keeps_readable_fallback(self):
        _, page, _, _ = self.new_page()
        page.route("**/diamond/scene.js", lambda route: route.abort())
        self.open_page(page)
        page.locator("#explore").click()
        page.wait_for_selector('#scene-container[data-mode="unavailable"]')
        self.assertTrue(page.locator("#diamond-still").is_visible())
        self.assertEqual(page.locator("canvas").count(), 0)
        self.assertEqual(page.locator("[data-chapter] h2").count(), 8)
        self.assertEqual(page.locator("#explore").inner_text(), "Retry 3D")

    def test_webgl_failure_and_context_loss_fallback(self):
        context, page, _, _ = self.new_page()
        context.add_init_script("""
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            if (String(type).startsWith('webgl')) return null;
            return getContext.call(this, type, ...args);
          };
        """)
        self.open_page(page)
        page.locator("#explore").click()
        page.wait_for_selector('#scene-container[data-mode="unavailable"]')
        self.assertTrue(page.locator("#diamond-still").is_visible())
        self.assertEqual(page.locator("[data-chapter] h2").count(), 8)
        _, lost_page, _, _ = self.new_page()
        self.open_page(lost_page)
        self.enable(lost_page)
        lost_page.locator("canvas").evaluate(
            "canvas => canvas.dispatchEvent(new Event('webglcontextlost', {cancelable:true}))")
        lost_page.wait_for_selector('#scene-container[data-mode="unavailable"]')
        self.assertTrue(lost_page.locator("#diamond-still").is_visible())
        self.assertEqual(lost_page.locator("canvas").count(), 0)
        self.enable(lost_page)


if __name__ == "__main__":
    unittest.main(verbosity=2)
