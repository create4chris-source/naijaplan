/**
 * Moving walls by hand, to the centimetre.
 *
 * A wall between two rooms gives to one what it takes from the other. An outside wall makes the house larger or
 * smaller, and then the site plan is checked again too. What comes out must pass the same hard rules as a plan we drew.
 */
import { carsBesideHouse, effectiveRules, sharedOn, sizeNeeds } from "@/rules";
import { EPS, isBed, isRooms, OPEN_AIR, r2, type Building, type Door, type DoorMove, type Feature, type Move, type Plan, type Rect, type Room, type RoomType, type SiteItem, type Storey } from "./model";
import { blankWalls, buildable, builtUpArea, clearRect, mainBuilding, outerRects, overlaps } from "./geometry";
import { drawTo, SPEC } from "./rooms";
import { checkPlan } from "./checks";
import { placeSite } from "./site";
import { redraw } from "./realise";
import { describe, measure, scoreOf } from "./score";
import { crossing, tooSmall, validatePlan } from "./validate";

export type Side = Move["side"];
export const SIDES = ["left", "right", "front", "back"] as const satisfies readonly Side[];
export type Moved = { ok: true; plan: Plan } | { ok: false; why: string };

const list = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
/** Rooms people cannot pick. The stairs and a court still change when the wall beside them moves. */
const FIXED: ReadonlySet<RoomType> = new Set<RoomType>(["stair", "court"]);
const low = (side: Side) => side === "left" || side === "front";
/** A side as two edges: where it is across the wall, and the stretch it covers along the wall. */
const span = (q: Rect, across: boolean) => (across ? { near: q.x, far: q.x + q.w, lo: q.y, hi: q.y + q.h } : { near: q.y, far: q.y + q.h, lo: q.x, hi: q.x + q.w });

/** Several rooms can be called "En-suite", so say whose it is. */
export const roomLabel = (s: Storey, r: Room) => (r.servesRoom ? `${r.name} (${s.rooms.find((q) => q.id === r.servesRoom)?.name ?? "bedroom"})` : r.name);
/** A room's name in the middle of a sentence: "the dining room", "Bedroom 2", "the en-suite (Master bedroom)". */
const said = (s: Storey, r: Room) => (/\d/.test(r.name) ? roomLabel(s, r) : `the ${r.type === "dining" ? "dining room" : r.name === "Visitors' WC" ? "visitors' WC" : roomLabel(s, r).replace(/^\w/, (c) => c.toLowerCase())}`);
const upper = (t: string) => t.replace(/^\w/, (c) => c.toUpperCase());

/** What people call a door: "Front door", "Kitchen back door", "Hall to Bedroom 2". Two that would sound the same get a number. */
export function doorLabel(s: Storey, door: Door): string {
  const name = (d: Door) => {
    const [a, b] = d.between.map((id) => s.rooms.find((r) => r.id === id));
    if (d.kind === "entrance") { const own = [a, b].find((r) => r && isBed(r.type)); return own ? `${own.name} front door` : "Front door"; }
    if (!a || !b) return `${(a ?? b)?.name ?? "Outside"} ${d.kind === "sliding" ? "garden door" : "back door"}`;
    return `${a.name} to ${b.servesRoom === a.id ? b.name : roomLabel(s, b)}`;
  };
  const mine = name(door), alike = s.doors.filter((d) => name(d) === mine).map((d) => d.id).sort();
  return alike.length > 1 ? `${mine}, ${alike.indexOf(door.id) + 1} of ${alike.length}` : mine;
}

type Level = Pick<Storey, "level" | "rooms">;
interface Run { /** Rooms that end at the wall, and rooms that start at it, floor by floor. */ before: Set<Room>; after: Set<Room>; outside: boolean }

/**
 * Every room that has to move with this side of a room.
 *
 * Inside the house that is all the rooms along the same straight run of wall. The stairs are one shape on two floors, so
 * they bring the other floor along. When part of the run faces the open air, the whole flat face of the house moves,
 * and so does the face of the floor above or below where the two stand on one line.
 */
