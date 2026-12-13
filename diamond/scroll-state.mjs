/**
 * Pure journey mapping. Scroll position -> camera/layer state.
 * No time, accumulated deltas, or rendering state: the same scroll position
 * always produces the same state, forwards or backwards.
 *
 * Stops: 0 = hero (diamond resting on the floor), 1..8 = chapter layers from
 * the core outward, 9 = "now" (the whole stone, every layer lit).
 */
export const LAYER_COUNT = 8;
export const STOP_COUNT = LAYER_COUNT + 2;
export const LAYER_COLORS = Object.freeze([
  "#3B82F6", // 01 blueprint blue
  "#10B981", // 02 emerald
  "#9FB3C8", // 03 titanium
  "#E0782F", // 04 copper / orange
  "#8B5CF6", // 05 amethyst
  "#E2B33C", // 06 gold
  "#E0435F", // 07 ruby
  "#14B8A6", // 08 teal
]);

/** Shell scale for each layer; geometric so every step looks equally large. */
export const SHELL_SCALES = Object.freeze(
  Array.from({ length: LAYER_COUNT }, (_, i) => 0.2 * 5 ** (i / (LAYER_COUNT - 1))));

export const HERO_DISTANCE = 5.8;
export const OUTRO_DISTANCE = 4.4;
export const FOCUS_RATIO = 2.8;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const STOP_DISTANCES = Object.freeze([
  HERO_DISTANCE,
  ...SHELL_SCALES.map(s => s * FOCUS_RATIO),
  OUTRO_DISTANCE,
]);

/** Continuous stop index in [0, anchors.length - 1] from a scroll position. */
export function progressAt(scrollY, anchors) {
  if (!Number.isFinite(scrollY) || anchors.length < 2 ||
      anchors.some((v, i) => !Number.isFinite(v) || (i > 0 && v <= anchors[i - 1]))) {
    throw new RangeError("Journey mapping requires a finite position and increasing anchors.");
  }
  if (scrollY <= anchors[0]) return 0;
  const last = anchors.length - 1;
  if (scrollY >= anchors[last]) return last;
  let i = 0;
  while (scrollY >= anchors[i + 1]) i += 1;
  return i + (scrollY - anchors[i]) / (anchors[i + 1] - anchors[i]);
}

/**
 * Pause at every stop: within HOLD of a stop the journey stays exactly at that
 * stop, and the camera only travels in the middle of each scroll segment.
 * Leaving and entering a pause is eased (speed ramps up over the first EASE
 * of the travel and down over the last), so motion never starts or stops at
 * full speed in a single frame.
 */
export const HOLD = 0.25;
export const EASE = 0.25;
export function easeTravel(u, ease = EASE) {
  u = clamp(u, 0, 1);
  const k = 2 * ease * (1 - ease);
  if (u < ease) return (u * u) / k;
  if (u > 1 - ease) return 1 - ((1 - u) * (1 - u)) / k;
  return (u - ease / 2) / (1 - ease);
}
export function holdAt(f, hold = HOLD) {
  if (!Number.isFinite(f)) throw new RangeError("Stop index must be finite.");
  const i = Math.floor(f);
  const t = f - i;
  return i + easeTravel((t - hold) / (1 - 2 * hold));
}

/** 1 while paused on a stop, easing to 0 as the camera starts to travel. */
export function pausedAt(f) {
  return 1 - smooth(0, 0.15, Math.abs(f - Math.round(f)));
}

/** Everything the renderer needs, derived only from the stop index f. */
export function journeyState(f) {
  if (!Number.isFinite(f)) throw new RangeError("Stop index must be finite.");
  f = clamp(f, 0, STOP_COUNT - 1);
  const i = Math.min(STOP_COUNT - 2, Math.floor(f));
  const t = smooth(0, 1, f - i);
  const a = STOP_DISTANCES[i];
  const b = STOP_DISTANCES[i + 1];
  const distance = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);

  // Inner layers appear as the camera dives in; the hero shows one clear stone.
  const innerReveal = smooth(0.15, 0.75, f);
  const outro = smooth(LAYER_COUNT, LAYER_COUNT + 1, f);

  // In the final "now" view the outer shell turns clear again and every
  // inner layer keeps a soft version of its colour: the growth rings.
  const highlight = SHELL_SCALES.map((_, j) =>
    Math.max(smooth(0, 1, 1 - Math.abs(f - (j + 1))) * (j === LAYER_COUNT - 1 ? 1 - outro : 1),
      j === LAYER_COUNT - 1 ? 0 : 0.45 * outro));

  const visibility = SHELL_SCALES.map((s, j) => {
    const seen = smooth(0.8 * FOCUS_RATIO * s, 0.98 * FOCUS_RATIO * s, distance);
    // Shells around the camera stay as a faint shimmering interior.
    const surround = 0.2 * (1 - smooth(0.75 * s, 1.05 * s, distance));
    const reveal = j === LAYER_COUNT - 1 ? 1 : innerReveal;
    return reveal * Math.max(seen, surround);
  });

  const nearest = Math.round(f);
  return {
    f,
    distance,
    stop: nearest,
    focus: nearest >= 1 && nearest <= LAYER_COUNT ? nearest - 1 : -1,
    upright: smooth(0, 0.9, f),
    floor: 1 - smooth(0, 0.45, f),
    innerReveal,
    outro,
    // Faceted "inside the diamond" surroundings: on once the camera passes
    // through the outer surface, off again as it pulls back for "now".
    interior: smooth(0.5, 0.8, f) * (1 - outro),
    spin: f * 0.55,
    highlight,
    visibility,
  };
}
