/** Pure scroll mapping. No time, accumulated deltas, easing, or rendering state. */
export const STOP_ANGLES = Object.freeze([0, 45, 90, 135]);
export const LAYER_COLORS = Object.freeze(["#3B82F6", "#10B981", "#B8C2CC", "#D97745"]);

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

export function sampleScroll(scrollY, anchors) {
  if (!Number.isFinite(scrollY) || anchors.length !== 4 ||
      anchors.some((value, i) => !Number.isFinite(value) || (i > 0 && value <= anchors[i - 1]))) {
    throw new RangeError("Scroll mapping requires a finite position and four increasing anchors.");
  }

  let angle = 0;
  for (let i = 0; i < 3; i += 1) {
    const progress = clamp((scrollY - anchors[i]) / (anchors[i + 1] - anchors[i]), 0, 1);
    angle += progress * 45;
  }
  angle = clamp(angle, 0, 135);
  return {
    angle,
    radians: angle * Math.PI / 180,
    layer: Math.min(4, Math.floor(angle / 45) + 1),
    reveal: [1, ...[0, 45, 90].map(start => clamp((angle - start) / 45, 0, 1))],
  };
}
