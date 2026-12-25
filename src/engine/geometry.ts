import { EPS, EXT, INT, OPEN_AIR, type Rect, type Room, type Storey, type Wall, type Building, type Plan } from "./model";
import { landArea, toFence } from "./plot";

export const right = (r: Rect) => r.x + r.w;
export const top = (r: Rect) => r.y + r.h;
export const overlaps = (a: Rect, b: Rect, tol = EPS) =>
  Math.min(right(a), right(b)) - Math.max(a.x, b.x) > tol && Math.min(top(a), top(b)) - Math.max(a.y, b.y) > tol;
export const inside = (a: Rect, b: Rect, tol = EPS) =>
  a.x >= b.x - tol && a.y >= b.y - tol && right(a) <= right(b) + tol && top(a) <= top(b) + tol;
export const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
export const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
export const gapBetween = (a: Rect, b: Rect) => {
  const dx = Math.max(0, a.x - right(b), b.x - right(a)), dy = Math.max(0, a.y - top(b), b.y - top(a));
  return dx && dy ? Math.hypot(dx, dy) : dx + dy;
};
/** The gap to the nearest of these. The same answer as the smallest `gapBetween`, but it skips the slow part where it cannot matter: setting out a site asks this for thousands of spots. */
export const nearest = (a: Rect, rs: Rect[]): number => {
  let least = Infinity;
  for (const b of rs) {
    const dx = Math.max(0, a.x - right(b), b.x - right(a)), dy = Math.max(0, a.y - top(b), b.y - top(a));
    if (dx < least && dy < least) least = Math.min(least, dx && dy ? Math.hypot(dx, dy) : dx + dy);
  }
  return least;
};
export const bbox = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map(right)) - x, h: Math.max(...rs.map(top)) - y };
};

/** Roof shape used by the 3D view and the cost estimate: pitch in degrees, eaves in metres. */
export const ROOF = { pitch: 20, eaves: 0.6 };

export const wallLength = (w: Wall) => Math.abs(w.b.x - w.a.x) + Math.abs(w.b.y - w.a.y);
export const wallAxis = (w: Wall): "x" | "y" => (Math.abs(w.a.y - w.b.y) < EPS ? "x" : "y");

/** Which side of a room a wall sits on. */
export function sideOf(room: Room, w: Wall): "left" | "right" | "front" | "back" {
  const r = room.shape;
  if (wallAxis(w) === "x") return Math.abs(w.a.y - r.y) < EPS ? "front" : "back";
  return Math.abs(w.a.x - r.x) < EPS ? "left" : "right";
}

const clearCache = new WeakMap<Storey, Map<string, Rect>>();
/** Clear inside size of a room, wall face to wall face. Uses the thickest wall on each side. */
export function clearRect(s: Storey, room: Room): Rect {
  let m = clearCache.get(s);
  if (!m) {
    m = new Map();
    for (const r of s.rooms) {
      const t = { left: 0, right: 0, front: 0, back: 0 };
      for (const w of s.walls) if (w.rooms.includes(r.id)) { const k = sideOf(r, w); t[k] = Math.max(t[k], w.thickness / 2); }
      const q = r.shape;
      m.set(r.id, { x: q.x + t.left, y: q.y + t.front, w: q.w - t.left - t.right, h: q.h - t.front - t.back });
    }
    clearCache.set(s, m);
  }
  return m.get(room.id)!;
}
export const clearArea = (s: Storey, r: Room) => { const c = clearRect(s, r); return c.w * c.h; };

/** Rooms with a roof over them: everything except open courts. */
export const covered = (s: Storey) => s.rooms.filter((r) => r.type !== "court");

/** Area to the outside face of the walls, from the true outline rather than a bounding box. */
export function grossArea(s: Storey): number {
  const rooms = covered(s);
  const centreArea = rooms.reduce((t, r) => t + r.shape.w * r.shape.h, 0);
  // The outer half of every outside wall, plus corners. Convex and concave corners cancel except four.
  let edge = 0;
  for (const w of s.walls) if (w.exterior && !w.rooms.some((id) => id && s.rooms.find((r) => r.id === id)?.type === "porch")) edge += wallLength(w) * (EXT / 2);
  return centreArea + edge + 4 * (EXT / 2) ** 2;
}
export const enclosedArea = (s: Storey) => {
  const open = s.rooms.filter((r) => OPEN_AIR.has(r.type) && r.type !== "court").reduce((t, r) => t + r.shape.w * r.shape.h, 0);
  return grossArea(s) - open;
};

