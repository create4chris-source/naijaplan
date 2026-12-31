/**
 * Draws the hero house from plain boxes with a simple slanted view. No three.js and no engine code, so it stays tiny.
 * Lengths are metres in plan coordinates: x along the road, y away from it, z up.
 */
import { hero } from "@/theme/colours";

/** What each solid is made of, in the order of LOOK below. */
export const KINDS = ["wall", "inner", "glass", "door", "floor", "fascia", "fence", "car"] as const;
export type Kind = (typeof KINDS)[number];
/** When it rises: ground floor, first floor, roof, then fence and gate. */
export type Stage = 0 | 1 | 2 | 3;
/** [kind, stage, hidden once the house is closed, x0, x1, y0, y1, z0, z1] */
export type Solid = [number, Stage, 0 | 1, number, number, number, number, number, number];
/** A roof slope: three or four corners, and the height its edges start from. */
export interface Slope { base: number; pts: [number, number, number][] }
export interface HeroData {
  /** Middle of the house, which the view turns around. */
  cx: number; cy: number; house: { x0: number; x1: number; y0: number; y1: number; top: number }; plot: { w: number; d: number };
  solids: Solid[]; slopes: Slope[]; /** Solids drawn before the roof. The rest stand in front of the house. */ behind: number; storeys: { z: number; h: number }[];
}

const LOOK: [string, string, string][] = [
  [hero.wallTop, hero.wallFront, hero.wallSide], [hero.innerTop, hero.innerFront, hero.innerSide], [hero.glassFront, hero.glassFront, hero.glassSide], [hero.doorFront, hero.doorFront, hero.doorSide],
  [hero.floorTop, hero.floorFront, hero.floorSide], [hero.fasciaFront, hero.fasciaFront, hero.fasciaSide], [hero.fenceTop, hero.fenceFront, hero.fenceSide], [hero.carTop, hero.carFront, hero.carSide],
];

export interface View { /** Turn, in radians. Negative shows the right-hand side. */ turn: number; /** Quarter turn is straight down. */ tilt: number; k: number; ox: number; oy: number }
/** Progress of each part, 0 to 1. */
export interface Growth { rise: [number, number, number, number] }
export type Face = (points: number[], colour: string, alpha: number) => void;

export const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const between = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The one timeline. The tilt leads, and each part starts just before the last one has settled. */
export const END = { turn: -0.6, tilt: 0.6 };
/** For upright screens. Turned less and seen from higher up, the house is narrower and taller, so it can be drawn larger. */
export const TALL = { turn: -0.44, tilt: 0.72 };
/** Where each of the three steps starts, and the end. */
const STEPS = [0.12, 0.31, 0.64, 0.96] as const;
export function moment(p: number) {
  return {
    look: smooth(between(p, 0.03, 0.44)), land: between(p, 0.06, 0.2), words: 1 - between(p, 0, 0.1),
    rise: [smooth(between(p, 0.24, 0.46)), smooth(between(p, 0.44, 0.63)), smooth(between(p, 0.62, 0.79)), smooth(between(p, 0.77, 0.93))] as Growth["rise"],
    says: p < STEPS[0] ? -1 : p < STEPS[1] ? 0 : p < STEPS[2] ? 1 : 2,
    steps: [0, 1, 2].map((i) => between(p, STEPS[i]!, STEPS[i + 1]!)),
  };
}
export const viewAt = (look: number, from: View, to: View): View => ({ turn: mix(from.turn, to.turn, look), tilt: mix(from.tilt, to.tilt, look), k: mix(from.k, to.k, look), ox: mix(from.ox, to.ox, look), oy: mix(from.oy, to.oy, look) });

/** Plan point to screen. The ground (z = 0) is a flat map, so the plan drawing itself can be moved with one matrix. */
export function matrix(d: HeroData, v: View) {
  const c = Math.cos(v.turn) * v.k, s = Math.sin(v.turn) * v.k, up = Math.sin(v.tilt);
  return { xx: c, xy: -s, x0: v.ox - d.cx * c + d.cy * s, yx: -s * up, yy: -c * up, y0: v.oy + (d.cx * s + d.cy * c) * up, z: -Math.cos(v.tilt) * v.k };
}