function run(floors: Level[], level: number, id: string, side: Side): Run | null {
  const home = floors.find((f) => f.level === level), room = home?.rooms.find((r) => r.id === id);
  if (!home || !room) return null;
  const across = side === "left" || side === "right", at = low(side) ? span(room.shape, across).near : span(room.shape, across).far;
  const edge = floors.flatMap((f) => f.rooms.flatMap((r) => {
    const q = span(r.shape, across), after = Math.abs(q.near - at) < EPS;
    return after || Math.abs(q.far - at) < EPS ? [{ f, r, after, lo: q.lo, hi: q.hi }] : [];
  }));
  type Edge = (typeof edge)[number];
  const share = (a: Edge, b: Edge) => Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo);
  const facing = new Map(edge.map((a) => [a, edge.filter((b) => b.f === a.f && b.after !== a.after && share(a, b) > EPS)]));
  /** Nothing on the far side of the wall at this point along it. */
  const open = (a: Edge, q: number) => !facing.get(a)!.some((b) => q > b.lo && q < b.hi);
  const grow = (face: boolean) => {
    const first = edge.find((e) => e.f === home && e.r === room)!, got = new Set([first]), queue = [first];
    while (queue.length) {
      const a = queue.pop()!;
      for (const b of edge) {
        if (got.has(b)) continue;
        const joins = a.f === b.f
          ? facing.get(a)!.includes(b) || (face && a.after === b.after && (Math.abs(a.hi - b.lo) < EPS ? open(a, a.hi - 0.05) && open(b, b.lo + 0.05) : Math.abs(b.hi - a.lo) < EPS && open(a, a.lo + 0.05) && open(b, b.hi - 0.05)))
          : (a.r.type === "stair" && b.r.type === "stair") || (face && a.after === b.after && share(a, b) > EPS && open(a, (Math.max(a.lo, b.lo) + Math.min(a.hi, b.hi)) / 2) && open(b, (Math.max(a.lo, b.lo) + Math.min(a.hi, b.hi)) / 2));
        if (joins) { got.add(b); queue.push(b); }
      }
    }
    return [...got];
  };
  let all = grow(false);
  const outside = all.some((a) => OPEN_AIR.has(a.r.type) || a.hi - a.lo - facing.get(a)!.reduce((t, b) => t + share(a, b), 0) > EPS * 2);
  if (outside) all = grow(true);
  return { before: new Set(all.filter((e) => !e.after).map((e) => e.r)), after: new Set(all.filter((e) => e.after).map((e) => e.r)), outside };
}

export interface WallSide { side: Side; /** Rooms on the far side of the wall. None means open air. */ beyond: Room[]; outside: boolean }
/** The sides of a room that can move, with what is on the far side of each wall. */
export function movable(b: Building, level: number, id: string): WallSide[] {
  const s = b.storeys.find((q) => q.level === level), room = s?.rooms.find((r) => r.id === id);
  if (!s || !room || FIXED.has(room.type)) return [];
  return SIDES.flatMap((side) => {
    const g = run(b.storeys, level, id, side);
    if (!g) return [];
    const across = side === "left" || side === "right", a = span(room.shape, across);
    const beyond = s.rooms.filter((r) => (low(side) ? g.before : g.after).has(r)).filter((r) => { const q = span(r.shape, across); return Math.min(a.hi, q.hi) - Math.max(a.lo, q.lo) > EPS; });
    return [{ side, beyond, outside: g.outside }];
  });
}

/** The pieces of wall on this floor that move together with this side of a room. */
export function runWalls(b: Building, level: number, id: string, side: Side): string[] {
  const s = b.storeys.find((q) => q.level === level), g = run(b.storeys, level, id, side);
  if (!s || !g) return [];
  const across = side === "left" || side === "right", me = span(s.rooms.find((r) => r.id === id)!.shape, across), at = low(side) ? me.near : me.far;
  const by = new Map(s.rooms.map((r) => [r.id, r])), moves = (x: string | null) => { const r = x && by.get(x); return !!r && (g.before.has(r) || g.after.has(r)); };
  return s.walls.filter((w) => (across ? Math.abs(w.a.x - at) < EPS && Math.abs(w.b.x - at) < EPS : Math.abs(w.a.y - at) < EPS && Math.abs(w.b.y - at) < EPS) && w.rooms.some(moves)).map((w) => w.id);
}

