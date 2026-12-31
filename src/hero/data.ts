/** Turns a plan into the hero's boxes when the site is built. Uses the same model as the 3D view. */
import type { Plan, Rect } from "@/engine/model";
import { covered, grow } from "@/engine/geometry";
import { EXT } from "@/engine/model";
import { buildModel, maximalRects, type Box, type Material } from "@/three/build";
import { KINDS, type HeroData, type Kind, type Slope, type Solid, type Stage } from "./project";

const AS: Partial<Record<Material, Kind>> = { wall: "wall", inner: "inner", glass: "glass", door: "door", step: "inner", fence: "fence", fascia: "fascia", car: "car" };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function heroData(p: Plan): HeroData {
  const m = buildModel(p), main = p.buildings[0]!, rooms = covered(main.storeys[0]!).map((r) => grow(r.shape, EXT / 2)), solids: Solid[] = [];
  const x0 = Math.min(...rooms.map((r) => r.x)), x1 = Math.max(...rooms.map((r) => r.x + r.w)), y0 = Math.min(...rooms.map((r) => r.y)), y1 = Math.max(...rooms.map((r) => r.y + r.h));
  const within = (list: Rect[], x: number, y: number) => list.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const add = (kind: Kind, stage: Stage, b: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }, inside: Rect[] | null) => {
    // Both faces we can see look into a room, so nothing of it shows once there is a floor or roof on top.
    const shut = inside && within(inside, (b.x0 + b.x1) / 2, b.y0 - 0.2) && within(inside, b.x1 + 0.2, (b.y0 + b.y1) / 2) ? 1 : 0;
    solids.push([KINDS.indexOf(kind), stage, shut, r2(b.x0), r2(b.x1), r2(b.y0), r2(b.y1), r2(b.z0), r2(b.z1)]);
  };
  const ends = (b: Box) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: -b.z - b.d / 2, y1: -b.z + b.d / 2, z0: b.y - b.h / 2, z1: b.y + b.h / 2 });
  for (const l of m.layers) {
    if (l.kind === "storey") {
      const s = main.storeys[l.level]!, inside = covered(s).map((r) => r.shape), stage = (l.level ? 1 : 0) as Stage;
      if (l.level) for (const r of maximalRects(covered(s).map((q) => grow(q.shape, EXT / 2 - 0.02)))) add("floor", stage, { x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h, z0: s.elevation - 0.15, z1: s.elevation }, null);
      // The slab under each room is left out above, and window frames are too fine to see at this size.
      for (const b of l.boxes) { const kind = AS[b.m]; if (kind && !(b.m === "wall" && b.h < 0.2 && b.w > 0.5 && b.d > 0.5)) add(kind, stage, ends(b), inside); }
    } else for (const b of l.boxes) { const kind = AS[b.m]; if (kind) add(kind, l.kind === "roof" ? 2 : 3, ends(b), null); }
  }
  for (const i of p.site) if (i.kind === "gate" || i.kind === "pedestrianGate") {
    const n = i.kind === "gate" ? 14 : 5, w = i.shape.w / n;
    for (let k = 0; k < n; k++) add("fence", 3, { x0: i.shape.x + w * (k + 0.3), x1: i.shape.x + w * (k + 0.7), y0: -0.1, y1: -0.04, z0: 0, z1: 1.5 }, null);
  }
  const slopes: Slope[] = m.layers.filter((l) => l.kind === "roof").flatMap((l) => l.meshes.flatMap((q) => faces(q.positions)));
  const { order, behind } = sort(solids, y0);
  const top = Math.max(...slopes.flatMap((s) => s.pts.map((q) => q[2])));
  return { cx: r2((x0 + x1) / 2), cy: r2((y0 + y1) / 2), house: { x0: r2(x0), x1: r2(x1), y0: r2(y0), y1: r2(y1), top: r2(top) }, plot: { w: r2(p.plot.width), d: r2(p.plot.depth) }, solids: order, slopes, behind, storeys: main.storeys.map((s) => ({ z: s.elevation, h: r2(s.ceiling) })) };
}

/** Triangles back into whole slopes, so no seam shows down the middle of a roof. */
function faces(pos: number[]): Slope[] {
  const tris: [number, number, number][][] = [];
  for (let i = 0; i < pos.length; i += 9) tris.push([0, 3, 6].map((j) => [r2(pos[i + j]!), r2(-pos[i + j + 2]!), r2(pos[i + j + 1]!)]));
  const base = Math.min(...tris.flat().map((q) => q[2])), out: Slope[] = [];
  const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 0.02);
  for (const t of tris) {
    const last = out[out.length - 1];
    // hip() writes a four-sided slope as p q b, p b a.
    if (last && last.pts.length === 3 && same(last.pts[0]!, t[0]!) && same(last.pts[2]!, t[1]!)) last.pts.push(t[2]!); else out.push({ base, pts: [...t] });
  }
  return out;
}

/** Back to front for a view from the front right, above. Two boxes are always apart along one axis, and that axis decides. */
function sort(list: Solid[], front: number): { order: Solid[]; behind: number } {
  const n = list.length, next: number[][] = Array.from({ length: n }, () => []), waits = new Array<number>(n).fill(0);
  const views = [[-0.6, 0.6], [-0.44, 0.72], [-0.35, 0.95], [-0.26, 1.07], [-0.15, 1.3]].map(([t, e]) => ({ c: Math.cos(t!), s: Math.sin(t!), u: Math.sin(e!), z: Math.cos(e!) }));
  const flat = list.map((q) => views.map((v) => { const xs: number[] = [], ys: number[] = []; for (const x of [q[3], q[4]]) for (const y of [q[5], q[6]]) for (const z of [q[7], q[8]]) { xs.push(x * v.c - y * v.s); ys.push((x * v.s + y * v.c) * v.u + z * v.z); } return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const; }));
  const meet = (i: number, j: number) => flat[i]!.some((a, k) => { const b = flat[j]![k]!; return a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]; });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!meet(i, j)) continue;
    const a = list[i]!, b = list[j]!;
    // Gap along each axis with i behind j, then with j behind i: right is nearer, the road is nearer, up is nearer.
    const gaps = [b[3] - a[4], a[5] - b[6], b[7] - a[8], a[3] - b[4], b[5] - a[6], a[7] - b[8]], best = gaps.indexOf(Math.max(...gaps));
    if (best < 3) { next[i]!.push(j); waits[j]!++; } else { next[j]!.push(i); waits[i]!++; }
  }
  const depth = (q: Solid) => (q[3] + q[4]) * 0.56 - (q[5] + q[6]) * 0.83 + (q[7] + q[8]) * 0.5, left = new Set(list.keys()), order: Solid[] = [];
  while (left.size) {
    let pick = -1;
    for (const i of left) if (waits[i] === 0 && (pick < 0 || depth(list[i]!) < depth(list[pick]!))) pick = i;
    if (pick < 0) for (const i of left) if (pick < 0 || waits[i]! < waits[pick]!) pick = i;
    left.delete(pick); order.push(list[pick]!);
    for (const j of next[pick]!) waits[j]!--;
  }
  // The roof goes on after everything except what stands between the house and the road, or to its right.
  const near = (q: Solid) => q[1] === 3 && (q[6] <= front || q[3] >= Math.max(...list.filter((x) => x[1] < 2).map((x) => x[4])));
  const back = order.filter((q) => !near(q));
  return { order: [...back, ...order.filter(near)], behind: back.length };
}
