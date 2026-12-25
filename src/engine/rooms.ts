/** Room sizes the engine aims for. Clear internal metres. Minimums meet the Lagos figures and add comfort. */
import { EXT, type RoomType } from "./model";
import type { SizedRoom, Want } from "./sizes";

export interface RoomSpec { minArea: number; minSide: number; pref: number; maxArea: number; maxAspect: number; /** Set when a family asks for a size: the longer side must reach this. */ minLong?: number }

export const SPEC: Record<RoomType, RoomSpec> = {
  living: { minArea: 16, minSide: 3.6, pref: 26, maxArea: 40, maxAspect: 1.75 },
  dining: { minArea: 10.8, minSide: 2.7, pref: 13.5, maxArea: 21, maxAspect: 1.95 },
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
  shop: { minArea: 9, minSide: 2.7, pref: 13, maxArea: 30, maxAspect: 2 },
  court: { minArea: 6, minSide: 2.2, pref: 16, maxArea: 90, maxAspect: 5 },
};

/** Hall width on centre lines: 1.2 m clear, or more where the state asks for it. */
export let HALL = 1.35;
/** Wall allowance between a centre-line size and the clear size. Covers one outside and one inside wall. */
export const WALL_ALLOW = 0.19;
/** U-shaped stair cell on centre lines: 2.25 m clear for two 1.05 m flights and a gap. */
export const STAIR_W = 2.4;
export const STAIR_MIN_RUN = 3.5;

export let STAIR = { floorToFloor: 3.15, risers: 18, going: 0.27, ceiling: 3.0 };

const up5 = (n: number) => Math.ceil(n * 20 - 1e-6) / 20;
/** The least a state allows. Zero means it says nothing. */
export interface SizeNeeds {
  room: { area: number; side: number }; kitchen: { area: number; side: number }; store: { area: number; side: number };
  bath: { area: number; side: number }; wc: number; hall: number; tread: number; ceiling: number;
}
const BASE = { spec: { ...SPEC }, hall: HALL, stair: STAIR };
const MAIN: RoomType[] = ["living", "dining", "master", "bedroom", "study", "prayer", "lounge"];
const forget: (() => void)[] = [];
/** Sizes worked out for one state must not be reused for the next. */
export const onNewSizes = (f: () => void) => { forget.push(f); };
let current = "";

/** One person or a couple cooks and washes here, so these are small. The state's figures still raise them. */
const SELF_CONTAIN: Partial<Record<RoomType, RoomSpec>> = {
  bedroom: { minArea: 10.8, minSide: 2.85, pref: 14.5, maxArea: 22, maxAspect: 1.6 }, kitchen: { minArea: 5.45, minSide: 1.8, pref: 6, maxArea: 12, maxAspect: 2.2 }, bath: { minArea: 2.75, minSide: 1.45, pref: 3.3, maxArea: 6, maxAspect: 2.55 },
};

/**
 * Raise our own sizes to what the state, and then the family, asks. Never lowers them, so a state with looser rules
 * than ours still gets comfortable rooms. Called at the start of every run: the engine is synchronous.
 */
export function drawTo(n: SizeNeeds, want: Partial<Record<SizedRoom, Want>> = {}, rooms = false) {
  const key = JSON.stringify([n, want, rooms]);
  if (key === current) return;
  current = key;
  const raise = (t: RoomType, area: number, side = 0) => {
    const b = (rooms && SELF_CONTAIN[t]) || BASE.spec[t], minArea = area > b.minArea ? area + 0.05 : b.minArea, minSide = side > b.minSide ? side + 0.01 : b.minSide;
    SPEC[t] = { ...b, minArea, minSide, pref: Math.max(b.pref, minArea), maxArea: Math.max(b.maxArea, minArea > b.minArea ? minArea * 1.4 : 0, minSide > b.minSide ? minSide * 4.6 : 0) };
  };
  for (const t of MAIN) raise(t, n.room.area, n.room.side);
  raise("kitchen", n.kitchen.area, n.kitchen.side); raise("store", n.store.area, n.store.side); raise("bath", n.bath.area, n.bath.side); raise("wc", n.wc);
  for (const [t, w] of Object.entries(want) as [SizedRoom, Want][]) {
    // A living room can have an outside wall on both sides, which takes a little more than we allow for.
    const more = t === "living" ? EXT - WALL_ALLOW : 0, b = SPEC[t], short = Math.max(b.minSide, w.short + more), minLong = w.long + more, area = Math.max(b.minArea, w.short * w.long);
    SPEC[t] = { ...b, minSide: short, minLong, minArea: area, pref: Math.max(b.pref, area * 1.04), maxArea: Math.max(b.maxArea, area * 1.45) };
  }
  // A hall can have an outside wall on both sides, where it links two blocks.
  HALL = Math.max(BASE.hall, up5(n.hall + EXT));
  const ceiling = Math.max(BASE.stair.ceiling, up5(n.ceiling)), slab = BASE.stair.floorToFloor - BASE.stair.ceiling;
  STAIR = { ...BASE.stair, ceiling, floorToFloor: Math.round((ceiling + slab) * 100) / 100, going: Math.max(BASE.stair.going, n.tread) };
  lengthCache.clear();
  for (const f of forget) f();
}

