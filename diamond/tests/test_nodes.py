"""Node anchors on the cut, and the content file Joseph fills in."""
import json
import subprocess
import sys
import unittest
from pathlib import Path

import quickjs

ROOT = Path(__file__).resolve().parents[1]


class Nodes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = quickjs.Context()
        for module in ("nodes.mjs", "content.js"):
            cls.js.eval((ROOT / module).read_text().replace("export ", ""))

    def call(self, expr):
        return json.loads(self.js.eval(f"JSON.stringify({expr})"))

    def anchor(self, text):
        return self.call(f"anchorFor({json.dumps(text)})")

    def test_sheet_spellings(self):
        for text, name in (("Crown, 12 o’clock", "crown 12"), ("Girdle, 3 o'clock", "girdle 3"),
                           ("Pavilion, 5 o’clock", "pavilion 5"), ("Table, center", "table center"),
                           ("Culet, point", "culet"), ("crown 2", "crown 2")):
            with self.subTest(text=text):
                self.assertEqual(self.call(f"positionName({json.dumps(text)})"), name)

    def test_bad_positions_are_rejected(self):
        for text in ("crown 13", "crown 0", "side 3", "", "crown", "culet 3"):
            with self.subTest(text=text), self.assertRaises(quickjs.JSException):
                self.call(f"positionName({json.dumps(text)})")

    def test_anchors_are_real_corners_of_the_cut(self):
        cut = self.call("CUT")
        rings = {"table": cut["table"], "crown": cut["bezel"], "pavilion": cut["lowerGirdle"]}
        corners = set()
        for ring in [*rings.values(), {"count": 48, "r": 1, "y": 0, "offset": 0}]:
            for i in range(ring["count"]):
                a = ring["offset"] + i / ring["count"] * 2 * 3.141592653589793
                corners.add((round(__import__("math").cos(a) * ring["r"], 6), round(ring["y"], 6),
                             round(__import__("math").sin(a) * ring["r"], 6)))
        corners |= {tuple(round(v, 6) for v in cut["top"]), tuple(round(v, 6) for v in cut["culet"])}
        for name in self.call("ALL_POSITIONS"):
            with self.subTest(name=name):
                self.assertIn(tuple(round(v, 6) for v in self.anchor(name)["point"]), corners)

    def test_clock_faces(self):
        g12, g3, g6 = (self.anchor(f"girdle {h}") for h in (12, 3, 6))
        self.assertTrue(g12["exact"] and g3["exact"] and g6["exact"])
        self.assertAlmostEqual(g12["point"][2], -1)  # far side
        self.assertAlmostEqual(g3["point"][0], 1)    # right
        self.assertAlmostEqual(g6["point"][2], 1)    # facing the viewer
        c12 = self.anchor("crown 12")
        self.assertFalse(c12["exact"])  # between two corners: snapped clockwise
        self.assertLess(c12["point"][2], 0)
        self.assertGreater(c12["point"][0], 0)

    def test_crown_girdle_pavilion_hours_never_share_a_corner(self):
        for tier in ("crown", "girdle", "pavilion"):
            keys = {self.anchor(f"{tier} {h}")["key"] for h in range(1, 13)}
            self.assertEqual(len(keys), 12, tier)

    def test_review_map_covers_every_name(self):
        anchors = self.call("reviewAnchors()")
        names = sorted(n for a in anchors for n in a["names"])
        self.assertEqual(names, sorted(self.call("ALL_POSITIONS")))
        labels = [a["label"] for a in anchors]
        self.assertIn("≈ table 1/2", labels)
        self.assertIn("girdle 3", labels)

    def test_content_matches_the_sheet_rules(self):
        nodes = self.call("NODES")
        self.assertEqual(len(nodes), 40)
        self.assertEqual(self.call("ACTIVE_LAYERS"), list(range(1, 9)))
        self.assertEqual(sorted({n["layer"] for n in nodes}), list(range(1, 9)))
        self.assertEqual(len({n["id"] for n in nodes}), len(nodes), "node ids must be unique")
        layers = [n["layer"] for n in nodes]
        self.assertEqual(layers, sorted(layers), "keep the sheet's row order")
        for node in nodes:
            with self.subTest(node=node["id"]):
                self.assertTrue(node["name"].strip() and node["text"].strip())
                self.assertEqual(len(node["skills"]), 3)
                self.assertTrue(all(s.strip() for s in node["skills"]))
                self.assertTrue(node["link"] == "" or node["link"].startswith("https://"))

    def test_closing_panel_headline_and_contact_link(self):
        page = (Path(__file__).resolve().parents[2] / "index.html").read_text()
        outro = page[page.index('class="panel outro"'):page.index("</section>", page.index('class="panel outro"'))]
        self.assertIn(">More Layers, same instinct: I make the systems that work best for You</h2>", outro)
        self.assertIn('href="assets/resume/Joseph-Mendoza-Resume.pdf" download', outro)
        self.assertIn('href="classic.html"', outro)
        self.assertIn('<a class="btn btn-line" href="mailto:mendozjj@umich.edu">Contact me</a>', outro)
        self.assertEqual(page.count("mailto:"), 1)  # only on the closing panel

    def test_page_headings_use_the_sheet_layer_names(self):
        from html import unescape
        page = unescape((Path(__file__).resolve().parents[2] / "index.html").read_text())
        for layer, info in self.call("LAYERS").items():
            with self.subTest(layer=layer):
                self.assertIn(f"<h2>{info['name']}</h2>", page)

    def test_nodes_on_a_layer_do_not_share_a_corner(self):
        for layer in range(1, 9):
            keys = [self.anchor(n["position"])["key"] for n in self.call(f"nodesForLayer({layer})")]
            self.assertEqual(len(keys), len(set(keys)), f"layer {layer}")

    def test_index_html_copy_is_up_to_date(self):
        result = subprocess.run([sys.executable, str(ROOT / "tools" / "build_fallback.py"), "--check"],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
