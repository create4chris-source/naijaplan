/**
 * The shape of the land. Most plots are plain rectangles. A plot with four unequal sides gets its true corners here, and the
 * largest square-cornered area inside its setbacks, which is where the house may go. Only square roots, so every phone agrees.
 */
import type { Brief, Plan, Rect, Setbacks } from "./model";
import { LEAST } from "./rooms";

export interface Pt { x: number; y: number }
export type Quad = Extract<Brief["plot"], { kind: "quad" }>;
type Land = Plan["plot"];

const cm = (n: number) => Math.round(n * 100) / 100 + 0;
const span = (a: Pt, b: Pt) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** The point `ra` from `a` and `rb` from `b`, on the left as you walk from `a` to `b`. */
function meet(a: Pt, ra: number, b: Pt, rb: number): Pt | null {
  const d = span(a, b), along = (d * d + ra * ra - rb * rb) / (2 * d), up = ra * ra - along * along;
  if (!(d > 0) || !(up > 0)) return null;
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, h = Math.sqrt(up);
  return { x: a.x + ux * along - uy * h, y: a.y + uy * along + ux * h };
}
/** Every corner turns the same way, and none is so flat or so sharp that it is hardly a corner. The figure is the sine of the turn. */
const sound = (p: Pt[]) => p.every((b, i) => {
  const a = p[(i + 3) % 4]!, c = p[(i + 1) % 4]!;
  return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0.15 * span(a, b) * span(b, c);
});

/**
 * Front left, front right, back right, back left, with the road along y = 0 and nothing left of x = 0. Four lengths alone do not fix
 * a shape, so a square front corner or one corner-to-corner distance does. Null when no such plot exists.
 */
export function cornersOf({ width, depth, sides: { back, right, corner } }: Pick<Quad, "width" | "depth" | "sides">): Pt[] | null {
  const a = { x: 0, y: 0 }, b = { x: width, y: 0 };
  const known = corner === "left" ? { x: 0, y: depth } : null;
  const c = known ? meet(known, back, b, right) : corner === "right" ? { x: width, y: right } : meet(a, corner as number, b, right);
  const d = known ?? (c && meet(a, depth, c, back));
  if (!c || !d || !sound([a, b, c, d])) return null;
  const x0 = Math.min(0, d.x);
  return [a, b, c, d].map((p) => ({ x: cm(p.x - x0), y: cm(p.y) }));
}
/** The four sides came out as a plain rectangle, give or take a centimetre. */
export const isSquare = (q: Quad) => { const c = cornersOf(q); return !!c && [[0, 0], [q.width, 0], [q.width, q.depth], [0, q.depth]].every(([x, y], i) => Math.abs(c[i]!.x - x!) < 0.011 && Math.abs(c[i]!.y - y!) < 0.011); };

/** Corners of any plot, in the same order. */
export const landCorners = (p: Land): Pt[] => (p.kind === "quad" ? p.corners : [{ x: 0, y: 0 }, { x: p.width, y: 0 }, { x: p.width, y: p.depth }, { x: 0, y: p.depth }]);
export const landArea = (p: Land) => (p.kind === "quad" ? Math.abs(p.corners.reduce((t, a, i) => { const b = p.corners[(i + 1) % 4]!; return t + a.x * b.y - b.x * a.y; }, 0)) / 2 : p.width * p.depth);
export const landEdge = (p: Land) => (p.kind === "quad" ? p.corners.reduce((t, a, i) => t + span(a, p.corners[(i + 1) % 4]!), 0) : 2 * (p.width + p.depth));
/** Where the plot meets the road, along x. */
export const roadOf = (p: Land) => (p.kind === "quad" ? { from: p.corners[0]!.x, to: p.corners[1]!.x } : { from: 0, to: p.width });

/** A boundary as a line: how far a point is inside it is x * nx + y * ny - c. */
interface Line { nx: number; ny: number; c: number }
const SIDES = ["front", "right", "rear", "left"] as const;
const known = new WeakMap<Pt[], Line[]>();
function linesOf(pts: Pt[]): Line[] {
  let l = known.get(pts);
  if (!l) known.set(pts, l = pts.map((a, i) => { const b = pts[(i + 1) % 4]!, d = span(a, b), nx = (a.y - b.y) / d, ny = (b.x - a.x) / d; return { nx, ny, c: a.x * nx + a.y * ny }; }));
  return l;
}
/** The nearest a rectangle comes to a line. Negative when part of it is across. */
const off = (r: Rect, { nx, ny, c }: Line) => (nx > 0 ? r.x : r.x + r.w) * nx + (ny > 0 ? r.y : r.y + r.h) * ny - c;
/** How far a rectangle stands from each boundary, measured square to that boundary. */
export function gapsTo(r: Rect, p: Land): Setbacks {
  if (p.kind === "rect") return { front: r.y, right: p.width - (r.x + r.w), rear: p.depth - (r.y + r.h), left: r.x };
  const l = linesOf(p.corners);
  return { front: off(r, l[0]!), right: off(r, l[1]!), rear: off(r, l[2]!), left: off(r, l[3]!) };
}
/** Distance to the nearest fence. */
export function toFence(r: Rect, p: Land): number {
  if (p.kind === "rect") return Math.min(r.x, r.y, p.width - r.x - r.w, p.depth - r.y - r.h);
  let least = Infinity;
  for (const l of linesOf(p.corners)) least = Math.min(least, off(r, l));
  return least;
}

