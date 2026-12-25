/**
 * Hard rules. This file does not trust the templates: it checks the finished plan object from
 * scratch. A plan that breaks any rule here is never shown.
 */
import { EPS, EXT, HABITABLE, isRooms, OPEN_AIR, isBed, type Building, type Plan, type Rect, type Room, type Storey } from "./model";
import { blankWalls, buildable, clearRect, coverage, covered, gapBetween, grow, inside, overlaps, wallAxis, wallLength, type Blank } from "./geometry";
import { gapsTo, toFence } from "./plot";
import { swingRect } from "./realise";
import { sizeNeeds, type RuleSet } from "@/rules";

export interface Violation { rule: string; detail: string }
const OUT = "@out";

/** Room graph of a building: doors join rooms, stairs join floors. */
function graph(b: Building): { edges: [string, string, string][]; rooms: Map<string, Room> } {
  const edges: [string, string, string][] = [];
  const rooms = new Map<string, Room>();
  for (const s of b.storeys) {
    for (const r of s.rooms) rooms.set(r.id, r);
    // An open lobby at the front is part of the way in: the stair to the upstairs flat starts there.
    if (s.level === 0) for (const r of s.rooms) if (r.type === "porch") edges.push([OUT, r.id, "entrance"]);
    for (const d of s.doors) edges.push([d.between[0] ?? OUT, d.between[1] ?? OUT, d.kind]);
  }
  for (const st of b.stairs) {
    const lo = b.storeys.find((s) => s.level === st.fromLevel)?.rooms.find((r) => r.type === "stair");
    const hi = b.storeys.find((s) => s.level === st.toLevel)?.rooms.find((r) => r.type === "stair");
    if (lo && hi) edges.push([lo.id, hi.id, "stair"]);
  }
  return { edges, rooms };
}

function reach(edges: [string, string, string][], blocked: (id: string) => boolean, start: (kind: string) => boolean): Set<string> {
  const seen = new Set<string>([OUT]);
  const queue = [OUT];
  while (queue.length) {
    const at = queue.shift()!;
    for (const [a, b, kind] of edges) {
      const to = a === at ? b : b === at ? a : null;
      if (!to || seen.has(to) || blocked(to)) continue;
      if (at === OUT && !start(kind)) continue;
      if (to === OUT) continue;
      seen.add(to);
      queue.push(to);
    }
  }
  return seen;
}

