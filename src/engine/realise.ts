/** Turns placed rooms into walls, doors and windows. Returns null if a needed door has nowhere to go. */
import {
  EPS, EXT, HABITABLE, INT, OPEN_AIR, isBed, r2, type Door, type DoorMove, type PlanWindow, type Rect, type Room, type RoomType,
  type Storey, type Wall,
} from "./model";
import { STAIR } from "./rooms";
import { OUT, type Cell, type Link } from "./strips";
import { overlaps, wallAxis, wallLength, type Blank } from "./geometry";

export interface Place { ox: number; oy: number; W: number; mirror: boolean }

export const toRoom = (c: Cell, p: Place): Room => {
  const x0 = p.mirror ? p.W - c.u1 : c.u0, x1 = p.mirror ? p.W - c.u0 : c.u1;
  return {
    id: c.id, type: c.type, name: c.name, ...(c.servesRoom ? { servesRoom: c.servesRoom } : {}),
    shape: { kind: "rect", x: r2(p.ox + x0), y: r2(p.oy + c.v0), w: r2(x1 - x0), h: r2(c.v1 - c.v0) },
  };
};

/** Compass bearing faced by each side of the plot, given the bearing the front faces. */
export const bearings = (front: number) => ({ front, back: (front + 180) % 360, left: (front + 90) % 360, right: (front + 270) % 360 });

export function buildWalls(rooms: Room[]): Wall[] {
  const walls: Wall[] = [];
  const add = (axis: "x" | "y") => {
    // Every line that a room edge sits on, cut where any room starts or ends.
    const lines = new Map<number, { lo: number; hi: number }[]>();
    for (const r of rooms) {
      const s = r.shape;
      const [p0, p1, q0, q1] = axis === "x" ? [s.y, s.y + s.h, s.x, s.x + s.w] : [s.x, s.x + s.w, s.y, s.y + s.h];
      for (const p of [p0, p1]) { const k = r2(p); if (!lines.has(k)) lines.set(k, []); lines.get(k)!.push({ lo: q0, hi: q1 }); }
    }
    for (const [pos, segs] of [...lines].sort((a, b) => a[0] - b[0])) {
      const cuts = [...new Set(segs.flatMap((s) => [r2(s.lo), r2(s.hi)]))].sort((a, b) => a - b);
      let run: { a: Room | null; b: Room | null; lo: number; hi: number } | null = null;
      const flush = () => {
        if (!run) return;
        const { a, b, lo, hi } = run;
        run = null;
        const oa = !a || OPEN_AIR.has(a.type), ob = !b || OPEN_AIR.has(b.type);
        if (oa && ob) return;
        const ext = oa || ob;
        walls.push({
          id: `${axis}${pos}-${lo}`,
          a: axis === "x" ? { x: lo, y: pos } : { x: pos, y: lo },
          b: axis === "x" ? { x: hi, y: pos } : { x: pos, y: hi },
          thickness: ext ? EXT : INT, exterior: ext, rooms: [a?.id ?? null, b?.id ?? null],
        });
      };
      const find = (q: number, side: -1 | 1) => rooms.find((r) => {
        const s = r.shape;
        const [p0, p1, q0, q1] = axis === "x" ? [s.y, s.y + s.h, s.x, s.x + s.w] : [s.x, s.x + s.w, s.y, s.y + s.h];
        return q > q0 && q < q1 && pos + side * 0.03 > p0 && pos + side * 0.03 < p1;
      }) ?? null;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const lo = cuts[i]!, hi = cuts[i + 1]!, q = (lo + hi) / 2;
        const a = find(q, -1), b = find(q, 1);
        if (a === b) { flush(); continue; }
        if (run && (run as { a: Room | null }).a === a && (run as { b: Room | null }).b === b) (run as { hi: number }).hi = hi;
        else { flush(); run = { a, b, lo, hi }; }
      }
      flush();
    }
  };
  add("x");
  add("y");
  return walls;
}

