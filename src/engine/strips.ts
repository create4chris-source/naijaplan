/**
 * Building blocks for the templates.
 *
 * A strip is a run of rooms with a hall on its inner side and open air on its outer side, so
 * every full-width room in it has both a window wall and a way in. Rows are listed along the
 * strip; cells in a row are listed from the outer side to the inner side.
 */
import type { RoomType } from "./model";
import { EXT } from "./model";
import { cap, HALL, leastWidth, lengthFor, allocate, onNewSizes, STAIR, STAIR_MIN_RUN, STAIR_W, type Range } from "./rooms";

export type LinkKind = "entrance" | "door" | "opening" | "back" | "sliding" | "shutter";
export interface Link { a: string; b: string; kind: LinkKind; optional?: boolean }
export const OUT = "out";

/** A room in house coordinates: u across the front, v back from the road. */
export interface Cell { id: string; type: RoomType; name: string; level: number; u0: number; v0: number; u1: number; v1: number; servesRoom?: string }

export interface Raw {
  concept: string;
  W: number;
  D: number;
  cells: Cell[];
  links: Link[];
  /** Side of the house (before mirroring) with the open court or garden. */
  gardenSide: "left" | "right" | null;
  stair?: { id: string; entry: "left" | "right" };
}

export interface RowCell { id: string; type: RoomType; name: string; w: number; servesRoom?: string }
export interface Row extends Range { cells: RowCell[]; links: Link[] }

export function row(cells: RowCell[], links: Link[] = []): Row | null {
  let min = 0, max = 99, pref = 0;
  for (const c of cells) {
    const l = lengthFor(c.type, c.w);
    if (!l) return null;
    min = Math.max(min, l.min);
    max = Math.min(max, l.max);
    pref = Math.max(pref, l.pref);
  }
  if (max < min) return null;
  return { min, max, pref: Math.min(max, Math.max(min, pref)), cells, links };
}

export const fixedRow = (cells: RowCell[], len: number, links: Link[] = []): Row => ({ min: len, pref: len, max: len, cells, links });

/** One thing to place in a strip: a bedroom with its en-suite, a shared bathroom, a lounge and so on. */
export interface Unit { id: string; type: RoomType; name: string; ens?: boolean }

const WARD = 1.4;

/** Rows for one unit. `ensFirst` puts the en-suite on the near side of the bedroom. */
export function unitRows(unit: Unit, cw: number, hall: string, ensFirst: boolean): Row[] | null {
  const main = row([{ id: unit.id, type: unit.type, name: unit.name, w: cw }], [{ a: hall, b: unit.id, kind: unit.type === "lounge" ? "opening" : "door" }]);
  if (!main) return null;
  if (!unit.ens) return [main];
  const e = ensuiteRow(unit, cw);
  if (!e) return null;
  return ensFirst ? [e, main] : [main, e];
}

export function ensuiteRow(unit: Unit, cw: number): Row | null {
  const bathId = `${unit.id}-bath`, wardId = `${unit.id}-ward`;
  const bath = { id: bathId, type: "bath" as const, name: "En-suite", servesRoom: unit.id };
  const links: Link[] = [{ a: unit.id, b: bathId, kind: "door" }];
  if (cw >= 3.5) {
    const r = row([{ ...bath, w: cw - WARD }, { id: wardId, type: "wardrobe", name: "Wardrobe", w: WARD, servesRoom: unit.id }], [...links, { a: unit.id, b: wardId, kind: "door" }]);
    if (r) return { ...r, pref: Math.max(r.min, 1.75), max: cap(r, 2.2, "bath") };
  }
  const r = row([{ ...bath, w: cw }], links);
  return r && { ...r, pref: r.min, max: cap(r, 2.2, "bath") };
}

/**
 * Rows for a list of units, front to back. En-suites are paired back to back so pipes are
 * shared, and the last bedroom keeps the corner with two outside walls.
 */
