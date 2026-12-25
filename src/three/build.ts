/**
 * The 3D model as plain data, made from the same plan object as the drawings.
 * Scene axes: x along the road, y up, z towards the road (so z = -plot y).
 * No structure is modelled: walls, openings, floors, stairs and a roof shape only.
 */
import { EXT, OPEN_AIR, type Plan, type Rect, type Storey, type Wall } from "@/engine/model";
import { covered, grow, guards, ROOF, wallAxis, wallLength } from "@/engine/geometry";
import { sharedOn } from "@/rules";
import type { Pt } from "@/engine/plot";

export type Material = "wall" | "inner" | "floor" | "wet" | "paving" | "grass" | "court" | "road" | "glass" | "frame" | "door" | "step" | "roof" | "fascia" | "tank" | "earth" | "metal" | "fence" | "car"
  | "timber" | "fabric" | "cushion" | "linen" | "cover" | "worktop" | "unit" | "ceramic" | "steel" | "screen" | "rug";
export interface Box { m: Material; x: number; y: number; z: number; w: number; h: number; d: number }
export interface Mesh { m: Material; positions: number[] }
export interface Label { text: string; x: number; y: number; z: number }
export interface Layer { key: string; kind: "site" | "storey" | "roof"; level: number; building: "main" | "bq" | "shop" | "site"; boxes: Box[]; meshes: Mesh[]; labels: Label[] }
export interface Model { layers: Layer[]; centre: [number, number, number]; radius: number }

export const ROOF_PITCH = Math.tan((ROOF.pitch * Math.PI) / 180);
const EAVES = ROOF.eaves;

/** A box from plan rectangles: x, y are plot coordinates, z0 to z1 is height. */
export const box = (m: Material, r: Rect, z0: number, z1: number): Box => ({ m, x: r.x + r.w / 2, y: (z0 + z1) / 2, z: -(r.y + r.h / 2), w: r.w, h: z1 - z0, d: r.h });

/** A solid with any flat outline, corners given anticlockwise in plan. For land and fences that are not square. */
export function slab(m: Material, pts: Pt[], z0: number, z1: number): Mesh {
  const v = (p: Pt, h: number) => [p.x, h, -p.y], out: number[][] = [];
  for (let i = 1; i + 1 < pts.length; i++) out.push(v(pts[0]!, z1), v(pts[i]!, z1), v(pts[i + 1]!, z1));
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]!; out.push(v(a, z0), v(b, z0), v(b, z1), v(a, z0), v(b, z1), v(a, z1)); });
  return { m, positions: out.flat() };
}

interface Hole { c: number; w: number; sill: number; head: number; kind: "door" | "window" | "opening" | "sliding" | "shutter" }

function wallBoxes(w: Wall, s: Storey, z: number): Box[] {
  const axis = wallAxis(w), len = wallLength(w), lo = axis === "x" ? w.a.x : w.a.y, at = axis === "x" ? w.a.y : w.a.x, t = w.thickness;
  const H = s.ceiling, out: Box[] = [], m: Material = w.exterior ? "wall" : "inner";
  const holes: Hole[] = [
    ...s.doors.filter((d) => d.wallId === w.id).map((d): Hole => ({ c: axis === "x" ? d.at.x : d.at.y, w: d.width, sill: 0, head: d.height, kind: d.kind === "opening" || d.kind === "sliding" || d.kind === "shutter" ? d.kind : "door" })),
    ...s.windows.filter((q) => q.wallId === w.id).map((q): Hole => ({ c: axis === "x" ? q.at.x : q.at.y, w: q.width, sill: q.sill, head: q.sill + q.height, kind: "window" })),
  ].sort((a, b) => a.c - b.c);
  const part = (a: number, b: number, z0: number, z1: number, mat: Material = m, th = t): void => {
    if (b - a < 0.005 || z1 - z0 < 0.005) return;
    out.push(box(mat, axis === "x" ? { x: a, y: at - th / 2, w: b - a, h: th } : { x: at - th / 2, y: a, w: th, h: b - a }, z + z0, z + z1));
  };
  // Run walls on by half a thickness so corners meet.
  let from = lo - t / 2;
  for (const h of holes) {
    const a = h.c - h.w / 2, b = h.c + h.w / 2;
    part(from, a, 0, H);
    part(a, b, 0, h.sill);
    part(a, b, h.head, H);
    if (h.kind === "window" || h.kind === "sliding") {
      part(a, b, h.sill, h.head, "glass", 0.03);
      part(a, b, h.sill, h.sill + 0.05, "frame", 0.08); part(a, b, h.head - 0.05, h.head, "frame", 0.08);
      part(a, a + 0.05, h.sill, h.head, "frame", 0.08); part(b - 0.05, b, h.sill, h.head, "frame", 0.08); part(h.c - 0.025, h.c + 0.025, h.sill, h.head, "frame", 0.08);
    } else if (h.kind === "shutter") {
      part(a, b, 0, h.head, "metal", 0.04);
      for (let y = 0.2; y < h.head - 0.05; y += 0.2) part(a, b, y, y + 0.03, "frame", 0.07);
    } else if (h.kind === "door") part(a, b, 0, h.head, "door", 0.05);
    from = b;
  }
  part(from, lo + len + t / 2, 0, H);
  return out;
}

