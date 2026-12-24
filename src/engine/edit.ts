/**
 * Moving inside walls by hand, to the centimetre.
 *
 * Only walls with a room on both sides move. The outside of the house stays where it is, so setbacks, coverage
 * and everything on the site plan stay true. What comes out must pass the same hard rules as a plan we drew.
 */
import { effectiveRules, sizeNeeds } from "@/rules";
import { EPS, OPEN_AIR, r2, type Move, type Plan, type Rect, type Room, type RoomType, type Storey } from "./model";
import { clearRect, mainBuilding } from "./geometry";
import { drawTo, SPEC } from "./rooms";
import { redraw } from "./realise";
import { describe, measure, scoreOf } from "./score";
import { tooSmall, validatePlan } from "./validate";

export type Side = Move["side"];
export const SIDES = ["left", "right", "front", "back"] as const satisfies readonly Side[];
export type Moved = { ok: true; plan: Plan } | { ok: false; why: string };

const list = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const FIXED: ReadonlySet<RoomType> = new Set<RoomType>([...OPEN_AIR, "stair"]);
const low = (side: Side) => side === "left" || side === "front";
/** A side as two edges: where it is across the wall, and the stretch it covers along the wall. */
const span = (q: Rect, across: boolean) => (across ? { near: q.x, far: q.x + q.w, lo: q.y, hi: q.y + q.h } : { near: q.y, far: q.y + q.h, lo: q.x, hi: q.x + q.w });

/** Several rooms can be called "En-suite", so say whose it is. */
export const roomLabel = (s: Storey, r: Room) => (r.servesRoom ? `${r.name} (${s.rooms.find((q) => q.id === r.servesRoom)?.name ?? "bedroom"})` : r.name);
/** A room's name in the middle of a sentence: "the dining room", "Bedroom 2", "the en-suite (Master bedroom)". */
const said = (s: Storey, r: Room) => (/\d/.test(r.name) ? roomLabel(s, r) : `the ${r.type === "dining" ? "dining room" : r.name === "Visitors' WC" ? "visitors' WC" : roomLabel(s, r).replace(/^\w/, (c) => c.toLowerCase())}`);
const upper = (t: string) => t.replace(/^\w/, (c) => c.toUpperCase());

/** Every room that has to move with this side of a room: all those that share the same straight run of wall. Null when the run touches the outside, the stairs, a porch or a court. */
function run(rooms: Room[], room: Room, side: Side): { before: Room[]; after: Room[] } | null {
  const across = side === "left" || side === "right", me = span(room.shape, across), at = low(side) ? me.near : me.far;
  const before = rooms.filter((r) => Math.abs(span(r.shape, across).far - at) < EPS), after = rooms.filter((r) => Math.abs(span(r.shape, across).near - at) < EPS);
  const got = new Set<Room>([room]), queue = [room];
  while (queue.length) {
    const a = queue.pop()!, sa = span(a.shape, across);
    for (const b of before.includes(a) ? after : before) { const sb = span(b.shape, across); if (!got.has(b) && Math.min(sa.hi, sb.hi) - Math.max(sa.lo, sb.lo) > EPS) { got.add(b); queue.push(b); } }
  }
  const all = [...got];
  if (all.some((r) => FIXED.has(r.type))) return null;
  const lo = Math.min(...all.map((r) => span(r.shape, across).lo)), hi = Math.max(...all.map((r) => span(r.shape, across).hi));
  const sides = { before: before.filter((r) => got.has(r)), after: after.filter((r) => got.has(r)) };
  // Rooms never overlap, so a side covers the whole run exactly when its lengths add up to it.
  for (const g of [sides.before, sides.after]) if (Math.abs(g.reduce((t, r) => { const q = span(r.shape, across); return t + q.hi - q.lo; }, 0) - (hi - lo)) > EPS * 2) return null;
  return sides;
}

/** The sides of a room that can move, with the rooms on the far side of each wall. */
export function movable(s: Storey, id: string): { side: Side; beyond: Room[] }[] {
  const room = s.rooms.find((r) => r.id === id);
  if (!room || FIXED.has(room.type)) return [];
  const me = room.shape;
  return SIDES.flatMap((side) => {
    const g = run(s.rooms, room, side);
    if (!g) return [];
    const across = side === "left" || side === "right", a = span(me, across);
    const beyond = (low(side) ? g.before : g.after).filter((r) => { const b = span(r.shape, across); return Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) > EPS; });
    return [{ side, beyond }];
  });
}

/** The pieces of wall that move together with this side of a room. */
export function runWalls(s: Storey, id: string, side: Side): string[] {
  const room = s.rooms.find((r) => r.id === id), g = room && run(s.rooms, room, side);
  if (!g) return [];
  const is = (rs: Room[], x: string | null) => rs.some((r) => r.id === x);
  return s.walls.filter((w) => (is(g.before, w.rooms[0]) && is(g.after, w.rooms[1])) || (is(g.after, w.rooms[0]) && is(g.before, w.rooms[1]))).map((w) => w.id);
}

function shift(rooms: Room[], m: Move): Room[] | null {
  const room = rooms.find((r) => r.id === m.room), g = room && run(rooms, room, m.side);
  if (!g) return null;
  const d = (m.by / 100) * (low(m.side) ? -1 : 1), across = m.side === "left" || m.side === "right";
  return rooms.map((r) => {
    const q = r.shape, end = g.before.includes(r), start = g.after.includes(r);
    if (!end && !start) return r;
    const at = start ? d : 0, by = (end ? d : 0) - (start ? d : 0);
    return { ...r, shape: across ? { ...q, x: r2(q.x + at), w: r2(q.w + by) } : { ...q, y: r2(q.y + at), h: r2(q.h + by) } };
  });
}

