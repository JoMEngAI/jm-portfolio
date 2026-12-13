/**
 * The diamond's cut and the named spots where nodes can sit on it.
 *
 * Picture looking straight down at the top of the stone: 12 o'clock is the
 * far side, 6 o'clock the side facing you, 3 o'clock the right.
 *
 *   "table center"     the middle of the flat top (also "Table, center")
 *   "table 1".."12"    a corner of the flat top
 *   "crown 1".."12"    a corner on the upper slope, just above the girdle
 *   "girdle 1".."12"   the widest edge
 *   "pavilion 1".."12" a corner on the lower slope
 *   "culet"            the bottom point (also "Culet, point")
 *
 * A node always sits on a real corner (vertex) of the cut. The cut has 8
 * table corners and 16 crown and pavilion corners, so most clock hours fall
 * between corners; those snap to the nearest corner (ties go clockwise).
 * Open the page with ?positions to see where every name lands.
 *
 * Points are in the stone's own unit size (girdle radius 1), so they sit on
 * every nested layer at any scale.
 */

/**
 * Round-brilliant rings, top to bottom (~57% table, ~16% crown, ~43% pavilion).
 * Ring vertex i is at angle offset + i/count * 2π, measured from +x toward +z.
 * scene.js builds the mesh from these same rings.
 */
export const CUT = Object.freeze({
  top: [0, 0.33, 0],
  table: { count: 8, r: 0.57, y: 0.33, offset: 0 },
  star: { count: 8, r: 0.76, y: 0.245, offset: Math.PI / 8 },
  bezel: { count: 16, r: 0.9, y: 0.12, offset: Math.PI / 16 },
  girdleTop: { count: 48, r: 1, y: 0.016, offset: 0 },
  girdleBottom: { count: 48, r: 1, y: -0.016, offset: 0 },
  lowerGirdle: { count: 16, r: 0.62, y: -0.34, offset: Math.PI / 16 },
  pavilion: { count: 8, r: 0.26, y: -0.66, offset: Math.PI / 8 },
  culet: [0, -0.86, 0],
});

/** Which ring of corners each named tier uses. */
export const TIERS = Object.freeze({
  table: CUT.table,
  crown: CUT.bezel,
  girdle: { count: 48, r: 1, y: 0, offset: 0 },
  pavilion: CUT.lowerGirdle,
});

const TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Normalise "Crown, 2 o’clock" / "crown 2" / "Culet, point" to a canonical name. */
export function positionName(text) {
  if (typeof text !== "string") throw new TypeError("Position must be text, e.g. \"crown 2\".");
  const clean = text.toLowerCase().replace(/o['’]?\s*clock/g, "").replace(/[,.:]/g, " ").replace(/\s+/g, " ").trim();
  if (["table center", "table centre", "top"].includes(clean)) return "table center";
  if (["culet", "culet point", "bottom", "point"].includes(clean)) return "culet";
  const m = clean.match(/^(table|crown|girdle|pavilion) (\d{1,2})$/);
  const hour = m && Number(m[2]);
  if (!m || hour < 1 || hour > 12) {
    throw new RangeError(`Unknown diamond position "${text}". Use e.g. "Crown, 2 o’clock", "Girdle, 9 o’clock", "Table, center" or "Culet, point".`);
  }
  return `${m[1]} ${hour}`;
}

/** Ring angle of a clock hour: 12 -> far side (-z), 3 -> right (+x), 6 -> facing you (+z). */
const clockAngle = hour => (hour - 3) * (Math.PI / 6);

/**
 * The corner a position snaps to:
 * { name, key, point: [x, y, z], exact } where exact = the clock hour is itself a corner.
 */
export function anchorFor(text) {
  const name = positionName(text);
  if (name === "table center") return { name, key: name, point: [...CUT.top], exact: true };
  if (name === "culet") return { name, key: name, point: [...CUT.culet], exact: true };
  const [tier, hourText] = name.split(" ");
  const ring = TIERS[tier];
  const want = clockAngle(Number(hourText));
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < ring.count; i += 1) {
    const diff = wrap(ring.offset + (i / ring.count) * TAU - want);
    const d = Math.abs(diff);
    // Ties (exactly between two corners) go clockwise, i.e. toward the next hour.
    if (d < Math.abs(bestDiff) - 1e-9 || (Math.abs(d - Math.abs(bestDiff)) <= 1e-9 && diff > 0)) {
      best = i;
      bestDiff = diff;
    }
  }
  const a = ring.offset + (best / ring.count) * TAU;
  return {
    name,
    key: `${tier}#${best}`,
    point: [Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r],
    exact: Math.abs(bestDiff) < 1e-9,
  };
}

/** Unit-stone [x, y, z] for a position. */
export function positionPoint(text) {
  return anchorFor(text).point;
}

/** Every position name. */
export const ALL_POSITIONS = Object.freeze([
  "table center",
  ...["table", "crown", "girdle", "pavilion"].flatMap(t => Array.from({ length: 12 }, (_, h) => `${t} ${h + 1}`)),
  "culet",
]);

/**
 * Review map: each corner that a name lands on, with every name that lands
 * there. "≈" marks names that fell between corners and were snapped.
 */
export function reviewAnchors() {
  const byKey = new Map();
  ALL_POSITIONS.forEach(text => {
    const a = anchorFor(text);
    const entry = byKey.get(a.key) || { point: a.point, names: [], exact: false };
    entry.names.push(a.name);
    entry.exact = entry.exact || a.exact;
    byKey.set(a.key, entry);
  });
  return [...byKey.values()].map(({ point, names, exact }) => {
    if (names[0] === "table center" || names[0] === "culet") return { label: names[0], point, names };
    const tier = names[0].split(" ")[0];
    const hours = names.map(n => n.split(" ")[1]).join("/");
    return { label: `${exact ? "" : "≈ "}${tier} ${hours}`, point, names };
  });
}
