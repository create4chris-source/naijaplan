/**
 * Self-contain rooms to let: one floor, and every room has its own front door, kitchen and bathroom.
 *
 * The rooms stand in a row along a covered walkway. Every second room is the other way round, so that two kitchens or two
 * bathrooms share a wall, and the pipes in it.
 */
import type { Program } from "../program";
import { allocate, HALL, lengthFor, type Range } from "../rooms";
import { OUT, type Cell, type Link, type Raw } from "../strips";
import { SHOWER, type RoomType } from "../model";
import type { Emit, Limits } from "./bungalow";

/** One room in its own directions: `t` runs along the walkway, and `s` goes away from it. */
interface Part { key: "" | "-kitchen" | "-bath" | "-wc"; type: RoomType; name: string; t0: number; t1: number; s0: number; s1: number }
interface Home { along: number; deep: number; parts: Part[] }

const r5 = (n: number) => Math.round(n * 20) / 20;
const sum = (r: Range[], k: keyof Range) => r.reduce((t, x) => t + x[k], 0);
/** The tightest, the most comfortable, and one between. */
const between = (lo: number, hi: number) => [...new Set([lo, r5((lo + hi) / 2), hi])];

/** Where a state wants the toilet and the shower apart, there is one of each. */
const wet = (apart: boolean) => [{ key: "-bath", type: "bath", name: apart ? SHOWER : "Bathroom" }, ...(apart ? [{ key: "-wc", type: "wc", name: "Toilet" }] : [])] as Pick<Part, "key" | "type" | "name">[];
const KITCHEN = { key: "-kitchen", type: "kitchen", name: "Kitchen" } as const;

/** The room in front, with the kitchen and bathroom behind it. The narrowest, so the most rooms fit. */
function behind(apart: boolean): Home[] {
  const out: Home[] = [], cells = [KITCHEN, ...wet(apart)];
  for (let d = 1.8; d <= 3.6; d = r5(d + 0.1)) {
    const sizes = cells.map((c) => lengthFor(c.type, d));
    if (sizes.some((x) => !x)) continue;
    const rows = sizes as Range[];
    for (const along of between(sum(rows, "min"), Math.max(sum(rows, "min"), sum(rows, "pref")))) {
      const w = allocate(along, rows), room = lengthFor("bedroom", along);
      if (!w || !room) continue;
      for (const deep of between(room.min, room.pref)) {
        let t = 0;
        out.push({ along, deep: r5(deep + d), parts: [{ key: "", type: "bedroom", name: "", t0: 0, t1: along, s0: 0, s1: deep }, ...cells.map((c, i) => ({ ...c, t0: t, t1: (t = r5(t + w[i]!)), s0: deep, s1: r5(deep + d) }))] });
      }
    }
  }
  return out;
}

/** The kitchen and bathroom beside the room, so the room has a window at the front and at the back. */
function beside(apart: boolean): Home[] {
  const out: Home[] = [], cells = [KITCHEN, ...wet(apart).reverse()];
  for (let w = 1.7; w <= 2.7; w = r5(w + 0.1)) {
    const sizes = cells.map((c) => lengthFor(c.type, w));
    if (sizes.some((x) => !x)) continue;
    const rows = sizes as Range[];
    for (const deep of between(sum(rows, "min"), Math.max(sum(rows, "min"), sum(rows, "pref")))) {
      const d = allocate(deep, rows), room = lengthFor("bedroom", deep);
      if (!d || !room) continue;
      for (const wide of between(room.min, room.pref)) {
        let s = 0;
        out.push({ along: r5(wide + w), deep, parts: [{ key: "", type: "bedroom", name: "", t0: 0, t1: wide, s0: 0, s1: deep }, ...cells.map((c, i) => ({ ...c, t0: wide, t1: r5(wide + w), s0: s, s1: (s = r5(s + d[i]!)) }))] });
      }
    }
  }
  return out;
}

/** The walkway, from the middle of the wall to the open edge: as wide as a hall has to be. */
const walk = () => HALL;