export function stripRows(units: Unit[], cw: number, hall: string, opts: { cornerAtStart?: boolean } = {}): Row[] | null {
  // The splits hand out the same lists again and again, so remember by list. This runs hundreds of thousands of times per brief.
  let own = stripCache.get(units);
  if (!own) stripCache.set(units, (own = new Map()));
  const byHall = `${hall}${opts.cornerAtStart ? "+" : ""}`;
  let sized = own.get(byHall);
  if (!sized) own.set(byHall, (sized = new Map()));
  const w = Math.round(cw * 100);
  let r = sized.get(w);
  if (r === undefined) sized.set(w, (r = buildStrip(units, cw, hall, opts)));
  return r && [...r];
}
let stripCache = new WeakMap<Unit[], Map<string, Map<number, Row[] | null>>>();
onNewSizes(() => { stripCache = new WeakMap(); });

function buildStrip(units: Unit[], cw: number, hall: string, opts: { cornerAtStart?: boolean }): Row[] | null {
  const n = units.length;
  const first: boolean[] = new Array(n).fill(false);
  let want = true; // the last unit keeps its bedroom at the far corner
  for (let i = n - 1; i >= 0; i--) {
    first[i] = want;
    if (units[i]!.ens) want = !want;
  }
  if (opts.cornerAtStart && n && units[0]!.ens && n > 1) first[0] = false;
  const out: Row[] = [];
  for (let i = 0; i < n; i++) {
    const r = unitRows(units[i]!, cw, hall, first[i]!);
    if (!r) return null;
    out.push(...r);
  }
  return out;
}

export const sumMin = (r: Row[]) => r.reduce((s, x) => s + x.min, 0);
export const sumMax = (r: Row[]) => r.reduce((s, x) => s + x.max, 0);
export const sumPref = (r: Row[]) => r.reduce((s, x) => s + x.pref, 0);

export interface StripPlace { axis: "v" | "u"; start: number; length: number; outer: number; inner: number; level: number }

/** Turn rows into cells at a fixed place. Returns null when the length cannot be shared out. */
export function placeRows(rows: Row[], p: StripPlace): { cells: Cell[]; links: Link[] } | null {
  if (!rows.length) return p.length < 0.01 ? { cells: [], links: [] } : null;
  const sizes = allocate(p.length, rows);
  if (!sizes) return null;
  const cells: Cell[] = [];
  const links: Link[] = [];
  let at = p.start;
  rows.forEach((r, i) => {
    const len = sizes[i]!;
    const dir = p.inner > p.outer ? 1 : -1;
    let c = p.outer;
    for (const rc of r.cells) {
      const d = c + dir * rc.w;
      const lo = Math.min(c, d), hi = Math.max(c, d);
      cells.push({
        id: rc.id, type: rc.type, name: rc.name, level: p.level, servesRoom: rc.servesRoom,
        ...(p.axis === "v" ? { u0: lo, u1: hi, v0: at, v1: at + len } : { u0: at, u1: at + len, v0: lo, v1: hi }),
      });
      c = d;
    }
    links.push(...r.links);
    at += len;
  });
  return { cells, links };
}

/** The same room in the upstairs flat. */
export const up = (id: string) => (id === OUT ? OUT : `${id}-up`);
/** Room for a stair on centre lines, with a landing at its far end, and the least lobby beside it: 1.2 m clear. */
const stairRun = () => Math.max(STAIR_MIN_RUN, Math.ceil(((STAIR.risers / 2 - 1) * STAIR.going + 1.05 + EXT) * 20 - 1e-6) / 20);
const LOBBY = 1.45;
/** The narrowest way in that takes a shared stair. */
export const stairFront = () => Math.round((stairRun() + LOBBY) * 20) / 20;