/** Largest rectangles that fit in a union of rectangles. Their hip roofs together make the roof of an L, T or U shape. */
export function maximalRects(rects: Rect[]): Rect[] {
  const near = (a: number[]) => [...a].sort((p, q) => p - q).filter((v, i, l) => i === 0 || v - l[i - 1]! > 0.02);
  const xs = near(rects.flatMap((r) => [r.x, r.x + r.w])), ys = near(rects.flatMap((r) => [r.y, r.y + r.h]));
  const nx = xs.length - 1, ny = ys.length - 1;
  const full = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => { const cx = (xs[i]! + xs[i + 1]!) / 2, cy = (ys[j]! + ys[j + 1]!) / 2; return rects.some((r) => cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h); }));
  const solid = (a: number, b: number, c: number, d: number) => { if (a < 0 || c < 0 || b > nx || d > ny) return false; for (let i = a; i < b; i++) for (let j = c; j < d; j++) if (!full[i]![j]) return false; return true; };
  const out: Rect[] = [];
  for (let a = 0; a < nx; a++) for (let b = a + 1; b <= nx; b++) for (let c = 0; c < ny; c++) for (let d = c + 1; d <= ny; d++) {
    if (!solid(a, b, c, d)) continue;
    if (solid(a - 1, b, c, d) || solid(a, b + 1, c, d) || solid(a, b, c - 1, d) || solid(a, b, c, d + 1)) continue;
    out.push({ x: xs[a]!, y: ys[c]!, w: xs[b]! - xs[a]!, h: ys[d]! - ys[c]! });
  }
  return out;
}

/** Sides where the house stands against a neighbour's, and where on the plot that is. */
interface Shut { left: number | null; right: number | null }
/**
 * Four slopes over a rectangle, meeting at a ridge. With `shut` the ridge runs from side to side and a shared side ends in an
 * upright gable, so rain runs to the front and the back and never onto the neighbour.
 */
function hip(r: Rect, z: number, shut?: Shut): Mesh {
  const wide = !!shut || r.w >= r.h, half = (shut ? r.h : Math.min(r.w, r.h)) / 2, top = z + half * ROOF_PITCH;
  const x0 = r.x, x1 = r.x + r.w, y0 = r.y, y1 = r.y + r.h, end = shut ? Math.min(half, r.w * 0.45) : half;
  const gl = shut?.left != null && x0 <= shut.left + 0.1, gr = shut?.right != null && x1 >= shut.right - 0.1;
  const A = [x0 + (gl ? 0 : wide ? end : half), y0 + half], B = wide ? [x1 - (gr ? 0 : end), y0 + half] : [x0 + half, y1 - half];
  const v = (x: number, y: number, h: number) => [x, h, -y];
  const a = v(A[0]!, A[1]!, top), b = v(B[0]!, B[1]!, top), p = v(x0, y0, z), q = v(x1, y0, z), s = v(x1, y1, z), t = v(x0, y1, z);
  const tri = wide ? [p, q, b, p, b, a, q, s, b, s, t, a, s, a, b, t, p, a] : [p, q, a, q, s, b, q, b, a, s, t, b, t, p, a, t, a, b];
  return { m: "roof", positions: tri.flat() };
}

function roofOver(rects: Rect[], z: number, hideUnder: Rect[] = [], shut?: Shut): { meshes: Mesh[]; boxes: Box[] } {
  const big = maximalRects(rects.map((r) => grow(r, EXT / 2)));
  const meshes: Mesh[] = [], boxes: Box[] = [];
  for (const r of big) {
    const e = grow(r, EAVES);
    // Where a lower roof meets a taller wall, the slope runs into the wall rather than away from it.
    for (const u of hideUnder) {
      const reach = Math.min(e.w, e.h) / 2;
      if (Math.abs(r.y - (u.y + u.h)) < 0.3 && r.x < u.x + u.w && r.x + r.w > u.x) { e.y -= reach; e.h += reach; }
      else if (Math.abs(r.y + r.h - u.y) < 0.3 && r.x < u.x + u.w && r.x + r.w > u.x) e.h += reach;
      if (Math.abs(r.x - (u.x + u.w)) < 0.3 && r.y < u.y + u.h && r.y + r.h > u.y) { e.x -= reach; e.w += reach; }
      else if (Math.abs(r.x + r.w - u.x) < 0.3 && r.y < u.y + u.h && r.y + r.h > u.y) e.w += reach;
    }
    // No eaves over the neighbour's land.
    if (shut?.left != null && e.x < shut.left) { e.w -= shut.left - e.x; e.x = shut.left; }
    if (shut?.right != null && e.x + e.w > shut.right) e.w = shut.right - e.x;
    meshes.push(hip(e, z, shut));
    boxes.push(box("fascia", e, z - 0.16, z + 0.001));
  }
  return { meshes, boxes };
}