function shift(floors: Level[], m: Move): { floors: Level[]; outside: boolean } | null {
  const g = run(floors, m.level, m.room, m.side);
  if (!g || FIXED.has(floors.find((f) => f.level === m.level)!.rooms.find((r) => r.id === m.room)!.type)) return null;
  const d = (m.by / 100) * (low(m.side) ? -1 : 1), across = m.side === "left" || m.side === "right";
  return {
    outside: g.outside,
    floors: floors.map((f) => (f.rooms.some((r) => g.before.has(r) || g.after.has(r)) ? { ...f, rooms: f.rooms.map((r) => {
      const q = r.shape, end = g.before.has(r), start = g.after.has(r);
      if (!end && !start) return r;
      const at = start ? d : 0, by = (end ? d : 0) - (start ? d : 0);
      return { ...r, shape: across ? { ...q, x: r2(q.x + at), w: r2(q.w + by) } : { ...q, y: r2(q.y + at), h: r2(q.h + by) } };
    }) } : f)),
  };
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
  const { edits, ...rest } = p, { storeys, stairs, site, ...text } = edits.from;
  return { ...rest, ...text, site: site ?? p.site, buildings: p.buildings.map((b) => (b.kind === "main" ? { ...b, storeys, stairs: stairs ?? b.stairs } : b)) };
}

const least = (t: RoomType) => (t === "hall" ? `${SPEC.hall.minSide} m wide` : `${SPEC[t].minSide} m wide and ${SPEC[t].minArea} m²`);

const LOST: Partial<Record<Feature | "parking" | "path", string>> = { parking: "the cars", path: "the path to the front door", generator: "the generator", septic: "the septic tank and soakaway", borehole: "the borehole", overheadTank: "the water tank", gatehouse: "the gatehouse", outdoorKitchen: "the outdoor kitchen" };
const SIDE_WORDS = { front: "at the front", rear: "at the back", left: "on the left", right: "on the right" };

/** Which setback the house would cross, in words. */
function crossed(p: Plan): string {
  const land = p.plot;
  if (land.kind === "quad") {
    const k = mainBuilding(p).storeys.flatMap((s) => outerRects(s)).map((r) => crossing(r, land)).find((x) => x) ?? "front";
    return `The rules here ask you to leave ${land.margins[k]} m ${SIDE_WORDS[k]}, all along the boundary.`;
  }
  const z = buildable(p), all = outerRects(mainBuilding(p).storeys[0]!), over = {
    left: z.x - Math.min(...all.map((r) => r.x)), right: Math.max(...all.map((r) => r.x + r.w)) - z.x - z.w, front: z.y - Math.min(...all.map((r) => r.y)), rear: Math.max(...all.map((r) => r.y + r.h)) - z.y - z.h,
  };
  const k = (Object.keys(over) as (keyof typeof over)[]).sort((a, b) => over[b] - over[a])[0]!;
  return `The rules here ask you to leave ${p.setbacks[k]} m ${SIDE_WORDS[k]}.`;
}

/** The outside changed: keep the site as it is where that still works, and set it out again where it does not. */
function settleSite(plan: Plan, base: Plan): { plan: Plan } | { why: string } {
  const porch = (p: Plan) => JSON.stringify(mainBuilding(p).storeys[0]!.rooms.filter((r) => r.type === "porch").map((r) => r.shape));
  const doors = plan.buildings.flatMap((b) => b.storeys[0]!.doors.filter((d) => d.between.includes(null)).map((d): Rect => (d.axis === "x" ? { x: d.at.x - 0.6, y: d.at.y - 1.2, w: 1.2, h: 2.4 } : { x: d.at.x - 1.2, y: d.at.y - 0.6, w: 2.4, h: 1.2 })));
  const solid = (i: SiteItem) => !["path", "drive", "gate", "pedestrianGate"].includes(i.kind);
  const bad = (p: Plan) => checkPlan(p).filter((c) => (c.id === "utilityGap" || c.id === "generator" || c.id === "drainGap") && c.status !== "pass" && c.rule?.status !== "unverified").length;
  const fine = porch(plan) === porch(base) && !validatePlan(plan).some((v) => v.rule === "site") && !plan.site.some((i) => solid(i) && doors.some((d) => overlaps(d, i.shape))) && bad(plan) <= bad(base);
  if (fine) return { plan };
  const site = placeSite(plan, true, carsBesideHouse(effectiveRules(plan.brief).set), effectiveRules(plan.brief).set.rules.drainGap?.value);
  return "fail" in site ? { why: `There would be no good place left for ${LOST[site.fail] ?? "everything outside"}.` } : { plan: { ...plan, site: site.items, notes: site.notes } };
}