/** True where the state or the family asks for a larger room than we would draw. */
export const raised = (t: RoomType) => SPEC[t].minArea > BASE.spec[t].minArea;
/** Keep a row short, unless the state's sizes mean it has to be longer. */
export const cap = (r: Range, longest: number, t: RoomType) => { const m = Math.min(r.max, longest); return raised(t) ? Math.max(r.min, m) : m; };

/** Narrowest centre-line width a room can take. */
export const leastWidth = (t: RoomType) => up5(SPEC[t].minSide + WALL_ALLOW);

/** True when a family gave a size for any of these rooms. */
export const asked = (...types: RoomType[]) => types.some((t) => SPEC[t].minLong);
/** The widths a template tries, plus the ones an asked-for room needs. Unchanged when nobody asked. */
export function widthsFor(base: Iterable<number>, ...types: RoomType[]): number[] {
  const list = [...base], need = types.filter((t) => SPEC[t].minLong).flatMap((t) => { const n = leastWidth(t); return [n, Math.round((n + 0.3) * 100) / 100]; });
  return need.length ? [...new Set([...list, ...need])].sort((a, b) => a - b) : list;
}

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
  const min = up5(Math.max(s.minSide, s.minArea / w, w / s.maxAspect, s.minLong && w < s.minLong ? s.minLong : 0) + WALL_ALLOW);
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
  // Work in whole 5 cm steps. Plain loops: this runs hundreds of thousands of times per brief.
  const n = items.length, t = Math.round(total * 20);
  const pref = new Array<number>(n), room = new Array<number>(n);
  let sMin = 0, sMax = 0, sp = 0;
  for (let i = 0; i < n; i++) { const x = items[i]!; sMin += Math.round(x.min * 20); sMax += Math.round(x.max * 20); sp += pref[i] = Math.round(x.pref * 20); }
  if (sMin > t || sMax < t) return null;
  const sign = t <= sp ? -1 : 1, need = Math.abs(t - sp);
  let cap = 0;
  for (let i = 0; i < n; i++) cap += room[i] = Math.abs(Math.round((sign < 0 ? items[i]!.min : items[i]!.max) * 20) - pref[i]!);
  if (!need) return pref.map((p) => p / 20);
  const add = new Array<number>(n), frac = new Array<number>(n);
  let left = need;
  for (let i = 0; i < n; i++) { const e = (need * room[i]!) / (cap || 1); add[i] = Math.floor(e); frac[i] = e - add[i]!; left -= add[i]!; }
  while (left > 0) {
    let k = -1;
    for (let i = 0; i < n; i++) if (frac[i]! >= 0 && add[i]! < room[i]! && (k < 0 || frac[i]! > frac[k]!)) k = i;
    if (k < 0) break;
    add[k]!++; frac[k] = -1; left--;
  }
  return pref.map((p, i) => (p + sign * add[i]!) / 20);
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

/** The least ground, in metres after the setbacks, that any house of ours stands on. Flats are wider, because the shared stairs sit beside the way in. A bungalow can run along the road one room deep. */
export const LEAST = { width: { bungalow: 5.33, duplex: 5.33, flats: 9.12, selfcontain: 5.65 }, depth: { bungalow: 5.8, duplex: 7, flats: 9, selfcontain: 5.65 } };
