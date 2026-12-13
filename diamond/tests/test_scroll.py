"""Pure JS behavior tests via QuickJS; no project-wide dependencies or config."""
import json
import unittest
from pathlib import Path

import quickjs

ROOT = Path(__file__).resolve().parents[1]


class ScrollMapping(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = quickjs.Context()
        cls.js.eval((ROOT / "scroll-state.mjs").read_text().replace("export ", ""))

    def sample(self, y, anchors=(100, 500, 900, 1300)):
        return json.loads(self.js.eval(
            f"JSON.stringify(sampleScroll({json.dumps(y)}, {json.dumps(anchors)}))"))

    def test_four_exact_stops(self):
        for y, expected in zip((100, 500, 900, 1300), (0, 45, 90, 135)):
            with self.subTest(y=y):
                self.assertEqual(self.sample(y)["angle"], expected)

    def test_midpoint_holds_without_time(self):
        expected = self.sample(700)
        self.assertEqual(expected["angle"], 67.5)
        for _ in range(100):
            self.assertEqual(self.sample(700), expected)

    def test_reverse_and_return_exactly(self):
        original = self.sample(723)
        self.assertLess(self.sample(510)["angle"], original["angle"])
        self.assertEqual(self.sample(723), original)

    def test_clamp_before_and_after(self):
        self.assertEqual(self.sample(-1000)["angle"], 0)
        self.assertEqual(self.sample(100000)["angle"], 135)
        self.assertEqual(self.sample(100000)["reveal"], [1, 1, 1, 1])

    def test_reveal_is_deterministic_and_cumulative(self):
        self.assertEqual(self.sample(700)["reveal"], [1, 1, 0.5, 0])
        self.assertEqual(self.sample(1100)["reveal"], [1, 1, 1, 0.5])
        self.assertEqual(self.sample(100)["reveal"], [1, 0, 0, 0])

    def test_unequal_anchor_spacing(self):
        self.assertEqual(self.sample(1000, (0, 200, 1800, 3000))["angle"], 67.5)

    def test_invalid_anchors_rejected(self):
        for anchors in ([0, 0, 200, 300], [0, 100], [100, 50, 200, 300]):
            with self.subTest(anchors=anchors), self.assertRaises(quickjs.JSException):
                self.sample(0, anchors)


if __name__ == "__main__":
    unittest.main(verbosity=2)