/** Moves of the same wall in a row become one, and a wall put back where it was is no move at all. */
export function tidy(moves: Move[]): Move[] {
  const out: Move[] = [];
  for (const m of moves) {
    const last = out[out.length - 1];
    if (last && last.level === m.level && last.room === m.room && last.side === m.side) { out.pop(); if (last.by + m.by) out.push({ ...m, by: last.by + m.by }); } else if (m.by) out.push(m);
  }
  return out;
}

/** The plan as we first drew it. */
export function original(p: Plan): Plan {
  if (!p.edits) return p;
  const { edits, ...rest } = p, { storeys, ...text } = edits.from;
  return { ...rest, ...text, buildings: p.buildings.map((b) => (b.kind === "main" ? { ...b, storeys } : b)) };
}

const least = (t: RoomType) => (t === "hall" ? `${SPEC.hall.minSide} m wide` : `${SPEC[t].minSide} m wide and ${SPEC[t].minArea} m²`);

/**
 * The plan with these walls moved, always worked out from the first drawing, so a link that lists the moves gives the
 * same plan on any phone. When it cannot be done, `why` is one plain sentence.
 */
export function moveWalls(p: Plan, wanted: Move[]): Moved {
  const base = original(p), moves = tidy(wanted);
  if (!moves.length) return { ok: true, plan: base };
  const set = effectiveRules(base.brief).set;
  drawTo(sizeNeeds(set));
  const main = mainBuilding(base), storeys: Storey[] = [];
  for (const s of main.storeys) {
    let rooms = s.rooms;
    for (const m of moves) if (m.level === s.level) {
      const next = shift(rooms, m);
      if (!next) return { ok: false, why: "That wall cannot move." };
      if (next.some((r) => r.shape.w < 0.5 || r.shape.h < 0.5)) return { ok: false, why: "That is further than the rooms beside it allow." };
      rooms = next;
    }
    if (rooms === s.rooms) { storeys.push(s); continue; }
    const drawn = redraw(s, rooms, base.frontBearing);
    // Check sizes first, because "too narrow" explains more than "the door does not fit".
    const sized = drawn.ok ? drawn.storey : { ...s, rooms, walls: s.walls };
    if (drawn.ok) for (const r of rooms) {
      const now = clearRect(sized, r), was = clearRect(s, s.rooms.find((q) => q.id === r.id)!), side = Math.min(now.w, now.h), need = SPEC[r.type];
      if (now.w > was.w - EPS && now.h > was.h - EPS) continue;
      if (side < need.minSide - EPS || now.w * now.h < need.minArea - 0.02) return { ok: false, why: `${upper(said(s, r))} would be ${now.w.toFixed(2)} x ${now.h.toFixed(2)} m. We keep it at least ${least(r.type)}.` };
    }
    if (!drawn.ok) {
      const ends = drawn.door?.map((id) => { const r = rooms.find((q) => q.id === id); return r ? said(s, r) : "outside"; });
      return { ok: false, why: ends ? `The door between ${ends[0]} and ${ends[1]} would not fit.` : "The doors would open into each other." };
    }
    storeys.push(drawn.storey);
  }
  const touched = [...new Set(moves.map((m) => { const s = main.storeys.find((q) => q.level === m.level), r = s?.rooms.find((q) => q.id === m.room); return s && r ? said(s, r) : ""; }))].filter(Boolean);
  const plan: Plan = {
    ...base, buildings: base.buildings.map((b) => (b.kind === "main" ? { ...b, storeys } : b)),
    notes: [...base.notes, `You moved inside walls after we drew this plan, to change ${list(touched)}.`],
    edits: { moves, from: { storeys: main.storeys, score: base.score, bestFeature: base.bestFeature, compromise: base.compromise, notes: base.notes } },
  };
  const bad = validatePlan(plan)[0];
  if (bad) return { ok: false, why: bad.rule === "window" ? `${bad.detail}.` : "That breaks one of our layout rules, such as room for a door to open." };
  const small = tooSmall(plan, set)[0];
  if (small) return { ok: false, why: `${small.name} would be smaller than ${set.state} allows.` };
  const m = measure(plan);
  plan.score = scoreOf(m, plan);
  describe([{ plan, m }]);
  return { ok: true, plan };
}

/** As far as a wall will go towards `by`, in 5 cm steps, and what stopped it. */
export function furthest(p: Plan, moves: Move[], m: Move): { by: number; plan: Plan | null; why: string | null } {
  const go = (by: number) => moveWalls(p, [...moves, { ...m, by }]);
  let r = go(m.by);
  if (r.ok) return { by: m.by, plan: r.plan, why: null };
  const why = r.why, sign = Math.sign(m.by);
  let best: { by: number; plan: Plan } | null = null, stop = why;
  // Step out from where the wall is. Past the first failure nothing further can work in practice.
  for (let by = 5; by < Math.abs(m.by); by += 5) { r = go(by * sign); if (!r.ok) { stop = r.why; break; } best = { by: by * sign, plan: r.plan }; }
  return { by: best?.by ?? 0, plan: best?.plan ?? null, why: stop };
}
