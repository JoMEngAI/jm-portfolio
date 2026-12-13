"""Node positions and the content file the owner fills in."""
import json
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

    def test_friendly_spellings(self):
        for text, name in (("Crown, 2 o'clock", "crown 2"), ("girdle 12", "girdle 12"),
                           ("Pavilion 6 o’clock", "pavilion 6"), ("Top", "table center"),
                           ("culet", "culet"), ("TABLE CENTER", "table center")):
            with self.subTest(text=text):
                self.assertEqual(self.call(f"positionName({json.dumps(text)})"), name)

    def test_bad_positions_are_rejected(self):
        for text in ("crown 13", "crown 0", "side 3", "", "crown"):
            with self.subTest(text=text), self.assertRaises(quickjs.JSException):
                self.call(f"positionName({json.dumps(text)})")

    def test_clock_faces(self):
        p12 = self.call('positionPoint("girdle 12")')
        p3 = self.call('positionPoint("girdle 3")')
        p6 = self.call('positionPoint("girdle 6")')
        self.assertAlmostEqual(p12[2], -1)  # far side
        self.assertAlmostEqual(p3[0], 1)    # right
        self.assertAlmostEqual(p6[2], 1)    # facing the viewer
        self.assertGreater(self.call('positionPoint("table center")')[1], self.call('positionPoint("crown 1")')[1])
        self.assertLess(self.call('positionPoint("culet")')[1], self.call('positionPoint("pavilion 1")')[1])

    def test_all_positions_unique_and_valid(self):
        names = self.call("ALL_POSITIONS")
        self.assertEqual(len(names), 50)
        self.assertEqual(len(set(names)), 50)
        points = [tuple(round(v, 6) for v in self.call(f"positionPoint({json.dumps(n)})")) for n in names]
        self.assertEqual(len(set(points)), 50)

    def test_content_file_is_valid(self):
        layers = self.call("LAYER_NODES")
        self.assertEqual(sorted(layers), [str(i) for i in range(1, 9)])
        for layer, nodes in layers.items():
            seen = set()
            for node in nodes:
                with self.subTest(layer=layer, node=node.get("label")):
                    self.assertTrue(node["label"].strip())
                    name = self.call(f"positionName({json.dumps(node['position'])})")
                    self.assertNotIn(name, seen, "two nodes share a position on this layer")
                    seen.add(name)
                    self.assertIsInstance(node.get("text", ""), str)
                    link = node.get("link", "")
                    self.assertTrue(link == "" or link.startswith("https://"), "links must be https")


if __name__ == "__main__":
    unittest.main(verbosity=2)