/** Front entry: a covered porch, then a small foyer with the visitors' toilet off it. */
export function entryRows(cw: number, o: { wc: boolean; extraInner?: number; flats?: boolean }): Row[] | null {
  const w = cw + (o.extraInner ?? 0), run = stairRun();
  if (o.flats && w < run + LOBBY - 0.001) return null;
  const porch = o.flats ? fixedRow([{ id: "stair", type: "stair", name: "Stairs", w: run }, { id: "porch", type: "porch", name: "Lobby", w: w - run }], STAIR_W) : { min: 1.5, pref: 1.65, max: 2.4, cells: [{ id: "porch", type: "porch" as const, name: "Porch", w }], links: [] };
  const door: Link = { a: OUT, b: "foyer", kind: "entrance" };
  if (!o.wc) {
    const f = row([{ id: "foyer", type: "foyer", name: "Foyer", w }], [door]);
    return f && [porch, { ...f, pref: Math.max(f.min, 1.5) }];
  }
  const wcw = Math.min(1.8, Math.max(1.35, w - 2.1));
  const f = row(
    [{ id: "vwc", type: "wc", name: "Visitors' WC", w: wcw }, { id: "foyer", type: "foyer", name: "Foyer", w: w - wcw }],
    [door, { a: "foyer", b: "vwc", kind: "door" }],
  );
  return f && [porch, { ...f, pref: Math.max(f.min, 1.8), max: Math.min(f.max, 2.8) }];
}

/** Store, laundry and inverter in one row against the kitchen. The inverter goes on the outside wall. */
export function serviceRow(cw: number, f: { store: boolean; laundry: boolean; inverter: boolean }): Row | null | "none" {
  const list: RowCell[] = [];
  const links: Link[] = [];
  if (f.inverter) { list.push({ id: "inverter", type: "inverter", name: "Inverter", w: 1.3 }); links.push({ a: OUT, b: "inverter", kind: "back" }); }
  if (f.laundry) { list.push({ id: "laundry", type: "laundry", name: "Laundry", w: 1.65 }); links.push({ a: "kitchen", b: "laundry", kind: "door" }); }
  if (f.store) { list.push({ id: "store", type: "store", name: "Store", w: Math.max(1.35, leastWidth("store")) }); links.push({ a: "kitchen", b: "store", kind: "door" }); }
  if (!list.length) return "none";
  if (list.length === 1 && list[0]!.type === "inverter") {
    // An inverter room alone would be too wide, so it shares the row with a kitchen store.
    list.push({ id: "store-k", type: "store", name: "Store", w: Math.max(1.35, leastWidth("store")) });
    links.push({ a: "kitchen", b: "store-k", kind: "door" });
  }
  const spare = cw - list.reduce((s, c) => s + c.w, 0);
  if (spare < -0.001) return null;
  const share = Math.round((spare / list.length) * 20) / 20;
  list.forEach((c) => (c.w += share));
  list[list.length - 1]!.w = cw - list.slice(0, -1).reduce((s, c) => s + c.w, 0);
  const r = row(list, links);
  return r && { ...r, pref: Math.max(r.min, 1.65), max: cap(r, 2.4, "store") };
}

export const cell = (id: string, type: RoomType, name: string, level: number, u0: number, u1: number, v0: number, v1: number): Cell => ({ id, type, name, level, u0, u1, v0, v1 });
export const hallCell = (id: string, level: number, u0: number, v0: number, v1: number, name = "Hall"): Cell => cell(id, "hall", name, level, u0, u0 + HALL, v0, v1);

/** A few sensible lengths between the tightest and the most comfortable. */
export function lengthsToTry(groups: Row[][], limit: number, extraMin = 0): number[] {
  // Plain loops: this runs hundreds of thousands of times per brief.
  let lo = extraMin, hi = limit, pref = -Infinity;
  for (const g of groups) {
    let min = 0, max = 0, p = 0;
    for (const r of g) { min += r.min; max += r.max; p += r.pref; }
    if (min > lo) lo = min;
    if (g.length && max < hi) hi = max;
    if (p > pref) pref = p;
  }
  if (hi < lo - 1e-6) return [];
  const best = Math.min(hi, Math.max(lo, pref)), out: number[] = [];
  for (const k of [0, 0.4, 0.75, 1]) {
    const x = Math.round((k === 1 ? best : lo + (best - lo) * k) * 20) / 20;
    if (x >= lo - 1e-6 && x <= hi + 1e-6 && !out.includes(x)) out.push(x);
  }
  return out;
}