function checkStorey(s: Storey, staff: boolean, blank: Blank, out: Violation[]) {
  const fail = (rule: string, detail: string) => out.push({ rule, detail });
  const rooms = s.rooms;
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
    if (overlaps(rooms[i]!.shape, rooms[j]!.shape)) fail("overlap", `${rooms[i]!.name} overlaps ${rooms[j]!.name} on ${s.name}`);
  }
  if (new Set(rooms.map((r) => r.id)).size !== rooms.length) fail("ids", `Duplicate room ids on ${s.name}`);
  for (const r of rooms) {
    const c = clearRect(s, r);
    if (["living", "dining", "kitchen", "study", "lounge", "prayer"].includes(r.type) || isBed(r.type)) {
      const [area, side] = r.type === "kitchen" ? [5.4, 1.8] : staff ? [8, 2] : [10.8, 2.7];
      if (c.w * c.h < area - 0.02 || Math.min(c.w, c.h) < side - EPS) fail("room-size", `${r.name} is only ${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`);
    }
    if (r.type === "hall" && Math.min(c.w, c.h) < 1.05) fail("hall-width", `${r.name} is only ${Math.min(c.w, c.h).toFixed(2)} m wide`);
    if (isBed(r.type) || r.type === "living" || r.type === "kitchen") {
      const ok = s.windows.some((w) => w.roomId === r.id && s.walls.find((x) => x.id === w.wallId)?.exterior);
      if (!ok) fail("window", `${r.name} has no outside window`);
    }
  }
  for (const o of [...s.doors, ...s.windows]) {
    const w = s.walls.find((x) => x.id === o.wallId), only = w?.exterior && wallAxis(w) === "y" && w.rooms.includes(null) ? rooms.find((r) => w.rooms.includes(r.id)) : null;
    if (w && only && blank(Math.abs(w.a.x - only.shape.x) < EPS ? "left" : "right", w.a.x)) fail("shared-wall", `${o.id} opens onto the neighbour's side`);
  }
  const swings: { d: string; rect: Rect }[] = [];
  for (const d of s.doors) {
    const w = s.walls.find((x) => x.id === d.wallId);
    if (!w) { fail("door-wall", `${d.id} has no wall`); continue; }
    const c = wallAxis(w) === "x" ? d.at.x - w.a.x : d.at.y - w.a.y;
    if (c - d.width / 2 < -EPS || c + d.width / 2 > wallLength(w) + EPS) fail("door-wall", `${d.id} runs past its wall`);
    const pair = [d.between[0], d.between[1]];
    if (!pair.every((id) => id === null || w.rooms.includes(id))) fail("door-wall", `${d.id} does not join its rooms`);
    const q = swingRect(d, w.thickness);
    if (!q || !d.swing) continue;
    const into = rooms.find((r) => r.id === d.swing!.into);
    if (!into || !inside(q, clearRect(s, into), 0.03)) fail("door-swing", `${d.id} has no room to swing`);
    for (const o of swings) if (overlaps(o.rect, q, 0.03)) fail("door-swing", `${d.id} hits ${o.d}`);
    swings.push({ d: d.id, rect: q });
  }
  for (const w of s.windows) {
    const wall = s.walls.find((x) => x.id === w.wallId);
    if (!wall?.exterior || !wall.rooms.includes(w.roomId)) fail("window-wall", `${w.id} is not on an outside wall`);
    for (const d of s.doors) if (d.wallId === w.wallId && Math.abs(w.axis === "x" ? d.at.x - w.at.x : d.at.y - w.at.y) < (d.width + w.width) / 2) fail("window-door", `${w.id} overlaps ${d.id}`);
  }
}

/** Rooms in the main house that are smaller than the state allows. Kept apart from the hard rules, which are the same everywhere. */
export function tooSmall(p: Plan, set: RuleSet): { name: string; why: "room" | "kitchen" | "store" | "bath" | "wc" | "hall" }[] {
  const n = sizeNeeds(set), out: ReturnType<typeof tooSmall> = [];
  for (const s of p.buildings.find((b) => b.kind === "main")!.storeys) for (const r of s.rooms) {
    const c = clearRect(s, r), area = c.w * c.h, side = Math.min(c.w, c.h);
    const why = r.type === "kitchen" || r.type === "store" || r.type === "bath" || r.type === "wc" || r.type === "hall" ? r.type : HABITABLE.has(r.type) ? "room" : null;
    if (!why) continue;
    const [a, w] = why === "hall" ? [0, n.hall] : why === "wc" ? [n.wc, 0] : [n[why].area, n[why].side];
    if (area < a - 0.02 || side < w - 0.01) out.push({ name: r.name, why });
  }
  return out;
}

/** The boundary this box stands too close to, furthest over first. */
export function crossing(box: Rect, plot: Extract<Plan["plot"], { kind: "quad" }>): keyof Plan["setbacks"] | null {
  const gap = gapsTo(box, plot), short = (k: keyof typeof gap) => plot.margins[k] - gap[k];
  const worst = (Object.keys(gap) as (keyof typeof gap)[]).sort((a, b) => short(b) - short(a))[0]!;
  return short(worst) > 0.02 ? worst : null;
}

