/** Room sizes the engine aims for. Clear internal metres. Minimums meet the Lagos figures and add comfort. */
import type { RoomType } from "./model";

export interface RoomSpec { minArea: number; minSide: number; pref: number; maxArea: number; maxAspect: number }

export const SPEC: Record<RoomType, RoomSpec> = {
  living: { minArea: 16, minSide: 3.6, pref: 26, maxArea: 40, maxAspect: 1.75 },
  dining: { minArea: 10.8, minSide: 2.7, pref: 13.5, maxArea: 25, maxAspect: 1.95 },
  kitchen: { minArea: 8, minSide: 2.4, pref: 12, maxArea: 17, maxAspect: 1.75 },
  master: { minArea: 13.5, minSide: 3.2, pref: 17.5, maxArea: 26, maxAspect: 1.6 },
  bedroom: { minArea: 10.8, minSide: 2.85, pref: 13, maxArea: 18.5, maxAspect: 1.55 },
  bath: { minArea: 3, minSide: 1.45, pref: 4.6, maxArea: 7.2, maxAspect: 2.55 },
  wc: { minArea: 1.7, minSide: 1.05, pref: 2.4, maxArea: 4.2, maxAspect: 2.6 },
  wardrobe: { minArea: 1.6, minSide: 1.1, pref: 2.4, maxArea: 6, maxAspect: 3 },
  store: { minArea: 1.7, minSide: 1.1, pref: 3, maxArea: 6.5, maxAspect: 2.7 },
  laundry: { minArea: 2.4, minSide: 1.4, pref: 4, maxArea: 7, maxAspect: 2.6 },
  inverter: { minArea: 1.6, minSide: 1.05, pref: 2.2, maxArea: 5, maxAspect: 2.7 },
  study: { minArea: 10.8, minSide: 2.7, pref: 11, maxArea: 15, maxAspect: 1.6 },
  prayer: { minArea: 10.8, minSide: 2.7, pref: 10.8, maxArea: 14, maxAspect: 1.7 },
  lounge: { minArea: 10.8, minSide: 2.7, pref: 14, maxArea: 24, maxAspect: 1.75 },
  foyer: { minArea: 2.2, minSide: 1.2, pref: 4, maxArea: 9.5, maxAspect: 3 },
  hall: { minArea: 0, minSide: 1.1, pref: 8, maxArea: 99, maxAspect: 99 },
  stair: { minArea: 6.5, minSide: 2.1, pref: 7.6, maxArea: 13, maxAspect: 2 },
  porch: { minArea: 2.2, minSide: 1.2, pref: 5, maxArea: 13, maxAspect: 4.5 },
  balcony: { minArea: 2.2, minSide: 1.2, pref: 5, maxArea: 12, maxAspect: 4.5 },
  court: { minArea: 6, minSide: 2.2, pref: 16, maxArea: 90, maxAspect: 5 },
};

/** Hall width on centre lines: 1.2 m clear. */
export const HALL = 1.35;
/** Wall allowance between a centre-line size and the clear size. Covers one outside and one inside wall. */
export const WALL_ALLOW = 0.19;
/** U-shaped stair cell on centre lines: 2.25 m clear for two 1.05 m flights and a gap. */
export const STAIR_W = 2.4;
export const STAIR_MIN_RUN = 3.5;

export const STAIR = { floorToFloor: 3.15, risers: 18, going: 0.27, ceiling: 3.0 };

const up5 = (n: number) => Math.ceil(n * 20 - 1e-6) / 20;
const dn5 = (n: number) => Math.floor(n * 20 + 1e-6) / 20;

export interface Range { min: number; pref: number; max: number }

const lengthCache = new Map<string, Range | null>();
/** How long a room may be when its width across the strip is fixed. Null when that width cannot work. */
export function lengthFor(type: RoomType, crossWidth: number): Range | null {
  const key = `${type}${Math.round(crossWidth * 100)}`;
  let r = lengthCache.get(key);
  if (r === undefined) lengthCache.set(key, (r = computeLength(type, crossWidth)));
  return r;
}

function computeLength(type: RoomType, crossWidth: number): Range | null {
  const s = SPEC[type];
  const w = crossWidth - WALL_ALLOW;
  if (w < s.minSide - 0.001) return null;
  const min = up5(Math.max(s.minSide, s.minArea / w, w / s.maxAspect) + WALL_ALLOW);
  const max = dn5(Math.min(s.maxArea / w, w * s.maxAspect) + WALL_ALLOW);
  if (max < min) return null;
  const pref = Math.min(max, Math.max(min, up5(s.pref / w + WALL_ALLOW)));
  return { min, pref, max };
}

/** Share a length between items, in 5 cm steps, staying inside every min and max. */
export function allocate(total: number, items: Range[]): number[] | null {
  let lo = 0, hi = 0;
  for (const i of items) { lo += i.min; hi += i.max; }
  if (lo > total + 0.03 || hi < total - 0.03) return null;
  const U = 20;
  const t = Math.round(total * U);
  const min = items.map((i) => Math.round(i.min * U));
  const max = items.map((i) => Math.round(i.max * U));
  const pref = items.map((i) => Math.round(i.pref * U));
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  if (sum(min) > t || sum(max) < t) return null;
  const sp = sum(pref);
  const to = t <= sp ? min : max;
  const room = pref.map((p, i) => Math.abs(to[i]! - p));
  const need = Math.abs(t - sp);
  const cap = sum(room) || 1;
  const sign = t <= sp ? -1 : 1;
  const exact = room.map((r) => (need * r) / cap);
  const base = exact.map(Math.floor);
  let left = need - sum(base);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) if (left > 0 && base[i]! < room[i]!) { base[i]!++; left--; }
  return pref.map((p, i) => (p + sign * base[i]!) / U);
}

export interface Sized { type: RoomType; name: string; u0: number; v0: number; u1: number; v1: number }
/** Cheap score on room sizes alone, lower is better. Used to choose which candidates are worth finishing. */
export function sizeCost(cells: Sized[]): number {
  let s = 0;
  for (const c of cells) {
    const w = c.u1 - c.u0, d = c.v1 - c.v0;
    if (c.type === "hall") { s += w * d * 0.035; continue; }
    if (c.type === "court" || c.type === "stair" || c.type === "porch" || c.type === "foyer") continue;
    const a = (w - WALL_ALLOW) * (d - WALL_ALLOW), sp = SPEC[c.type], asp = Math.max(w, d) / Math.min(w, d);
    const key = c.type === "master" || c.type === "bedroom" || c.type === "living";
    s += (key ? 1.4 : 0.6) * (a < sp.pref ? (sp.pref - a) / sp.pref : ((a - sp.pref) / sp.pref) * 0.55);
    if (key && asp > 1.35) s += (asp - 1.35) * 1.2;
    if (c.name === "Upstairs lounge") s += 0.4;
  }
  return s;
}
