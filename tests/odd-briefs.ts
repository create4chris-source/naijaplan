/** Repeatable random briefs on land with four unequal sides, and a second way to measure it that shares no code with the engine. */
import { FT, type Brief, type Plan, type Rect } from "../src/engine/model";
import { randomBrief } from "./random-briefs";

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
/** A corner moved this way and that from a rectangle. The brief is what a tape would say: four sides, and a square corner or one diagonal. */
export function oddBrief(i: number): Brief {
  const b = randomBrief(i), r = rng(i * 7717 + 5), W = b.plot.width, D = b.plot.depth, u = b.plot.unit === "ft" ? FT : 1;
  const lean = () => (r() - 0.5) * 0.36 * W, slope = () => (r() - 0.5) * 0.26 * D, kind = Math.floor(r() * 3);
  const c = kind === 1 ? [W, D + slope()] : [W + lean(), D + slope()], d = kind === 0 ? [0, D] : [lean(), D + slope()];
  const len = (a: number[], q: number[]) => (Math.round((Math.hypot(a[0]! - q[0]!, a[1]! - q[1]!) / u) * 10) / 10) * u;
  return { ...b, plot: { kind: "quad", unit: b.plot.unit, width: W, depth: len([0, 0], d), sides: { back: len(d, c), right: len([W, 0], c), corner: kind === 0 ? "left" : kind === 1 ? "right" : len([0, 0], c) } } };
}

type P = { x: number; y: number };
const area = (a: P, b: P, c: P) => ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
/** Height of the triangle a boundary makes with a point: twice the area over the base. Negative outside the land. */
const height = (a: P, b: P, q: P) => (2 * area(a, b, q)) / Math.hypot(b.x - a.x, b.y - a.y);
export const landOf = (p: Plan): P[] => (p.plot.kind === "quad" ? p.plot.corners : [{ x: 0, y: 0 }, { x: p.plot.width, y: 0 }, { x: p.plot.width, y: p.plot.depth }, { x: 0, y: p.plot.depth }]);
export const sizeOf = (c: P[]) => area(c[0]!, c[1]!, c[2]!) + area(c[0]!, c[2]!, c[3]!);
/** Distance of a box from the front, right, back and left boundary. */
export const heights = (c: P[], r: Rect) => c.map((a, i) => Math.min(...[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => height(a, c[(i + 1) % 4]!, { x: x!, y: y! }))));