const REASON: Record<string, (p: Plan, detail: string) => string> = {
  setback: crossed, window: (_, d) => `${d}.`,
  coverage: (p) => `The house would cover more than ${Math.round(p.maxCoverage * 100)}% of the plot, the most allowed.`,
  support: () => "Part of the floor above would hang over open ground.",
  stairs: () => "The stairs would not fit any more.",
  "shop-gap": () => "The house would be less than 3 m from the shop.",
  "bq-gap": () => "The house would be less than 3 m from the boys' quarters.",
};

/**
 * The plan with these walls moved, always worked out from the first drawing, so a link that lists the moves gives the
 * same plan on any phone. When it cannot be done, `why` is one plain sentence.
 */
export function moveWalls(p: Plan, wanted: Move[], doors: DoorMove[] = p.edits?.doors ?? []): Moved {
  const base = original(p), moves = tidy(wanted);
  if (!moves.length && !doors.length) return { ok: true, plan: base };
  const first = mainBuilding(base).storeys, known = recent.get(first) ?? new Map<string, Moved>(), key = JSON.stringify([moves, doors]);
  const had = known.get(key);
  if (had) return had;
  const made = work(base, moves, doors);
  if (known.size > 60) known.clear();
  recent.set(first, known.set(key, made));
  return made;
}

/** The one thing that can block a size and not the sizes past it. */
export const DOORS = "The doors would open into each other at that size.";
/** Results for the drawings in use. The screen asks for the same few again and again: the next tap out, and the one back. */
const recent = new WeakMap<Storey[], Map<string, Moved>>();

function work(base: Plan, moves: Move[], doors: DoorMove[]): Moved {
  const set = effectiveRules(base.brief).set;
  drawTo(sizeNeeds(set), {}, isRooms(base.brief));
  const main = mainBuilding(base);
  let floors: Level[] = main.storeys, outside = false;
  for (const m of moves) {
    const next = shift(floors, m);
    if (!next) return { ok: false, why: "That wall cannot move." };
    if (next.floors.some((f) => f.rooms.some((r) => r.shape.w < 0.5 || r.shape.h < 0.5))) return { ok: false, why: "That is further than the rooms beside it allow." };
    floors = next.floors; outside ||= next.outside;
  }
  // A wall against the neighbour stays where it is: moved out it is on their land, moved in it leaves a strip nobody can reach.
  const all = main.storeys.flatMap((f) => f.rooms.map((r) => r.shape)), edge = { left: Math.min(...all.map((q) => q.x)), right: Math.max(...all.map((q) => q.x + q.w)) };
  for (const f of floors) for (const r of f.rooms) {
    const was = main.storeys.find((q) => q.level === f.level)!.rooms.find((q) => q.id === r.id)!.shape, off = (a: number, b: number) => Math.abs(a - b) > EPS;
    if ((sharedOn(base.brief, "left") && !off(was.x, edge.left) && off(r.shape.x, edge.left)) || (sharedOn(base.brief, "right") && !off(was.x + was.w, edge.right) && off(r.shape.x + r.shape.w, edge.right))) return { ok: false, why: "That wall stands against your neighbour's, so it cannot move." };
  }
  const named = doors.map((m) => { const s = main.storeys.find((q) => q.level === m.level), d = s?.doors.find((q) => q.id === m.door); return s && d && d.kind !== "sliding" ? doorLabel(s, d) : null; });
  if (named.includes(null)) return { ok: false, why: "That door cannot move." };
  const storeys: Storey[] = [];
  for (const s of main.storeys) {
    const placed = doors.filter((d) => d.level === s.level);
    const rooms = floors.find((f) => f.level === s.level)!.rooms;
    if (rooms === s.rooms && !placed.length) { storeys.push(s); continue; }
    const drawn = redraw(s, rooms, base.frontBearing, placed, blankWalls(base.plot, base.setbacks));
    if (!drawn.ok) {
      const ends = drawn.door?.map((id) => { const r = rooms.find((q) => q.id === id); return r ? said(s, r) : "outside"; });
      return { ok: false, why: ends ? `The door between ${ends[0]} and ${ends[1]} would not fit.` : DOORS };
    }
    for (const r of rooms) {
      const now = clearRect(drawn.storey, r), was = clearRect(s, s.rooms.find((q) => q.id === r.id)!), side = Math.min(now.w, now.h), need = SPEC[r.type];
      if (now.w > was.w - EPS && now.h > was.h - EPS) continue;
      if (side < need.minSide - EPS || now.w * now.h < need.minArea - 0.02) return { ok: false, why: `${upper(said(s, r))} would be ${now.w.toFixed(2)} x ${now.h.toFixed(2)} m. We keep it at least ${least(r.type)}.` };
    }
    storeys.push(drawn.storey);
  }
  // The stairs are as wide as the space they stand in.
  const well = storeys[0]!.rooms.find((r) => r.type === "stair");
  const stairs = well ? main.stairs.map((st) => (JSON.stringify(st.rect) === JSON.stringify(well.shape) ? st : { ...st, rect: well.shape, flightWidth: r2(st.flightWidth + (well.shape.h - st.rect.h) / 2) })) : main.stairs;
  let plan: Plan = { ...base, buildings: base.buildings.map((b) => (b.kind === "main" ? { ...b, storeys, stairs } : b)) };
  // The land comes first: "you must leave 3 m" explains more than what it does to the site plan.
  const early = outside && validatePlan(plan).find((v) => v.rule !== "site" && REASON[v.rule]);
  if (early) return { ok: false, why: REASON[early.rule]!(plan, early.detail) };
  const ways = (q: Storey[]) => JSON.stringify(q[0]!.doors.filter((d) => d.between.includes(null)).map((d) => [d.id, d.at]).sort());
  if (outside || (doors.length && ways(storeys) !== ways(main.storeys))) { const r = settleSite(plan, base); if ("why" in r) return { ok: false, why: r.why }; plan = r.plan; }
  const touched = [...new Set(moves.map((m) => { const s = main.storeys.find((q) => q.level === m.level)!; return said(s, s.rooms.find((q) => q.id === m.room)!); }))];
  plan = {
    ...plan, notes: [...plan.notes, ...(moves.length ? [`You moved ${outside ? "" : "inside "}walls after we drew this plan, to change ${list(touched)}.${outside ? ` The built-up area was ${Math.round(builtUpArea(base))} m² and is now ${Math.round(builtUpArea(plan))} m².` : ""}`] : []), ...(doors.length ? [`You placed ${doors.length > 1 ? "these doors" : "this door"} after we drew this plan: ${named.join(", ")}.`] : [])],
    edits: { moves, ...(doors.length ? { doors } : {}), from: { storeys: main.storeys, stairs: main.stairs, site: base.site, score: base.score, bestFeature: base.bestFeature, compromise: base.compromise, notes: base.notes } },
  };
  const bad = validatePlan(plan)[0];
  if (bad) return { ok: false, why: REASON[bad.rule]?.(plan, bad.detail) ?? "That breaks one of our layout rules, such as room for a door to open." };
  const small = tooSmall(plan, set)[0];
  if (small) return { ok: false, why: `${small.name} would be smaller than ${set.state} allows.` };
  const m = measure(plan);
  plan.score = scoreOf(m, plan);
  describe([{ plan, m }]);
  return { ok: true, plan };
}