export function validatePlan(p: Plan): Violation[] {
  const out: Violation[] = [];
  const fail = (rule: string, detail: string) => out.push({ rule, detail });
  const zone = buildable(p);
  for (const b of p.buildings) {
    for (const s of b.storeys) {
      checkStorey(s, b.kind === "bq", blankWalls(p.plot, p.setbacks), out);
      for (const r of covered(s)) {
        const box = grow(r.shape, OPEN_AIR.has(r.type) ? 0 : EXT / 2);
        // On land with slanted sides the true boundaries count, not the square-cornered part of it.
        if (p.plot.kind === "quad" ? crossing(box, p.plot) : !inside(box, zone, 0.02)) fail("setback", `${r.name} crosses a setback`);
      }
    }
    const { edges, rooms } = graph(b);
    const all = reach(edges, () => false, () => true);
    for (const r of rooms.values()) if (!OPEN_AIR.has(r.type) && !all.has(r.id)) fail("reach", `${r.name} cannot be reached`);
    const isMain = b.kind === "main";
    const front = (k: string) => !isMain || k === "entrance";
    for (const r of rooms.values()) if (isBed(r.type)) {
      const seen = reach(edges, (id) => id !== r.id && (isBed(rooms.get(id)!.type) || rooms.get(id)!.type === "kitchen" || rooms.get(id)!.type === "bath"), front);
      if (!seen.has(r.id)) fail("bedroom-access", `${r.name} is only reached through another bedroom or the kitchen`);
    }
    if (isMain) {
      const guest = reach(edges, (id) => isBed(rooms.get(id)!.type), front);
      for (const r of rooms.values()) if ((r.type === "living" || r.id.startsWith("vwc")) && !guest.has(r.id)) fail("visitor-path", `Visitors cannot reach the ${r.name} without passing a bedroom`);
      for (const r of rooms.values()) if (r.servesRoom) {
        const from = edges.filter(([a, c]) => a === r.id || c === r.id).map(([a, c]) => (a === r.id ? c : a));
        if (from.some((x) => x !== r.servesRoom)) fail("en-suite", `${r.name} opens to the wrong room`);
      }
      const flats = p.brief.houseType === "flats", g = b.storeys[0]!;
      if (isRooms(p.brief)) {
        // Every room is a home: a front door of its own, and one kitchen and one bathroom that nobody else walks through.
        const beds = b.storeys.flatMap((s) => s.rooms.filter((r) => isBed(r.type)));
        if (beds.length !== p.brief.bedrooms || b.storeys.length !== 1) fail("brief", `${beds.length} rooms instead of ${p.brief.bedrooms}`);
        for (const r of beds) {
          if (g.doors.filter((d) => d.kind === "entrance" && d.between.includes(r.id)).length !== 1) fail("entrance", `${r.name} has no front door of its own`);
          for (const t of ["kitchen", "bath"] as const) if (g.rooms.filter((q) => q.type === t && q.servesRoom === r.id).length !== 1) fail("brief", `${r.name} has no ${t} of its own`);
        }
        continue;
      }
      if (flats && b.storeys.length !== 2) fail("brief", "Two flats need two floors");
      // Every flat is a home of its own, so each floor has to pass by itself.
      for (const s of flats ? b.storeys : [g]) {
        const kit = s.rooms.find((r) => r.type === "kitchen"), din = s.rooms.find((r) => r.type === "dining");
        if (!kit || !din || !s.walls.some((w) => w.rooms.includes(kit.id) && w.rooms.includes(din.id) && wallLength(w) > 0.9)) fail("kitchen-dining", "Kitchen does not touch dining");
        if (s === g && (!kit || !g.doors.some((d) => d.kind === "back" && d.between.includes(kit.id)))) fail("back-door", "Kitchen has no back door");
        if (!s.doors.some((d) => d.kind === "entrance")) fail("entrance", "No front entrance");
        const own = flats ? s.rooms : b.storeys.flatMap((q) => q.rooms);
        const beds = own.filter((r) => isBed(r.type)).length;
        if (beds !== p.brief.bedrooms) fail("brief", `${beds} bedrooms instead of ${p.brief.bedrooms}`);
        const ens = own.filter((r) => r.type === "bath" && r.servesRoom).length;
        if (ens !== Math.min(p.brief.ensuites, p.brief.bedrooms)) fail("brief", `${ens} en-suites instead of ${p.brief.ensuites}`);
      }
    }
    for (const st of b.stairs) {
      const a = b.storeys[st.fromLevel]?.rooms.find((r) => r.type === "stair"), c = b.storeys[st.toLevel]?.rooms.find((r) => r.type === "stair");
      if (!a || !c || Math.abs(a.shape.x - c.shape.x) + Math.abs(a.shape.y - c.shape.y) + Math.abs(a.shape.w - c.shape.w) + Math.abs(a.shape.h - c.shape.h) > EPS) fail("stairs", "Stairs do not line up");
      const run = (st.risers / 2 - 1) * st.going + st.landing;
      const s0 = b.storeys[st.fromLevel]!;
      if (a && clearRect(s0, a).w < run - EPS) fail("stairs", "Stairs do not fit their space");
      if (Math.abs(st.riser * st.risers - (b.storeys[st.toLevel]!.elevation - s0.elevation)) > 0.01) fail("stairs", "Risers do not add up to the floor height");
    }
    for (let i = 1; i < b.storeys.length; i++) {
      const below = covered(b.storeys[i - 1]!);
      for (const r of b.storeys[i]!.rooms) {
        const area = below.reduce((t, q) => t + Math.max(0, Math.min(r.shape.x + r.shape.w, q.shape.x + q.shape.w) - Math.max(r.shape.x, q.shape.x)) * Math.max(0, Math.min(r.shape.y + r.shape.h, q.shape.y + q.shape.h) - Math.max(r.shape.y, q.shape.y)), 0);
        if (area < r.shape.w * r.shape.h - 0.05) fail("support", `${r.name} hangs over open ground`);
      }
    }
  }
  const [a, ...others] = p.buildings as [Building, ...Building[]];
  for (const b of others) {
    for (const x of covered(a.storeys[0]!)) for (const y of covered(b.storeys[0]!)) if (gapBetween(grow(x.shape, EXT / 2), grow(y.shape, EXT / 2)) < 3 - 0.02) { fail(`${b.kind}-gap`, `${b.name} too close to the house`); break; }
  }
  if (coverage(p) > p.maxCoverage + 1e-6) fail("coverage", "Covers too much of the plot");
  const solid = p.site.filter((i) => !["path", "drive", "gate", "pedestrianGate"].includes(i.kind));
  if (p.brief.features.includes("shop") !== p.buildings.some((b) => b.kind === "shop" && b.storeys[0]!.doors.some((d) => d.kind === "shutter"))) fail("brief", "The shop does not match what was asked for");
  for (const i of solid) {
    if (toFence(i.shape, p.plot) < -EPS) fail("site", `${i.name} is outside the plot`);
    for (const b of p.buildings) for (const r of covered(b.storeys[0]!)) if (overlaps(i.shape, grow(r.shape, EXT / 2))) fail("site", `${i.name} overlaps the ${r.name}`);
    for (const j of solid) if (i.id < j.id && overlaps(i.shape, j.shape)) fail("site", `${i.name} overlaps ${j.name}`);
  }
  if (p.plot.kind === "quad") for (const i of p.site) if ((i.kind === "path" || i.kind === "drive") && toFence(i.shape, p.plot) < -EPS) fail("site", `The ${i.name.toLowerCase()} leaves the plot`);
  for (const i of p.site) if (i.kind === "drive") for (const b of p.buildings) for (const r of covered(b.storeys[0]!)) if (overlaps(i.shape, grow(r.shape, EXT / 2))) fail("site", `The drive runs into the ${r.name}`);
  const want = p.site.filter((i) => i.kind === "parking").length;
  if (want < p.brief.parking) fail("brief", `Only ${want} parking spaces`);
  return out;
}