/** Every visible face, back to front. The order was worked out when the site was built. */
export function draw(d: HeroData, v: View, g: Growth, face: Face) {
  const m = matrix(d, v), X = (x: number, y: number) => m.xx * x + m.xy * y + m.x0, Y = (x: number, y: number, z: number) => m.yx * x + m.yy * y + m.z * z + m.y0;
  const [g0, g1, g2, g3] = g.rise, h = d.house;
  const quad = (a: number, b: number, c: number, e: number, z0: number, z1: number, colour: string, alpha: number) => face([X(a, b), Y(a, b, z0), X(c, e), Y(c, e, z0), X(c, e), Y(c, e, z1), X(a, b), Y(a, b, z1)], colour, alpha);

  // One flat shadow to the right and behind, longer as the walls grow. The floor plan itself stays clear.
  const tall = g0 * 3 + g1 * 3;
  if (tall > 0.05) {
    const q = tall * 0.42, r = tall * 0.3, p: number[] = [];
    for (const [x, y] of [[h.x1 - 0.1, h.y0], [h.x1, h.y0], [h.x1 + q, h.y0 + r], [h.x1 + q, h.y1 + r], [h.x0 + q, h.y1 + r], [h.x0, h.y1], [h.x1 - 0.1, h.y1 - 0.1]] as const) p.push(X(x, y), Y(x, y, 0));
    face(p, hero.shadow, 0.5);
  }

  const solid = (q: Solid) => {
    const [kind, stage, shut, x0, x1, y0, y1, z0, z1] = q, grow = stage === 0 ? g0 : stage === 1 ? g1 : stage === 2 ? g2 : g3;
    if (grow <= 0.002) return;
    if (shut && (stage === 0 ? g1 > 0.12 : g2 > 0.3)) return;
    const s = stage < 2 ? d.storeys[stage]! : null, reach = s ? s.z + s.h * grow : stage === 3 ? 0.02 + (z1 - 0.02) * grow : z1;
    // A floor and the edge of the roof arrive whole. Walls rise.
    const whole = kind === 4 || kind === 5, top = whole ? z1 : Math.min(z1, reach), alpha = whole ? clamp(grow * 10) : 1;
    if (top - z0 < 0.004) return;
    const look = LOOK[kind]!;
    quad(x0, y0, x1, y0, z0, top, look[1], alpha);
    quad(x1, y0, x1, y1, z0, top, look[2], alpha);
    // The top of a wall is out of sight once the next floor or the roof sits on it. Glass is too thin to have a top. A pale bar down the middle makes it read as a window.
    if (kind === 2 && stage < 2) {
      if (x1 - x0 > y1 - y0) { const c = (x0 + x1) / 2; if (x1 - x0 > 0.8) quad(c - 0.05, y0, c + 0.05, y0, z0, top, hero.innerFront, 1); }
      else { const c = (y0 + y1) / 2; if (y1 - y0 > 0.8) quad(x1, c - 0.05, x1, c + 0.05, z0, top, hero.innerSide, 1); }
    } else if (!(s && !whole && z1 > s.z + s.h - 0.02 && (stage ? g2 : g1) > 0.12)) face([X(x0, y0), Y(x0, y0, top), X(x1, y0), Y(x1, y0, top), X(x1, y1), Y(x1, y1, top), X(x0, y1), Y(x0, y1, top)], look[0], alpha);
  };
  for (let i = 0; i < d.behind; i++) solid(d.solids[i]!);
  if (g2 > 0.002) for (const s of d.slopes) {
    const p: number[] = [];
    for (const [x, y, z] of s.pts) p.push(X(x, y), Y(x, y, s.base + (z - s.base) * g2));
    let area = 0;
    for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; area += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!; }
    if (area >= 0) continue; // Faces away.
    const [a, b] = [s.pts[0]!, s.pts[1]!];
    face(p, Math.abs(a[1] - b[1]) < 0.01 ? (a[1] < d.cy ? hero.roofFront : hero.roofBack) : a[0] > d.cx ? hero.roofSide : hero.roofBack, clamp(g2 * 6));
  }
  for (let i = d.behind; i < d.solids.length; i++) solid(d.solids[i]!);
}

/** The view that fits the house, its roof and the front of the plot into a box on the screen. */
export function fitEnd(d: HeroData, box: { x: number; y: number; w: number; h: number }, { end = END, low = 0.5, corner = false }: { end?: Pick<View, "turn" | "tilt">; /** Where it sits in the space left over: 0 at the top, 1 at the bottom. */ low?: number; /** Also leave room below for the front corner of the fence. */ corner?: boolean } = {}): View {
  const v: View = { ...end, k: 1, ox: 0, oy: 0 }, m = matrix(d, v), h = d.house, xs: number[] = [], ys: number[] = [];
  const add = (x: number, y: number, z: number) => { xs.push(m.xx * x + m.xy * y + m.x0); ys.push(m.yx * x + m.yy * y + m.z * z + m.y0); };
  for (const x of [h.x0 - 0.6, h.x1 + 0.6]) for (const y of [h.y0 - 0.6, h.y1 + 0.6]) { add(x, y, 0); add(x, y, h.top * 0.8); }
  add((h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, h.top); add(d.plot.w * 0.5, 0, 0);
  if (corner) ys.push(m.yx * (d.plot.w + 0.2) + m.yy * -0.2 + m.y0);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  return { ...v, k, ox: box.x + box.w / 2 - ((x0 + x1) / 2) * k, oy: box.y + box.h * low - (y0 + (y1 - y0) * low) * k };
}

/** Paints the faces onto a canvas. Each one is pushed out by a third of a pixel, which hides the seams between neighbours. An outline would do the same but takes five times as long. */
export function paintFaces(ctx: CanvasRenderingContext2D, d: HeroData, v: View, g: Growth) {
  let colour = "", alpha = -1, open = false;
  draw(d, v, g, (q, c, a) => {
    if (c !== colour || a !== alpha || a < 1) {
      if (open) ctx.fill();
      ctx.beginPath(); ctx.fillStyle = colour = c; ctx.globalAlpha = alpha = a;
    }
    open = true;
    let x = 0, y = 0;
    const n = q.length;
    for (let i = 0; i < n; i += 2) { x += q[i]!; y += q[i + 1]!; }
    x /= n / 2; y /= n / 2;
    for (let i = 0; i < n; i += 2) { const px = q[i]! + (q[i]! > x ? 0.35 : -0.35), py = q[i + 1]! + (q[i + 1]! > y ? 0.35 : -0.35); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath();
  });
  if (open) ctx.fill();
  ctx.globalAlpha = 1;
}