export interface Reach { by: number; plan: Plan | null; why: string | null; /** False when a size further on could still work. */ end: boolean }
/** As far as a wall will go towards `by`, in 5 cm steps, and what stopped it. Where the doors jam at every size on the way, it goes on to the next size that works. */
export function furthest(p: Plan, moves: Move[], m: Move): Reach {
  const go = (by: number) => moveWalls(p, [...moves, { ...m, by }]);
  let r = go(m.by);
  if (r.ok) return { by: m.by, plan: r.plan, why: null, end: false };
  const sign = Math.sign(m.by), size = Math.abs(m.by);
  let best: { by: number; plan: Plan } | null = null, stop = r.why;
  // Halve the gap between the last size that works and the first that does not. Moving an outside wall can set the site out again, which is slow on a phone.
  for (let lo = 0, hi = Math.ceil(size / 5); hi - lo > 1; ) {
    const mid = (lo + hi) >> 1;
    r = go(mid * 5 * sign);
    if (r.ok) { best = { by: mid * 5 * sign, plan: r.plan }; lo = mid; } else { stop = r.why; hi = mid; }
  }
  if (best) return { ...best, why: stop, end: stop !== DOORS };
  for (let past = 5; stop === DOORS && past <= 40; past += 5) {
    const by = (size + past) * sign, on = go(by);
    if (on.ok) return { by, plan: on.plan, why: "We skipped the sizes in between, where the doors would open into each other.", end: false };
  }
  return { by: 0, plan: null, why: stop, end: true };
}