export function buildModel(p: Plan): Model {
  const layers: Layer[] = [], W = p.plot.width, D = p.plot.depth;
  const site: Layer = { key: "site", kind: "site", level: 0, building: "site", boxes: [], meshes: [], labels: [] };
  const quad = p.plot.kind === "quad" ? p.plot.corners : null, [x0, x1] = quad ? [quad[0]!.x, quad[1]!.x] : [0, W];
  if (quad) site.meshes.push(slab("grass", quad, -0.3, -0.12)); else site.boxes.push(box("grass", { x: 0, y: 0, w: W, h: D }, -0.3, -0.12));
  site.boxes.push(box("road", { x: -4, y: -7, w: W + 8, h: 6.4 }, -0.3, -0.16));
  const gates = p.site.filter((i) => i.kind === "gate" || i.kind === "pedestrianGate").map((i) => i.shape).sort((a, b) => a.x - b.x);
  const fence = (r: Rect) => site.boxes.push(box("fence", r, -0.12, 1.75));
  if (quad) for (let i = 1; i < 4; i++) {
    // Each length stands outside the line and runs on a little, so the corners meet.
    const a = quad[i]!, b = quad[(i + 1) % 4]!, d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, on = (q: Pt, run: number, out: number) => ({ x: q.x + ux * run + uy * out, y: q.y + uy * run - ux * out });
    site.meshes.push(slab("fence", [on(a, i > 1 ? -0.1 : 0, 0.15), on(b, i < 3 ? 0.1 : 0, 0.15), on(b, i < 3 ? 0.1 : 0, 0), on(a, i > 1 ? -0.1 : 0, 0)], -0.12, 1.75));
  } else { fence({ x: -0.15, y: 0, w: 0.15, h: D }); fence({ x: W, y: 0, w: 0.15, h: D }); fence({ x: -0.15, y: D, w: W + 0.3, h: 0.15 }); }
  let from = x0 - 0.15;
  for (const g of gates) { if (g.x > from + 0.02) fence({ x: from, y: -0.15, w: g.x - from, h: 0.15 }); from = Math.max(from, g.x + g.w); }
  if (from < x1) fence({ x: from, y: -0.15, w: x1 + 0.15 - from, h: 0.15 });
  for (const i of p.site) {
    const q = i.shape;
    if (i.kind === "parking") {
      site.boxes.push(box("paving", q, -0.12, -0.08));
      const c = { x: q.x + 0.35, y: q.y + 0.4, w: 1.8, h: 4.2 };
      site.boxes.push(box("car", c, 0.1, 0.75), box("glass", { x: c.x + 0.12, y: c.y + 0.9, w: 1.56, h: 2.2 }, 0.75, 1.35));
    } else if (i.kind === "path" || i.kind === "drive") site.boxes.push(box("paving", q, -0.12, -0.06));
    else if (i.kind === "sideFence") site.boxes.push(box("fence", q, -0.12, 1.75));
    else if (i.kind === "generator") site.boxes.push(box("metal", { x: q.x + 0.1, y: q.y + 0.1, w: q.w - 0.2, h: q.h - 0.2 }, -0.1, 1.1));
    else if (i.kind === "tank") site.boxes.push(box("metal", { x: q.x + 0.1, y: q.y + 0.1, w: q.w - 0.2, h: q.h - 0.2 }, -0.12, 2.9), box("tank", { x: q.x + 0.15, y: q.y + 0.15, w: q.w - 0.3, h: q.h - 0.3 }, 2.9, 4.3));
    else if (i.kind === "gatehouse" || i.kind === "outdoorKitchen") {
      if (i.kind === "gatehouse") site.boxes.push(box("wall", grow(q, -0.1), -0.12, 2.3), box("door", { x: q.x + q.w * 0.3, y: q.y + 0.07, w: 0.8, h: 0.05 }, -0.05, 2));
      else site.boxes.push(box("paving", q, -0.12, 0), box("wall", { x: q.x, y: q.y + q.h - 0.15, w: q.w, h: 0.15 }, 0, 1.3), box("step", { x: q.x + 0.2, y: q.y + q.h - 0.8, w: q.w - 0.4, h: 0.6 }, 0, 0.85));
      // The outdoor kitchen is drawn without its cover: a roof with no posts looks like a mistake, and posts are the engineer's job.
      if (i.kind === "gatehouse") site.meshes.push(hip(grow(q, 0.25), 2.3));
      if (i.kind === "gatehouse") site.boxes.push(box("fascia", grow(q, 0.25), 2.2, 2.301));
    } else if (i.kind === "septic" || i.kind === "soakaway" || i.kind === "borehole") site.boxes.push(box(i.kind === "borehole" ? "tank" : "earth", q, -0.12, i.kind === "borehole" ? 0.5 : -0.02));
  }
  layers.push(site);
  const shut: Shut | undefined = p.brief.attached && { left: sharedOn(p.brief, "left") ? 0 : null, right: sharedOn(p.brief, "right") ? W : null };

  for (const b of p.buildings) {
    b.storeys.forEach((s, i) => {
      const z = s.elevation, L: Layer = { key: `${b.id}-${s.level}`, kind: "storey", level: s.level, building: b.kind, boxes: [], meshes: [], labels: [] };
      for (const r of s.rooms) {
        if (r.type === "court") { L.boxes.push(box("court", r.shape, -0.119, -0.09)); continue; }
        const open = OPEN_AIR.has(r.type);
        // The hole for the stair goes through the upper floor.
        if (r.type === "stair" && s.level > 0) continue;
        const finish = open ? "paving" : r.type === "bath" || r.type === "wc" ? "wet" : "floor";
        // Upstairs, the floor edge shows on the outside, so it takes the wall colour with the finish on top.
        if (s.level && !open) L.boxes.push(box("wall", grow(r.shape, EXT / 2 - 0.001), z - 0.15, z - 0.012), box(finish, r.shape, z - 0.012, z));
        else L.boxes.push(box(finish, open ? r.shape : grow(r.shape, EXT / 2 - 0.005), z - (s.level ? 0.15 : 0.12), z - (open ? 0.04 : 0)));
        if (r.type !== "wardrobe" && r.type !== "store") L.labels.push({ text: r.name, x: r.shape.x + r.shape.w / 2, y: z + 0.9, z: -(r.shape.y + r.shape.h / 2) });
      }
      for (const w of s.walls) L.boxes.push(...wallBoxes(w, s, z));
      for (const q of guards(s)) L.boxes.push(box("wall", q, z - 0.15, z + 1.05));
      for (const st of b.stairs) if (st.fromLevel === s.level) {
        const q = s.rooms.find((r) => r.type === "stair")!.shape, half = st.risers / 2, fw = (q.h - 0.35) / 2, run = (half - 1) * st.going;
        const right = st.entry === "right", start = right ? q.x + q.w - 0.12 : q.x + 0.12, dir = right ? -1 : 1;
        for (let k = 0; k < half - 1; k++) {
          const x = start + dir * k * st.going, a = Math.min(x, x + dir * st.going);
          L.boxes.push(box("step", { x: a, y: q.y + 0.12, w: st.going, h: fw }, z + Math.max(0, (k - 1) * st.riser), z + (k + 1) * st.riser));
          const back = start + dir * (run - k * st.going), c = Math.min(back, back - dir * st.going);
          L.boxes.push(box("step", { x: c, y: q.y + q.h - 0.12 - fw, w: st.going, h: fw }, z + (half + k - 1) * st.riser, z + (half + k + 1) * st.riser));
        }
        const land = start + dir * run, far = right ? q.x + 0.1 : q.x + q.w - 0.1;
        L.boxes.push(box("step", { x: Math.min(land, far), y: q.y + 0.12, w: Math.abs(land - far), h: q.h - 0.24 }, z + half * st.riser - 0.16, z + half * st.riser));
      }
      layers.push(L);

      // Roof: everything on the top floor, plus any part of a lower floor with nothing above it.
      const above = b.storeys[i + 1], topZ = z + s.ceiling + 0.02;
      const mine = covered(s).map((r) => r.shape);
      const open = above ? mine.filter((r) => { const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; return !covered(above).some((q) => c.x > q.shape.x && c.x < q.shape.x + q.shape.w && c.y > q.shape.y && c.y < q.shape.y + q.shape.h); }) : mine;
      if (open.length) {
        const roof = roofOver(open, topZ, above ? covered(above).map((r) => r.shape) : [], b.kind === "main" ? shut : undefined);
        layers.push({ key: `${b.id}-roof-${s.level}`, kind: "roof", level: s.level, building: b.kind, boxes: roof.boxes, meshes: roof.meshes, labels: [] });
      }
    });
  }
  return { layers, centre: [W / 2, 1.5, -D / 2 + 2], radius: Math.hypot(W, D) / 2 };
}