export const mainBuilding = (p: Plan): Building => p.buildings.find((b) => b.kind === "main")!;
/** Low walls round an upstairs landing: along every side with no room beside it. */
export function guards(s: Storey): Rect[] {
  if (!s.level) return [];
  const t = 0.12;
  return s.rooms.filter((r) => r.type === "porch" || r.type === "balcony").flatMap(({ id, shape: q }) => {
    const beside = (x: number, y: number) => s.rooms.some((r) => r.id !== id && x > r.shape.x && x < r.shape.x + r.shape.w && y > r.shape.y && y < r.shape.y + r.shape.h);
    const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
    return [
      ...(beside(cx, q.y - 0.1) ? [] : [{ x: q.x, y: q.y, w: q.w, h: t }]), ...(beside(cx, q.y + q.h + 0.1) ? [] : [{ x: q.x, y: q.y + q.h - t, w: q.w, h: t }]),
      ...(beside(q.x - 0.1, cy) ? [] : [{ x: q.x, y: q.y, w: t, h: q.h }]), ...(beside(q.x + q.w + 0.1, cy) ? [] : [{ x: q.x + q.w - t, y: q.y, w: t, h: q.h }]),
    ];
  });
}

/** Built-up area of the whole plan, all floors, porches included. */
export const builtUpArea = (p: Plan) => p.buildings.reduce((t, b) => t + b.storeys.reduce((u, s) => u + grossArea(s), 0), 0);
/** Ground covered by roofed structures. */
export function footprintArea(p: Plan): number {
  const roofed = p.site.filter((i) => i.kind === "gatehouse" || i.kind === "outdoorKitchen" || i.kind === "generator");
  return p.buildings.reduce((t, b) => t + grossArea(b.storeys[0]!), 0) + roofed.reduce((t, i) => t + i.shape.w * i.shape.h, 0);
}
export const coverage = (p: Plan) => footprintArea(p) / landArea(p.plot);
export const buildable = (p: Pick<Plan, "plot" | "setbacks">): Rect => ({
  x: p.setbacks.left, y: p.setbacks.front, w: p.plot.width - p.setbacks.left - p.setbacks.right, h: p.plot.depth - p.setbacks.front - p.setbacks.rear,
});
/** An outside wall that looks at the neighbour from closer than this gets no window and no door. Only where the house may stand on the boundary. */
const BLANK = 1.5;
/** Tells which outside walls must stay blank: those on, or right beside, a side boundary the house is allowed to touch. */
export type Blank = (side: string, x: number) => boolean;
export const blankWalls = (plot: Plan["plot"], s: Pick<Plan["setbacks"], "left" | "right">): Blank => {
  // On a slanted boundary the wall is nearest at one corner, so the distance is counted from there. That can only blank more, never less.
  const own = plot.kind === "quad" ? plot.margins : s;
  return (side, x) => (side === "left" && own.left < 0.5 && x - EXT / 2 - s.left + own.left < BLANK) || (side === "right" && own.right < 0.5 && plot.width - x - EXT / 2 - s.right + own.right < BLANK);
};
/** Outline boxes of a storey to the outside wall face. */
export const outerRects = (s: Storey) => covered(s).map((r) => grow(r.shape, EXT / 2));
/** Where a building starts, counted from the road boundary. */
export const frontOf = (b: Building) => Math.min(...covered(b.storeys[0]!).map((r) => (r.type === "porch" ? r.shape.y : r.shape.y - EXT / 2)));
/** Smallest gap from the septic tank or the soakaway to any building or the fence. Null when the plan has neither. */
export function drainGap(p: Pick<Plan, "plot" | "buildings" | "site">): number | null {
  const drains = p.site.filter((i) => i.kind === "septic" || i.kind === "soakaway").map((i) => i.shape), solid = p.buildings.flatMap((b) => outerRects(b.storeys[0]!));
  return drains.length ? Math.min(...drains.map((r) => openAround(r, solid, p.plot))) : null;
}
/** Open ground around something in the compound, up to the nearest building or the fence. */
export const openAround = (r: Rect, solid: Rect[], plot: Plan["plot"]) => Math.min(nearest(r, solid), toFence(r, plot));
export { EXT, INT };