const doorWidth = (kind: Link["kind"], a: RoomType | null, b: RoomType | null) => {
  if (kind === "entrance") return b && isBed(b) ? 0.9 : 1.2; // a room to let has a single door
  if (kind === "sliding") return 1.8;
  if (kind === "shutter") return 2.4;
  const small = [a, b].some((t) => t === "bath" || t === "wc" || t === "store" || t === "wardrobe" || t === "laundry" || t === "inverter");
  return small ? 0.75 : 0.9;
};

interface Candidate { door: Door; swing: Rect | null; cost: number }

/** Floor area a door leaf sweeps. */
export function swingRect(d: Pick<Door, "at" | "axis" | "width" | "swing">, thickness: number): Rect | null {
  if (!d.swing) return null;
  const { dir } = d.swing, w = d.width, t = thickness / 2;
  const depth = w > 1 ? w / 2 : w; // the 1.2 m entrance has two leaves
  return d.axis === "x"
    ? { x: d.at.x - w / 2, y: dir > 0 ? d.at.y + t : d.at.y - t - depth, w, h: depth }
    : { x: dir > 0 ? d.at.x + t : d.at.x - t - depth, y: d.at.y - w / 2, w: depth, h: w };
}

function candidates(link: Link, rooms: Map<string, Room>, walls: Wall[], was?: Door, pinned = false, blank?: Blank): Candidate[] {
  const A = link.a === OUT ? null : link.a, B = link.b === OUT ? null : link.b;
  const ra = A ? rooms.get(A)! : null, rb = B ? rooms.get(B)! : null;
  const out: Candidate[] = [];
  const outside = !A || !B;
  /** When a wall has been moved, a door stays as close as it can to where it was. */
  const kept = (d: Door, usual: number) => !was ? usual : d.axis !== was.axis ? 50 : Math.abs(d.axis === "x" ? d.at.x - was.at.x : d.at.y - was.at.y) + Math.abs(d.width - was.width) * 2
    + (pinned ? Math.abs(d.axis === "x" ? d.at.y - was.at.y : d.at.x - was.at.x) : 0)
    + (d.swing?.into === was.swing?.into ? 0 : 1) + (d.swing?.hinge === was.swing?.hinge ? 0 : 0.2);
  const isOpen = (id: string | null) => id === null || OPEN_AIR.has(rooms.get(id)!.type);
  for (const w of walls) {
    const [p, q] = w.rooms;
    const inner = A ?? B!;
    if (outside) {
      if (!(p === inner && isOpen(q)) && !(q === inner && isOpen(p))) continue;
      const other = p === inner ? q : p;
      const ot = other ? rooms.get(other)!.type : null;
      if (link.kind === "entrance" && ot !== "porch") continue;
      if (link.kind === "sliding" && ot !== "court") continue;
      if (link.kind === "back" && (ot === "porch" || ot === "court")) continue;
      // A shop opens to the road, and its own back door to the compound.
      if (link.kind === "shutter" || rooms.get(inner)!.type === "shop") { const q = rooms.get(inner)!.shape; if (wallAxis(w) !== "x" || Math.abs(w.a.y - (link.kind === "shutter" ? q.y : q.y + q.h)) > EPS) continue; }
      if (blank && !other && wallAxis(w) === "y" && blank(Math.abs(w.a.x - rooms.get(inner)!.shape.x) < EPS ? "left" : "right", w.a.x)) continue;
    } else if (!((p === A && q === B) || (p === B && q === A))) continue;
    const axis = wallAxis(w), len = wallLength(w);
    const lo = axis === "x" ? w.a.x : w.a.y, hi = lo + len, pos = axis === "x" ? w.a.y : w.a.x;
    const mk = (c: number, width: number, swing: Door["swing"], cost: number): Candidate => {
      const door: Door = {
        id: `d-${link.a}-${link.b}`, wallId: w.id, kind: link.kind, at: axis === "x" ? { x: r2(c), y: pos } : { x: pos, y: r2(c) },
        width: r2(width), height: link.kind === "opening" || link.kind === "shutter" ? 2.4 : 2.1, axis, between: [A, B], swing,
      };
      return { door, swing: swingRect(door, w.thickness), cost: kept(door, cost) };
    };
    const old = was && was.axis === axis ? (axis === "x" ? was.at.x : was.at.y) : null;
    if (link.kind === "opening") {
      const nib = 0.2;
      if (old !== null && old - was!.width / 2 >= lo + nib - EPS && old + was!.width / 2 <= hi - nib + EPS) out.push(mk(old, was!.width, null, 0));
      const max = [ra, rb].some((r) => r?.type === "living" || r?.type === "dining") ? 3 : 2.1;
      const width = Math.min(max, len - 2 * nib);
      if (width >= 0.85) out.push(mk((lo + hi) / 2, width, null, 0));
      // Narrower openings pushed to one end, for when a door needs the middle.
      for (const n of [1.5, 1.2, 0.9]) if (n < width - 0.05) out.push(mk(hi - nib - n / 2, n, null, 2 - n), mk(lo + nib + n / 2, n, null, 2 - n));
      continue;
    }
    const clear = 0.17;
    const wide = doorWidth(link.kind, ra?.type ?? null, rb?.type ?? null);
    const width = link.kind === "entrance" && len < wide + 2 * clear ? 0.9 : wide; // single leaf where a pair will not fit
    if (len < width + 2 * clear) continue;
    if (link.kind === "sliding") { out.push(mk((lo + hi) / 2, Math.min(2.4, Math.max(width, len * 0.45)), null, 0)); continue; }
    if (link.kind === "shutter") { out.push(mk((lo + hi) / 2, width, null, 0)); continue; }
    const c0 = lo + clear + width / 2, c1 = hi - clear - width / 2;
    const spots = [c0, c1, (c0 + c1) / 2];
    for (let c = c0 + 0.3; c < c1; c += 0.3) spots.push(c);
    if (old !== null && old >= c0 - EPS && old <= c1 + EPS) spots.push(old);
    // Room the leaf opens into: bedrooms, bathrooms and stores take their own door.
    const into: { id: string; cost: number }[] = [];
    if (outside) into.push({ id: inner, cost: 0 });
    else if (link.kind === "entrance") into.push({ id: B!, cost: 0 }); // an upstairs front door opens into the flat, not over the landing
    else {
      const rank = (r: Room) => {
        const other = [ra, rb].find((o) => o !== r)!.type;
        if (isBed(r.type)) return other === "bath" || other === "wardrobe" ? 2 : 0;
        if (r.type === "hall" || r.type === "foyer") return 4;
        if (r.type === "living" || r.type === "dining" || r.type === "lounge") return 3;
        return HABITABLE.has(r.type) ? 1 : 0.5;
      };
      into.push({ id: A!, cost: rank(ra!) }, { id: B!, cost: rank(rb!) });
    }
    for (const c of spots) for (const t of into) {
      const dir: 1 | -1 = (p === t.id ? -1 : 1);
      const nearStart = c - lo < hi - c;
      const hinge = c === old && was?.swing ? was.swing.hinge : nearStart ? "start" : "end";
      const corner = Math.min(c - c0, c1 - c);
      out.push(mk(c, width, { into: t.id, hinge, dir }, t.cost + (link.kind === "entrance" && !(rb && isBed(rb.type)) ? Math.abs(c - (c0 + c1) / 2) * 0.5 : corner * 0.8)));
    }
  }
  return out.sort((x, y) => x.cost - y.cost);
}

