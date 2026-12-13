/**
 * Node positions on the diamond, named by tier and clock hour.
 *
 * Picture looking straight down at the top of the stone: 12 o'clock is the
 * far side, 6 o'clock the side facing you, 3 o'clock the right.
 *
 *   "table center"     the middle of the flat top
 *   "table 1".."12"    the edge of the flat top
 *   "crown 1".."12"    the upper slope
 *   "girdle 1".."12"   the widest edge
 *   "pavilion 1".."12" the lower slope
 *   "culet"            the bottom point
 *
 * Points are in the stone's own unit size (girdle radius 1), matching the
 * geometry in scene.js, so they sit on every nested layer at any scale.
 */
export const TIERS = Object.freeze({
  table: { y: 0.33, r: 0.55 },
  crown: { y: 0.19, r: 0.83 },
  girdle: { y: 0, r: 1.0 },
  pavilion: { y: -0.38, r: 0.56 },
});

const POINTS = Object.freeze({
  "table center": [0, 0.33, 0],
  culet: [0, -0.86, 0],
});

/** Normalise "Crown, 2 o'clock" / "crown 2" / "Culet" to a canonical name. */
export function positionName(text) {
  if (typeof text !== "string") throw new TypeError("Position must be text, e.g. \"crown 2\".");
  const clean = text.toLowerCase().replace(/o['’]?\s*clock/g, "").replace(/[,.:]/g, " ").replace(/\s+/g, " ").trim();
  if (clean === "top" || clean === "table centre") return "table center";
  if (clean === "bottom" || clean === "point") return "culet";
  if (POINTS[clean]) return clean;
  const m = clean.match(/^(table|crown|girdle|pavilion) (\d{1,2})$/);
  const hour = m && Number(m[2]);
  if (!m || hour < 1 || hour > 12) {
    throw new RangeError(`Unknown diamond position "${text}". Use e.g. "crown 2", "girdle 9", "table center" or "culet".`);
  }
  return `${m[1]} ${hour}`;
}

/** Unit-stone [x, y, z] for a position name. */
export function positionPoint(text) {
  const name = positionName(text);
  if (POINTS[name]) return [...POINTS[name]];
  const [tier, hour] = name.split(" ");
  const { y, r } = TIERS[tier];
  const a = (Number(hour) % 12) * (Math.PI / 6);
  return [Math.sin(a) * r, y, -Math.cos(a) * r];
}

/** Every available position, for the ?positions review map. */
export const ALL_POSITIONS = Object.freeze([
  "table center",
  ...["table", "crown", "girdle", "pavilion"].flatMap(t => Array.from({ length: 12 }, (_, h) => `${t} ${h + 1}`)),
  "culet",
]);