/** The land with each boundary moved in by its setback: the line no wall may cross. Empty when nothing is left. */
export function insideLine(p: Extract<Land, { kind: "quad" }>): Pt[] {
  const l = linesOf(p.corners);
  let poly = p.corners as Pt[];
  l.forEach(({ nx, ny, c }, i) => {
    const min = c + p.margins[SIDES[i]!], how = (q: Pt) => q.x * nx + q.y * ny - min;
    poly = poly.flatMap((a, k) => {
      const b = poly[(k + 1) % poly.length]!, ha = how(a), hb = how(b), t = ha / (ha - hb);
      return [...(ha >= 0 ? [a] : []), ...(ha >= 0 !== hb >= 0 ? [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }] : [])];
    });
  });
  return poly;
}

/** The widest rectangle between two depths that keeps every setback. */
function between(p: Extract<Land, { kind: "quad" }>, y0: number, y1: number): Rect | null {
  let x0 = 0, x1 = p.width;
  const l = linesOf(p.corners);
  for (let i = 1; i < 4; i++) {
    const { nx, ny, c } = l[i]!, need = c + p.margins[SIDES[i]!] - Math.min(ny * y0, ny * y1);
    if (nx > 1e-9) x0 = Math.max(x0, need / nx); else if (nx < -1e-9) x1 = Math.min(x1, need / nx); else if (need > 1e-9) return null;
  }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The best rectangle by one measure: a coarse look over the whole depth, then a fine one around the winner. */
function roomiest(p: Extract<Land, { kind: "quad" }>, worth: (w: number, h: number) => number): Rect | null {
  const lo = p.margins.front, hi = p.depth - p.margins.rear;
  let best: Rect | null = null, top = 0;
  const look = (a0: number, a1: number, b0: number, b1: number, step: number) => {
    for (let y0 = Math.max(lo, a0); y0 <= a1 + 1e-9; y0 += step) for (let y1 = Math.min(hi, b1); y1 >= b0 - 1e-9 && y1 > y0; y1 -= step) {
      const r = between(p, y0, y1), v = r ? worth(r.w, r.h) : 0;
      if (r && v > top + 1e-9) { top = v; best = r; }
    }
  };
  const step = Math.max(0.25, (hi - lo) / 80);
  look(lo, hi, lo, hi, step);
  const b = best as Rect | null;
  if (b) look(b.y - step, b.y + step, b.y + b.h - step, b.y + b.h + step, step / 12);
  return best;
}

export interface Ground { plot: Land; /** Where the house may go, best first. */ zones: Rect[] }
/** What a brief's land comes to under these setbacks. Null when four sides were typed that cannot meet. */
export function groundOf(b: Pick<Brief, "plot" | "houseType">, margins: Setbacks): Ground | null {
  const { width, depth } = b.plot;
  if (b.plot.kind === "rect") return { plot: { kind: "rect", width, depth }, zones: [{ x: margins.left, y: margins.front, w: width - margins.left - margins.right, h: depth - margins.front - margins.rear }] };
  // The form asks for the same land many times over, and looking for the best part of it takes a moment.
  const key = JSON.stringify([b.plot, margins, b.houseType]);
  if (!lately.has(key)) { if (lately.size > 40) lately.clear(); lately.set(key, survey(b.plot, b.houseType, margins)); }
  return lately.get(key)!;
}
const lately = new Map<string, Ground | null>();
function survey(q: Quad, type: Brief["houseType"], margins: Setbacks): Ground | null {
  const corners = cornersOf(q);
  if (!corners) return null;
  const plot = { kind: "quad" as const, width: Math.max(...corners.map((c) => c.x)), depth: Math.max(...corners.map((c) => c.y)), corners, margins };
  const zones: Rect[] = [], w0 = LEAST.width[type], h0 = LEAST.depth[type];
  // Too small for any house counts for little, so a long thin strip never beats a usable one. Then the same again, leaning to width and to depth.
  const fits = (w: number, h: number) => Math.min(1, (w / w0) ** 6) * Math.min(1, (h / h0) ** 6);
  for (const worth of [(w: number, h: number) => w * h * fits(w, h), (w: number, h: number) => w * w * h * fits(w, h), (w: number, h: number) => w * h * h * fits(w, h)]) {
    const r = roomiest(plot, worth);
    if (!r) break;
    // Whole centimetres, always to the inside.
    const x = Math.ceil(r.x * 100 - 1e-6) / 100, y = Math.ceil(r.y * 100 - 1e-6) / 100, z = { x, y, w: cm(Math.floor((r.x + r.w) * 100 + 1e-6) / 100 - x), h: cm(Math.floor((r.y + r.h) * 100 + 1e-6) / 100 - y) };
    if (z.w > 0 && z.h > 0 && !zones.some((q) => Math.abs(q.w - z.w) < 0.3 && Math.abs(q.h - z.h) < 0.3)) zones.push(z);
  }
  return { plot, zones: zones.length ? zones : [{ x: 0, y: 0, w: 0, h: 0 }] };
}
/** A place for the house, as distances from the sides of the box around the land. */
export const asSetbacks = (z: Rect, { width, depth }: Land): Setbacks => ({ front: cm(z.y), rear: cm(depth - z.y - z.h), left: cm(z.x), right: cm(width - z.x - z.w) });