const netOf = (r: Room, walls: Wall[]): Rect => {
  let l = 0, ri = 0, f = 0, b = 0;
  for (const w of walls) if (w.rooms.includes(r.id)) {
    const t = w.thickness / 2;
    if (wallAxis(w) === "x") { if (Math.abs(w.a.y - r.shape.y) < EPS) f = Math.max(f, t); else b = Math.max(b, t); }
    else if (Math.abs(w.a.x - r.shape.x) < EPS) l = Math.max(l, t); else ri = Math.max(ri, t);
  }
  return { x: r.shape.x + l, y: r.shape.y + f, w: r.shape.w - l - ri, h: r.shape.h - f - b };
};

function placeDoors(links: Link[], roomList: Room[], walls: Wall[], was?: Map<Link, Door>, stuck?: (l: Link) => void, pinned?: Set<Link>, blank?: Blank): Door[] | null {
  const rooms = new Map(roomList.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const uniq = links.filter((l) => { const k = [l.a, l.b].sort().join("|"); if (seen.has(k) && l.a !== OUT) return false; seen.add(k); return true; });
  const items: { link: Link; cands: Candidate[] }[] = [];
  for (const link of uniq) {
    if ((link.a !== OUT && !rooms.has(link.a)) || (link.b !== OUT && !rooms.has(link.b))) { if (link.optional) continue; return null; }
    const cands = candidates(link, rooms, walls, was?.get(link), pinned?.has(link), blank).filter((c) => {
      if (!c.swing) return true;
      const n = netOf(rooms.get(c.door.swing!.into)!, walls);
      return c.swing.x >= n.x - 0.02 && c.swing.y >= n.y - 0.02 && c.swing.x + c.swing.w <= n.x + n.w + 0.02 && c.swing.y + c.swing.h <= n.y + n.h + 0.02;
    });
    if (!cands.length) { if (link.optional) continue; stuck?.(link); return null; }
    items.push({ link, cands });
  }
  // A door someone placed comes first, and the others make way for it.
  items.sort((a, b) => Number(!!pinned?.has(b.link)) - Number(!!pinned?.has(a.link)) || Number(!!a.link.optional) - Number(!!b.link.optional) || a.cands.length - b.cands.length);
  const placed: Candidate[] = [];
  const clash = (c: Candidate) => placed.some((o) => {
    if (o.door.wallId === c.door.wallId || (o.door.axis === c.door.axis && Math.abs(o.door.axis === "x" ? o.door.at.y - c.door.at.y : o.door.at.x - c.door.at.x) < EPS)) {
      const d = Math.abs(o.door.axis === "x" ? o.door.at.x - c.door.at.x : o.door.at.y - c.door.at.y);
      if (d < (o.door.width + c.door.width) / 2 + 0.1) return true;
    }
    if (c.swing && o.swing && overlaps(c.swing, o.swing, 0.02)) return true;
    // A leaf must not sweep across another doorway.
    const mouth = (x: Candidate): Rect => x.door.axis === "x"
      ? { x: x.door.at.x - x.door.width / 2 + 0.05, y: x.door.at.y - 0.35, w: x.door.width - 0.1, h: 0.7 }
      : { x: x.door.at.x - 0.35, y: x.door.at.y - x.door.width / 2 + 0.05, w: 0.7, h: x.door.width - 0.1 };
    if (c.swing && overlaps(c.swing, mouth(o), 0.02)) return true;
    if (o.swing && overlaps(o.swing, mouth(c), 0.02)) return true;
    return false;
  });
  let budget = 4000;
  const solve = (i: number): boolean => {
    if (i === items.length) return true;
    if (--budget < 0) return false;
    const { link, cands } = items[i]!;
    for (const c of cands) { if (clash(c)) continue; placed.push(c); if (solve(i + 1)) return true; placed.pop(); }
    return link.optional ? solve(i + 1) : false;
  };
  if (!solve(0)) return null;
  return placed.map((c) => c.door);
}

const WINDOW: Partial<Record<RoomType, { w: number; h: number; sill: number; max: number }>> = {
  living: { w: 1.8, h: 1.5, sill: 0.9, max: 2 }, dining: { w: 1.8, h: 1.5, sill: 0.9, max: 1 }, kitchen: { w: 1.5, h: 1.2, sill: 1.1, max: 1 },
  master: { w: 1.8, h: 1.5, sill: 0.9, max: 1 }, bedroom: { w: 1.5, h: 1.5, sill: 0.9, max: 1 }, study: { w: 1.5, h: 1.5, sill: 0.9, max: 1 },
  prayer: { w: 1.2, h: 1.5, sill: 0.9, max: 1 }, lounge: { w: 1.8, h: 1.5, sill: 0.9, max: 1 }, bath: { w: 0.6, h: 0.6, sill: 1.6, max: 1 },
  wc: { w: 0.6, h: 0.6, sill: 1.6, max: 1 }, wardrobe: { w: 0.6, h: 0.6, sill: 1.6, max: 1 }, store: { w: 0.6, h: 0.6, sill: 1.6, max: 1 },
  laundry: { w: 0.9, h: 0.9, sill: 1.3, max: 1 }, inverter: { w: 0.6, h: 0.6, sill: 1.6, max: 1 }, hall: { w: 1.0, h: 1.5, sill: 0.9, max: 2 },
  stair: { w: 1.2, h: 1.2, sill: 1.5, max: 1 }, foyer: { w: 0.6, h: 1.5, sill: 0.9, max: 1 },
  shop: { w: 1.2, h: 0.6, sill: 1.9, max: 1 },
};

function placeWindows(rooms: Room[], walls: Wall[], doors: Door[], front: number, blank?: Blank): PlanWindow[] {
  const out: PlanWindow[] = [];
  const by = new Map(rooms.map((r) => [r.id, r]));
  const bear = bearings(front);
  for (const r of rooms) {
    const spec = WINDOW[r.type];
    if (!spec) continue;
    // Free stretches of outside wall, longest first, at most one side at a time.
    const free: { w: Wall; lo: number; hi: number; side: string; toPorch: boolean }[] = [];
    for (const w of walls) {
      if (!w.exterior || !w.rooms.includes(r.id)) continue;
      const other = w.rooms[0] === r.id ? w.rooms[1] : w.rooms[0];
      const axis = wallAxis(w), len = wallLength(w), lo0 = axis === "x" ? w.a.x : w.a.y;
      const side = axis === "x" ? (Math.abs(w.a.y - r.shape.y) < EPS ? "front" : "back") : Math.abs(w.a.x - r.shape.x) < EPS ? "left" : "right";
      if (blank && !other && axis === "y" && blank(side, w.a.x)) continue;
      let parts = [{ lo: lo0 + 0.25, hi: lo0 + len - 0.25 }];
      for (const d of doors) if (d.wallId === w.id) {
        const c = axis === "x" ? d.at.x : d.at.y, a = c - d.width / 2 - 0.25, b = c + d.width / 2 + 0.25;
        parts = parts.flatMap((p) => (b <= p.lo || a >= p.hi ? [p] : [{ lo: p.lo, hi: a }, { lo: b, hi: p.hi }].filter((q) => q.hi > q.lo)));
      }
      for (const p of parts) if (p.hi - p.lo >= 0.6 - 1e-6) free.push({ w, ...p, side, toPorch: !!other && by.get(other)!.type === "porch" });
    }
    free.sort((a, b) => Number(a.toPorch) - Number(b.toPorch) || b.hi - b.lo - (a.hi - a.lo));
    const sides = new Set<string>();
    const wantSides = HABITABLE.has(r.type) ? 2 : r.type === "hall" ? 2 : 1;
    for (const f of free) {
      if (sides.has(f.side) || sides.size >= wantSides) continue;
      sides.add(f.side);
      const len = f.hi - f.lo;
      const count = r.type === "living" && len > 4.6 ? 2 : r.type === "hall" && len > 4 ? Math.min(3, Math.floor(len / 2.4)) : 1;
      for (let i = 0; i < count; i++) {
        const slot = len / count, width = Math.min(spec.w, slot - (count > 1 ? 0.4 : 0)), c = f.lo + slot * (i + 0.5);
        if (width < 0.55) continue;
        const axis = wallAxis(f.w);
        out.push({
          id: `w-${r.id}-${f.side}${i}`, wallId: f.w.id, roomId: r.id, axis, width: r2(width), height: spec.h, sill: spec.sill,
          at: axis === "x" ? { x: r2(c), y: f.w.a.y } : { x: f.w.a.x, y: r2(c) }, facing: bear[f.side as keyof typeof bear],
        });
      }
    }
  }
  return out;
}

export function realiseStorey(cells: Cell[], links: Link[], place: Place, level: number, front: number, name?: string, blank?: Blank): Storey | null {
  const rooms = cells.filter((c) => c.level === level).map((c) => toRoom(c, place));
  const ids = new Set(rooms.map((r) => r.id));
  const mine = links.filter((l) => (l.a === OUT || ids.has(l.a)) && (l.b === OUT || ids.has(l.b)));
  const walls = buildWalls(rooms);
  const doors = placeDoors(mine, rooms, walls, undefined, undefined, undefined, blank);
  if (!doors) return null;
  const windows = placeWindows(rooms, walls, doors, front, blank);
  return { level, name: name ?? (level === 0 ? "Ground floor" : "First floor"), elevation: r2(level * STAIR.floorToFloor), ceiling: STAIR.ceiling, rooms, walls, doors, windows };
}

/** Where a door placed by hand should stand, on the rooms as they are now. */
function aim(d: Door, m: DoorMove, rooms: Room[]): Door {
  const q = rooms.find((r) => r.id === (d.between[0] ?? d.between[1]))?.shape;
  if (!q) return d;
  const axis = m.side === "front" || m.side === "back" ? "x" : "y", into = m.into === null ? null : d.between[m.into];
  const at = axis === "x" ? { x: r2(q.x + m.at / 100), y: m.side === "front" ? q.y : r2(q.y + q.h) } : { x: m.side === "left" ? q.x : r2(q.x + q.w), y: r2(q.y + m.at / 100) };
  return { ...d, axis, at, swing: d.swing && { ...d.swing, hinge: m.hinge ?? d.swing.hinge, into: into ?? d.swing.into } };
}

/** Draws a floor again after its rooms have changed size or a door was placed by hand. Every other door is kept, as near as possible to where it was. */
export function redraw(from: Storey, rooms: Room[], front: number, placed: DoorMove[] = [], blank?: Blank): { ok: true; storey: Storey } | { ok: false; door: [string | null, string | null] | null } {
  const walls = buildWalls(rooms), pins = new Map(placed.map((m) => [m.door, m]));
  const was = new Map(from.doors.map((d): [Link, Door] => { const m = pins.get(d.id); return [{ a: d.between[0] ?? OUT, b: d.between[1] ?? OUT, kind: d.kind }, m ? aim(d, m, rooms) : d]; }));
  const links = [...was.keys()], mine = new Map([...was].filter(([, d]) => pins.has(d.id))), pinned = new Set(mine.keys());
  let door: [string | null, string | null] | null = null;
  // Doors stay as near as they can to where they were. If that jams, set them out afresh, the way a new plan does.
  const doors = placeDoors(links, rooms, walls, was, (l) => { door = was.get(l)!.between; }, pinned, blank) ?? (door ? null : placeDoors(links, rooms, walls, mine, undefined, pinned, blank));
  return doors ? { ok: true, storey: { ...from, rooms, walls, doors, windows: placeWindows(rooms, walls, doors, front, blank) } } : { ok: false, door };
}