interface Lay { first: number; n: number; /** Puts a box given along and away from the walkway onto the house. */ at: (t0: number, t1: number, s0: number, s1: number) => Pick<Cell, "u0" | "u1" | "v0" | "v1">; porch: string }
function row(h: Home, { first, n, at, porch }: Lay): { cells: Cell[]; links: Link[] } {
  const cells: Cell[] = [], links: Link[] = [];
  for (let i = 0; i < n; i++) {
    const id = `room${first + i}`, from = i * h.along, turn = i % 2 === 1;
    for (const p of h.parts) {
      const [a, b] = turn ? [h.along - p.t1, h.along - p.t0] : [p.t0, p.t1];
      cells.push({ id: id + p.key, type: p.type, name: p.name || `Room ${first + i}`, level: 0, ...at(from + a, from + b, p.s0, p.s1), ...(p.key ? { servesRoom: id } : {}) });
      links.push(p.key ? { a: id, b: id + p.key, kind: "door" } : { a: OUT, b: id, kind: "entrance" });
    }
  }
  cells.push({ id: porch, type: "porch", name: "Walkway", level: 0, ...at(0, n * h.along, -walk(), 0) });
  return { cells, links };
}

/** Down the side of the land. Everyone walks in from the road along one covered walkway. */
const down = (concept: string, homes: (apart: boolean) => Home[]) => (p: Program, lim: Limits, emit: Emit) => {
  const n = p.brief.bedrooms, k = walk();
  for (const h of homes(p.apart)) {
    const W = r5(k + h.deep), D = r5(n * h.along);
    if (W > lim.W || D > lim.D) continue;
    emit({ concept, W, D, gardenSide: "left", ...row(h, { first: 1, n, porch: "porch", at: (t0, t1, s0, s1) => ({ u0: k + s0, u1: k + s1, v0: t0, v1: t1 }) }) } satisfies Raw);
  }
};
/** Along the road, for land that is wide. */
const across = (concept: string, homes: (apart: boolean) => Home[]) => (p: Program, lim: Limits, emit: Emit) => {
  const n = p.brief.bedrooms, k = walk();
  for (const h of homes(p.apart)) {
    const W = r5(n * h.along), D = r5(k + h.deep);
    if (W > lim.W || D > lim.D) continue;
    emit({ concept, W, D, gardenSide: null, ...row(h, { first: 1, n, porch: "porch", at: (t0, t1, s0, s1) => ({ u0: t0, u1: t1, v0: k + s0, v1: k + s1 }) }) });
  }
};
export const rowDown = down("row", behind);
export const rowAcross = across("street", behind);
export const breezy = (p: Program, lim: Limits, emit: Emit) => { down("breeze", beside)(p, lim, emit); across("breeze", beside)(p, lim, emit); };

/** Two rows that face each other over an open yard. With one room on a side it would be a gap and not a yard. */
export function facing(p: Program, lim: Limits, emit: Emit) {
  const n = p.brief.bedrooms, k = walk(), left = Math.ceil(n / 2), right = n - left;
  if (right < 2) return;
  for (const h of [...behind(p.apart), ...beside(p.apart)]) for (const yard of [3, 3.6, 4.5]) {
    const one = r5(k + h.deep), W = r5(2 * one + yard), D = r5(left * h.along);
    if (W > lim.W || D > lim.D) continue;
    const a = row(h, { first: 1, n: left, porch: "porch", at: (t0, t1, s0, s1) => ({ u0: h.deep - s1, u1: h.deep - s0, v0: t0, v1: t1 }) });
    const b = row(h, { first: left + 1, n: right, porch: "porch-2", at: (t0, t1, s0, s1) => ({ u0: one + yard + k + s0, u1: one + yard + k + s1, v0: t0, v1: t1 }) });
    emit({ concept: "yard", W, D, gardenSide: null, cells: [...a.cells, ...b.cells, { id: "yard", type: "court", name: "Yard", level: 0, u0: one, u1: one + yard, v0: 0, v1: D }], links: [...a.links, ...b.links] });
  }
}
