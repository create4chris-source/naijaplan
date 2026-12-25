/**
 * Placing doors by hand.
 *
 * A door slides along its wall, turns its hinge round, or opens into the other room. A back door can also go on another
 * outside wall. It keeps joining the same two rooms, so nobody ends up walking through a bedroom. Doors in the way move over.
 */
import { DOORS, moveWalls, original, type Moved, type Side } from "./edit";
import { clearRect, mainBuilding, wallAxis, wallLength } from "./geometry";
import { EPS, OPEN_AIR, type Door, type DoorMove, type Plan, type Room, type Storey } from "./model";

/** Space a door needs between its frame and the end of the wall, measured from the middle of the crossing wall. */
const NIB = { opening: 0.2, door: 0.17 };
const BLOCKED = "The door does not fit there. It needs space to open, clear of other doors.";
const home = (s: Storey, d: Door): Room => s.rooms.find((r) => r.id === (d.between[0] ?? d.between[1]))!;
const find = (p: Plan, level: number, id: string) => { const s = mainBuilding(p).storeys.find((q) => q.level === level), d = s?.doors.find((q) => q.id === id); return s && d ? { s, d } : null; };

/** Where a door stands now, in the terms a move is written in. */
export function standing(s: Storey, d: Door): DoorMove {
  const q = home(s, d).shape, x = d.axis === "x";
  const side: Side = x ? (Math.abs(d.at.y - q.y) < EPS ? "front" : "back") : Math.abs(d.at.x - q.x) < EPS ? "left" : "right";
  return { level: s.level, door: d.id, side, at: Math.round((x ? d.at.x - q.x : d.at.y - q.y) * 100), hinge: d.kind === "entrance" && d.width > 1 ? null : (d.swing?.hinge ?? null), into: d.swing ? (d.between.indexOf(d.swing.into) as 0 | 1) : null };
}

export interface Stretch { side: Side; /** How near the ends of the wall the middle of the door can be, in centimetres. */ from: number; to: number }
/** Every stretch of wall this door could stand on. */
export function stretches(s: Storey, d: Door): Stretch[] {
  if (d.kind === "sliding") return [];
  const r = home(s, d), q = r.shape, out: Stretch[] = [], type = (id: string | null) => s.rooms.find((x) => x.id === id)?.type;
  const other = d.between.includes(null) ? null : d.between[1];
  for (const w of s.walls) {
    if (!w.rooms.includes(r.id)) continue;
    const far = w.rooms[0] === r.id ? w.rooms[1] : w.rooms[0], t = type(far);
    if (other ? far !== other : d.kind === "entrance" ? t !== "porch" : !(far === null || (t && OPEN_AIR.has(t) && t !== "porch" && t !== "court"))) continue;
    const x = wallAxis(w) === "x", start = x ? w.a.x - q.x : w.a.y - q.y, need = d.width / 2 + NIB[d.kind === "opening" ? "opening" : "door"];
    const from = Math.ceil((start + need) * 100 - 0.01), to = Math.floor((start + wallLength(w) - need) * 100 + 0.01);
    if (to >= from) out.push({ side: x ? (Math.abs(w.a.y - q.y) < EPS ? "front" : "back") : Math.abs(w.a.x - q.x) < EPS ? "left" : "right", from, to });
  }
  return out;
}

/** Doors people can place on this floor. */
export const placeable = (s: Storey) => s.doors.filter((d) => { const x = stretches(s, d); return d.kind === "opening" ? x.some((q) => q.to - q.from > 1) : x.length > 0; });

/** From the inside corner of the room to the near side of the door frame, in metres. */
export function fromCorner(s: Storey, d: Door): number {
  const c = clearRect(s, home(s, d));
  return d.axis === "x" ? d.at.x - d.width / 2 - c.x : d.at.y - d.width / 2 - c.y;
}

const same = (a: DoorMove, b: DoorMove) => a.side === b.side && Math.abs(a.at - b.at) <= 1 && (a.hinge === b.hinge || a.hinge === null || b.hinge === null) && a.into === b.into;

/** The plan with this door exactly there, or the reason it cannot be. */
export function placeDoor(p: Plan, m: DoorMove): Moved {
  const moves = p.edits?.moves ?? [], others = (p.edits?.doors ?? []).filter((d) => d.level !== m.level || d.door !== m.door);
  // Back where we would have drawn it: then it is not a change any more.
  for (const doors of [others, [...others, m]]) {
    const r = moveWalls(p, moves, doors);
    if (!r.ok) { if (doors !== others) return r.why === DOORS ? { ok: false, why: BLOCKED } : r; continue; }
    const now = find(r.plan, m.level, m.door);
    if (now && same(standing(now.s, now.d), m)) return r;
  }
  return { ok: false, why: BLOCKED };
}

export interface Slide { plan: Plan | null; why: string | null }
/** One step along the wall. Where the next spot is taken, it goes on to the first one that is free. */
export function slide(p: Plan, level: number, id: string, way: 1 | -1, step = 10): Slide {
  const f = find(p, level, id);
  if (!f) return { plan: null, why: BLOCKED };
  const now = standing(f.s, f.d), on = stretches(f.s, f.d).find((x) => x.side === now.side && now.at >= x.from - 1 && now.at <= x.to + 1), end = on ? (way > 0 ? on.to : on.from) : now.at;
  if ((end - now.at) * way <= 1) return { plan: null, why: "The door is at the end of its wall." };
  let why = BLOCKED;
  for (let at = now.at; at !== end; ) {
    at = way > 0 ? Math.min(end, at + step) : Math.max(end, at - step);
    const r = placeDoor(p, { ...now, at });
    if (r.ok) return { plan: r.plan, why: Math.abs(at - now.at) > step ? "We skipped the places in between, where the door would not fit." : null };
    if (at === now.at + step * way || at === end) why = r.why;
  }
  return { plan: null, why };
}

/** The door on another wall, as near to the middle of it as it can stand. */
export function toWall(p: Plan, level: number, id: string, side: Side): Moved {
  const f = find(p, level, id);
  if (!f) return { ok: false, why: BLOCKED };
  const now = standing(f.s, f.d);
  let why = BLOCKED;
  for (const x of stretches(f.s, f.d).filter((q) => q.side === side)) {
    const mid = Math.round((x.from + x.to) / 2);
    for (let off = 0; off <= (x.to - x.from) / 2; off += 20) for (const at of off ? [mid + off, mid - off] : [mid]) {
      const r = placeDoor(p, { ...now, side, at });
      if (r.ok) return r;
      why = r.why;
    }
  }
  return { ok: false, why };
}

/** The doors as we drew them, with the walls left where they are now. */
export const resetDoors = (p: Plan): Moved => (p.edits?.moves.length ? moveWalls(p, p.edits.moves, []) : { ok: true, plan: original(p) });
