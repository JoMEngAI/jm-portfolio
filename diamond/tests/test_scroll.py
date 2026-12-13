"""Pure journey-mapping tests via QuickJS; no project-wide dependencies or config."""
import json
import unittest
from pathlib import Path

import quickjs

ROOT = Path(__file__).resolve().parents[1]
ANCHORS = [0, 900, 1800, 2700, 3600, 4500, 5400, 6300, 7200, 8000]


class JourneyMapping(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = quickjs.Context()
        cls.js.eval((ROOT / "scroll-state.mjs").read_text().replace("export ", ""))

    def call(self, expr):
        return json.loads(self.js.eval(f"JSON.stringify({expr})"))

    def progress(self, y, anchors=ANCHORS):
        return self.call(f"progressAt({json.dumps(y)}, {json.dumps(anchors)})")

    def state(self, f):
        return self.call(f"journeyState({json.dumps(f)})")

    def test_each_anchor_is_an_exact_stop(self):
        for i, y in enumerate(ANCHORS):
            with self.subTest(stop=i):
                self.assertEqual(self.progress(y), i)

    def test_clamps_before_and_after(self):
        self.assertEqual(self.progress(-500), 0)
        self.assertEqual(self.progress(99999), len(ANCHORS) - 1)

    def test_same_position_same_state_forward_and_back(self):
        original = self.state(self.progress(3333))
        self.state(self.progress(7000))  # scroll far ahead
        self.state(self.progress(100))   # and back past the start
        self.assertEqual(self.state(self.progress(3333)), original)

    def test_reverse_scroll_reverses_progress(self):
        self.assertLess(self.progress(2000), self.progress(2600))

    def test_invalid_anchors_rejected(self):
        for anchors in ([0, 0, 10], [0], [10, 5, 20]):
            with self.subTest(anchors=anchors), self.assertRaises(quickjs.JSException):
                self.progress(0, anchors)

    def test_stop_distances_dive_to_core_then_grow_outward(self):
        distances = self.call("STOP_DISTANCES")
        for i, d in enumerate(distances):
            self.assertAlmostEqual(self.state(i)["distance"], d, places=9)
        self.assertLess(distances[1], distances[0])  # dive in to the core
        self.assertEqual(distances[1:9], sorted(distances[1:9]))  # then outward

    def test_each_chapter_highlights_only_its_layer(self):
        for stop in range(1, 9):
            with self.subTest(stop=stop):
                s = self.state(stop)
                self.assertEqual(s["focus"], stop - 1)
                self.assertEqual(s["highlight"][stop - 1], 1)
                others = [h for j, h in enumerate(s["highlight"]) if j != stop - 1]
                self.assertEqual(max(others), 0)

    def test_hero_shows_one_clear_stone(self):
        s = self.state(0)
        self.assertEqual(s["visibility"][:7], [0] * 7)
        self.assertEqual(s["visibility"][7], 1)
        self.assertEqual(max(s["highlight"]), 0)
        self.assertEqual(s["floor"], 1)

    def test_focused_layer_is_fully_visible_with_outer_layers_peeled(self):
        for stop in range(1, 8):
            s = self.state(stop)
            self.assertEqual(s["visibility"][stop - 1], 1)
            self.assertLess(s["visibility"][stop], 0.25)

    def test_outro_shows_growth_rings_inside_a_clear_stone(self):
        s = self.state(9)
        self.assertEqual(s["highlight"][7], 0)
        self.assertEqual(s["highlight"][:7], [0.45] * 7)

    def test_holds_keep_each_stop_still(self):
        for stop in range(0, 9):
            for offset in (0, 0.1, 0.25):
                self.assertEqual(self.call(f"holdAt({stop + offset})"), stop)
            self.assertEqual(self.call(f"holdAt({stop + 0.75})"), stop + 1)
            self.assertAlmostEqual(self.call(f"holdAt({stop + 0.5})"), stop + 0.5)
        values = [self.call(f"holdAt({k / 100})") for k in range(0, 901)]
        self.assertEqual(values, sorted(values))  # never moves backwards

    def test_motion_eases_into_and_out_of_each_pause(self):
        # Regression: travel used to start at full speed the frame after a
        # pause ended (a visible jolt in the stone's turn and the card fade).
        step = 0.001
        values = [self.call(f"holdAt({k * step})") for k in range(0, 2001)]
        speeds = [(b - a) / step for a, b in zip(values, values[1:])]
        self.assertLess(max(speeds), 2 / (1 - self.call("EASE")) + 0.01)  # no spikes anywhere
        for stop in (0, 1):
            for edge in (stop + 0.25, stop + 0.75):
                k = round(edge / step)
                with self.subTest(edge=edge):
                    self.assertLess(max(abs(s) for s in speeds[k - 3:k + 3]), 0.1)  # ~still at the edge (was 2)
        self.assertAlmostEqual(self.call("easeTravel(0.5)"), 0.5)

    def test_paused_only_near_a_stop(self):
        self.assertEqual(self.call("pausedAt(3)"), 1)
        self.assertEqual(self.call("pausedAt(3.5)"), 0)
        self.assertEqual(self.call("pausedAt(2.8)"), 0)

    def test_interior_facets_only_while_inside(self):
        self.assertEqual(self.state(0)["interior"], 0)
        for stop in range(1, 9):
            self.assertEqual(self.state(stop)["interior"], 1)
        self.assertEqual(self.state(9)["interior"], 0)

    def test_state_is_finite_everywhere(self):
        for k in range(0, 91):
            s = self.state(k / 10)
            for value in [s["distance"], *s["highlight"], *s["visibility"]]:
                self.assertTrue(value == value and abs(value) < 1e6)


if __name__ == "__main__":
    unittest.main(verbosity=2)
