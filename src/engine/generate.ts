/**
 * Brief in, up to three plans out. Deterministic: the same brief always gives the same plans.
 *
 * 1. Work out the buildable area from the plot and the rules.
 * 2. Each template lists many candidate layouts that fit that area.
 * 3. The most promising candidates get walls, doors, windows and site items, in both hands.
 * 4. Anything that breaks a hard rule is dropped. The best plan from each idea goes forward.
 */
import { BEDS, EXT, isBed, isRooms, PLAN_VERSION, r2, SHOP, shopDepth, type Brief, type Building, type Plan, type Rect } from "./model";
import { blankWalls, type Blank } from "./geometry";
import { asSetbacks, groundOf, landArea, type Ground } from "./plot";
import { carsBesideHouse, effectiveRules, sharedOn, sizeNeeds } from "@/rules";
import { askedRooms, askedText, SIZED_NAMES, SIZED_ROOMS, wanted } from "./sizes";
import { drawTo, STAIR, sizeCost, LEAST } from "./rooms";
import { programFrom, type Program } from "./program";
import { cell, OUT, type Cell, type Link, type Raw } from "./strips";
import * as B from "./templates/bungalow";
import * as X from "./templates/duplex";
import { gardenLounge, stacked } from "./templates/flats";
import { breezy, facing, rowAcross, rowDown } from "./templates/rooms";
import { realiseStorey, type Place } from "./realise";
import { placeSite } from "./site";
import { tooSmall, validatePlan } from "./validate";
import { describe, measure, scoreOf, type Metrics } from "./score";

export interface ConceptInfo { name: string; idea: string }
export const CONCEPTS: Record<string, ConceptInfo> = {
  "day-night": { name: "Day side, night side", idea: "Living rooms run down one side and bedrooms down the other, with one short hall between them." },
  "front-back": { name: "Lounge in front, bedrooms behind", idea: "Visitors stay at the front. A door closes off the bedroom hall at the back." },
  court: { name: "Garden court", idea: "The rooms wrap around an open court, so air and daylight reach the middle of the house." },
  long: { name: "Long and narrow", idea: "One room deep with a hall along the side, leaving a wide strip of garden or driveway." },
  "two-blocks": { name: "Two blocks and a link", idea: "A living block and a bedroom block joined by a short passage between two small courts." },
  wide: { name: "Wide front", idea: "Living rooms face the road, bedrooms face the back garden, and the hall runs side to side." },
  spine: { name: "Compact, central stair", idea: "A simple box with the stair in the middle and bedrooms on both sides of the upstairs hall." },
  cross: { name: "Cross-breeze hall", idea: "The hall and stair run side to side through the middle, so air can cross the whole house." },
};

/** Names for the shapes that are only tried when none of the others fit. */
Object.assign(CONCEPTS, {
  short: { name: "Short and wide", idea: "The living room runs from the front back to the stairs, with dining and kitchen across the back. It suits land that is not deep." },
  suite: { name: "Master suite at the back", idea: "The master bedroom takes the full width of the back, at the end of the hall, away from the road and the visitors. It suits narrow land." },
  road: { name: "Along the road", idea: "The house is one room deep and runs along the road, with the hall behind the bedrooms. The living room gets air from the front and the back." },
  slim: { name: "Slim, light front and back", idea: "Every main room looks to the front or the back, and the stairs and a bathroom fill the middle, so both side walls can be blank. It suits a narrow plot between neighbours." },
  garden: { name: "Lounge by the garden", idea: "The living room sits at the back, away from the road and the cars. The kitchen is at the front, close to where the shopping comes in." },
  row: { name: "One row down the side", idea: "The rooms stand in a line from the front to the back, along one covered walkway. It leaves open ground down the other side." },
  street: { name: "One row along the road", idea: "The rooms stand side by side and all look to the road, so the walk from the gate is short." },
  breeze: { name: "Windows front and back", idea: "The kitchen and bathroom sit beside each room, not behind it. So every room has a window on two sides." },
  yard: { name: "Two rows and a yard", idea: "Two rows of rooms face each other over an open yard." },
  compact: { name: "Compact, dining behind", idea: "Dining and kitchen sit straight behind the living room, and a short hall serves the bedrooms. It suits land that is not deep." },
});

export interface Suggestion { label: string; why: string; brief: Brief }
export type Result =
  | { ok: true; plans: Plan[]; note: string | null }
  | { ok: false; title: string; reasons: string[]; suggestions: Suggestion[] };

type Template = { key: string; run: (p: Program, lim: B.Limits, emit: B.Emit) => void };
const TEMPLATES: Record<Brief["houseType"], Template[]> = {
  bungalow: [
    { key: "day-night", run: B.dayNight }, { key: "front-back", run: B.frontBack }, { key: "court", run: (p, l, e) => { B.court(p, l, e); B.courtyardWings(p, l, e); } }, { key: "long", run: B.longNarrow },
    { key: "two-blocks", run: (p, l, e) => { for (const g of [2.4, 3]) B.frontBack(p, l, e, g); } }, { key: "wide", run: B.wideFront },
  ],
  duplex: [{ key: "spine", run: X.spine }, { key: "court", run: X.courtDuplex }, { key: "long", run: X.longDuplex }, { key: "cross", run: X.crossHall }],
  flats: [
    { key: "day-night", run: stacked(B.dayNight) }, { key: "garden", run: stacked(gardenLounge) }, { key: "wide", run: stacked(B.wideFront) },
  ],
  selfcontain: [{ key: "row", run: rowDown }, { key: "breeze", run: breezy }, { key: "yard", run: facing }, { key: "street", run: rowAcross }],
};

/**
 * Shapes for shallow, narrow and tight land. Each set runs only when nothing in the sets before it fits, so a brief that
 * already gets plans keeps exactly those plans. A new shape goes at the end.
 */
const TIERS: (typeof TEMPLATES)[] = [TEMPLATES, {
  bungalow: [{ key: "compact", run: B.compact }, { key: "suite", run: B.backSuite }, { key: "wide", run: (p, l, e) => B.wideFront(p, l, e, true) }],
  duplex: [{ key: "short", run: X.shortWide }],
  flats: [{ key: "compact", run: stacked(B.compact) }],
  selfcontain: [],
}, {
  bungalow: [{ key: "compact", run: (p, l, e) => B.compact(p, l, e, true) }, { key: "road", run: B.alongRoad }],
  duplex: [],
  flats: [{ key: "compact", run: stacked((p, l, e) => B.compact(p, l, e, true)) }],
  selfcontain: [],
}, {
  bungalow: [],
  duplex: [{ key: "slim", run: X.slim }],
  flats: [],
  selfcontain: [],
}];

const BQ = { W: 5.8, D: 3.45, gap: 3 };
const floor5 = (n: number) => Math.floor(n * 20 + 1e-6) / 20;

const conceptInfo = (key: string): ConceptInfo => {
  const [base, floor] = key.split("-down").length > 1 ? [key.slice(0, -5), "down"] : key.endsWith("-up") ? [key.slice(0, -3), "up"] : [key, null];
  const c = CONCEPTS[base!]!;
  if (floor === "down") return { name: `${c.name}, bedroom downstairs`, idea: "The same house shape, but with a full bedroom and bathroom on the ground floor for guests or older parents." };
  if (floor === "up") return { name: `${c.name}, all bedrooms up`, idea: "The same house shape, but the ground floor is all for living and visitors. Every bedroom is upstairs." };
  return c;
};

type BqAt = "rear" | "side" | null;
interface Frame { bqAt: BqAt; plot: Plan["plot"]; setbacks: Plan["setbacks"]; zone: Rect; lim: B.Limits; maxFootprint: number; front: number; blank: Blank; rules: ReturnType<typeof effectiveRules>; /** How many places on the land are worth trying. */ places: number }

/** Four sides that cannot meet make no land. The form says so before anyone gets here. */
const NOWHERE: Ground = { plot: { kind: "rect", width: 0, depth: 0 }, zones: [{ x: 0, y: 0, w: 0, h: 0 }] };
/** The boys' quarters goes behind the house, or beside it where the plot is wide enough. */
function frameFor(brief: Brief, at: "rear" | "side" = "rear", pick = 0): Frame {
  const rules = effectiveRules(brief);
  drawTo(sizeNeeds(rules.set), wanted(brief), isRooms(brief));
  const { plot, zones } = groundOf(brief, rules.setbacks) ?? NOWHERE, zone = zones[pick]!, s = plot.kind === "quad" ? asSetbacks(zone, plot) : rules.setbacks;
  const bqAt: BqAt = brief.features.includes("bq") ? at : null, bq = bqAt !== null;
  const back = (bqAt === "rear" ? BQ.D + EXT + BQ.gap : 0) + shopDepth(brief), side = bqAt === "side" ? BQ.W + EXT + BQ.gap : 0;
  const deg = { top: 0, right: 90, bottom: 180, left: 270 }[brief.roadSide];
  const roofs = (brief.features.includes("gatehouse") ? 3.6 : 0) + (brief.features.includes("outdoorKitchen") ? 7.2 : 0) + (brief.features.includes("generator") ? 2.4 : 0) + (bq ? (BQ.W + EXT) * (BQ.D + EXT) : 0) + (shopDepth(brief) ? (SHOP.W + EXT) * (SHOP.D + EXT) : 0);
  return { bqAt, plot, setbacks: s, zone, lim: { W: floor5(zone.w - EXT - side), D: floor5(zone.h - EXT - back) }, maxFootprint: landArea(plot) * rules.maxCoverage - roofs, front: (deg - brief.north + 360) % 360, blank: blankWalls(plot, s), rules, places: zones.length };
}

/** Two layouts are alike when every room is on the same floor, the same side and about as far back. Numbers, not text: this runs for every layout. */
const signature = (raw: Raw) => {
  const marks: number[] = [], half = raw.W * 0.45;
  for (const c of raw.cells) if (c.type !== "wardrobe") marks.push(((idNumber(c.id) * 2 + (c.u0 > half ? 1 : 0)) * 64 + Math.round(c.v0 / 3)) * 4 + c.level);
  return marks.sort((a, b) => a - b).join();
};
const idNumbers = new Map<string, number>();
const idNumber = (id: string) => { let n = idNumbers.get(id); if (n === undefined) idNumbers.set(id, (n = idNumbers.size)); return n; };

function collect(t: Template, prog: Program, lim: B.Limits, maxFootprint: number, keep: number, least = 0): Raw[] {
  const best = new Map<string, { s: number; raw: Raw }>();
  let worstKept = Infinity;
  t.run(prog, lim, (raw) => {
    if (raw.W < least) return;
    const s = sizeCost(raw.cells);
    if (best.size >= keep * 3 && s > worstKept) return;
    const ground = raw.cells.reduce((a, c) => a + (c.level === 0 && c.type !== "court" ? (c.u1 - c.u0) * (c.v1 - c.v0) : 0), 0);
    if (ground + (raw.W + raw.D) * EXT > maxFootprint) return;
    const k = signature(raw), had = best.get(k);
    if (had && had.s <= s) return;
    best.set(k, { s, raw });
    if (best.size > keep * 6) {
      const top = [...best].sort((a, b) => a[1].s - b[1].s).slice(0, keep * 3);
      best.clear();
      for (const [kk, v] of top) best.set(kk, v);
      worstKept = top[top.length - 1]![1].s;
    }
  });
  return [...best.values()].sort((a, b) => a.s - b.s).slice(0, keep).map((x) => x.raw);
}

function bqBuilding(brief: Brief, f: Frame, side: "left" | "right"): Building | null {
  const x = side === "left" ? f.zone.x + EXT / 2 : f.zone.x + f.zone.w - EXT / 2 - BQ.W;
  const place: Place = { ox: r2(x), oy: r2(f.zone.y + f.zone.h - EXT / 2 - BQ.D), W: BQ.W, mirror: side === "right" };
  const cells: Cell[] = [
    cell("bq-bath", "bath", "BQ bathroom", 0, 0, 2.2, 1.75, BQ.D), cell("bq-kitchenette", "laundry", "Kitchenette", 0, 0, 2.2, 0, 1.75), cell("bq-room", "bedroom", "BQ room", 0, 2.2, BQ.W, 0, BQ.D),
  ];
  const links: Link[] = [{ a: OUT, b: "bq-room", kind: "back" }, { a: "bq-room", b: "bq-bath", kind: "door" }, { a: "bq-room", b: "bq-kitchenette", kind: "door" }];
  const s = realiseStorey(cells, links, place, 0, f.front, "Boys' quarters", f.blank);
  return s && { id: "bq", kind: "bq", name: "Boys' quarters", storeys: [s], stairs: [] };
}

/** A shop on the front setback line, open to the road. The house behind it is a home like any other. */
function shopBuilding(f: Frame, side: "left" | "right"): Building | null {
  const x = side === "left" ? f.zone.x + EXT / 2 : f.zone.x + f.zone.w - EXT / 2 - SHOP.W;
  const links: Link[] = [{ a: OUT, b: "shop", kind: "shutter" }, { a: OUT, b: "shop", kind: "back" }];
  const s = realiseStorey([cell("shop", "shop", "Shop", 0, 0, SHOP.W, 0, SHOP.D)], links, { ox: r2(x), oy: r2(f.zone.y + EXT / 2), W: SHOP.W, mirror: side === "right" }, 0, f.front, "Shop", f.blank);
  return s && { id: "shop", kind: "shop", name: "Shop", storeys: [s], stairs: [] };
}

/** How much wider the rooms along one side of a terrace house may get, in metres. */
const STRETCH = 1;
/** A house between two neighbours has to reach both. The rooms along one side take up what is left, as long as it is not much. */
function reachBoth(raw: Raw, W: number): Raw {
  const more = W - raw.W, end = (u: number) => (u > raw.W - 0.01 ? W : u);
  return more < 0.01 || more > STRETCH + 1e-6 ? raw : { ...raw, W, cells: raw.cells.map((c) => ({ ...c, u1: end(c.u1) })) };
}

function finish(raw: Raw, mirror: boolean, brief: Brief, f: Frame, withSite: boolean, why?: Map<string, number>): { plan: Plan; m: Metrics } | null {
  const k = raw.cells.find((c) => c.type === "kitchen")!;
  const bqSide = ((k.u0 + k.u1) / 2 > raw.W / 2) !== mirror ? "right" : "left";
  const taken = f.bqAt === "side" ? BQ.W + EXT + BQ.gap : 0;
  const spare = r2(f.zone.w - EXT - raw.W - taken);
  // Push the house away from its garden side; otherwise centre it.
  const garden = raw.gardenSide && (mirror ? (raw.gardenSide === "left" ? "right" : "left") : raw.gardenSide);
  // Against a neighbour there is no choice. Between two, the house must reach both: a strip too thin to walk in only gathers dirt and damp.
  const [nl, nr] = [sharedOn(brief, "left"), sharedOn(brief, "right")];
  if (nl && nr && spare > 0.1) return null;
  const ox = r2(f.zone.x + EXT / 2 + (nl || nr ? (nr && !nl ? spare : 0) : (bqSide === "left" ? taken : 0) + (garden === "left" ? spare : garden === "right" ? 0 : spare / 2)));
  const place: Place = { ox, oy: r2(f.zone.y + EXT / 2 + shopDepth(brief)), W: raw.W, mirror };
  const low = brief.houseType === "bungalow" || isRooms(brief);
  const g = realiseStorey(raw.cells, raw.links, place, 0, f.front, low ? "Floor plan" : "Ground floor", f.blank);
  const bad = (k: string) => { why?.set(k, (why.get(k) ?? 0) + 1); return null; };
  if (!g) return bad("doors");
  const storeys = [g];
  const stairs: Building["stairs"] = [];
  if (!low) {
    const u = realiseStorey(raw.cells, raw.links, place, 1, f.front, "First floor", f.blank);
    if (!u) return bad("doors-up");
    storeys.push(u);
    const st = g.rooms.find((r) => r.type === "stair")!;
    const entry = mirror ? (raw.stair!.entry === "left" ? "right" : "left") : raw.stair!.entry;
    stairs.push({
      id: "stairs", kind: "u", fromLevel: 0, toLevel: 1, rect: st.shape, entry, risers: STAIR.risers, riser: STAIR.floorToFloor / STAIR.risers,
      going: STAIR.going, flightWidth: r2((st.shape.h - EXT / 2 - 0.075 - 0.1) / 2), landing: 1.05,
    });
  }
  const buildings: Building[] = [{ id: "main", kind: "main", name: isRooms(brief) ? "Rooms" : "House", storeys, stairs }];
  if (brief.features.includes("bq")) {
    const bq = bqBuilding(brief, f, bqSide);
    if (!bq) return bad("bq");
    buildings.push(bq);
  }
  const laid = (all: Building[]) => { const b = { plot: f.plot, setbacks: f.setbacks, brief, buildings: all }; return { base: b, site: placeSite(b, withSite, carsBesideHouse(f.rules.set), f.rules.set.rules.drainGap?.value) }; };
  let done: ReturnType<typeof laid> | null = null;
  if (!shopDepth(brief)) done = laid(buildings);
  else {
    // The shop goes on the side away from the front door, so the path stays straight. The other side is the second choice.
    const porch = g.rooms.find((r) => r.type === "porch")!.shape, away = porch.x + porch.w / 2 > f.zone.x + f.zone.w / 2 ? "left" : "right";
    for (const side of [away, away === "left" ? "right" : "left"] as const) {
      const shop = shopBuilding(f, side);
      if (!shop) return bad("shop");
      done = laid([...buildings, shop]);
      if (!("fail" in done.site)) break;
    }
  }
  const { base, site } = done!;
  if ("fail" in site) return bad(`site:${site.fail}`);
  const info = conceptInfo(raw.concept);
  const plan: Plan = {
    version: PLAN_VERSION, id: raw.concept, concept: { key: raw.concept, ...info }, ...base, frontBearing: f.front, maxCoverage: f.rules.maxCoverage,
    site: site.items, score: 0, bestFeature: "", compromise: "", notes: site.notes,
  };
  const v = validatePlan(plan).filter((x) => withSite || !x.detail.includes("parking spaces"));
  if (v.length) return bad(v[0]!.rule);
  if (tooSmall(plan, f.rules.set).length) return bad("small-room");
  if (askedRooms(plan).some((r) => !r.ok)) return bad("asked-size");
  const m = measure(plan);
  plan.score = scoreOf(m, plan);
  return { plan, m };
}

export interface Trace { concept: string; candidates: number; kept: number; dropped: Record<string, number> }

interface RunOptions { trace?: Trace[]; firstOnly?: boolean; only?: string; downstairsBedroom?: boolean; /** Which part of the land to build on. Only land with slanted sides has more than one. */ pick?: number }
function runTemplates(brief: Brief, keep: number, { trace, firstOnly, only, downstairsBedroom, pick }: RunOptions = {}) {
  const f = frameFor(brief, "rear", pick), beside = f.bqAt ? frameFor(brief, "side", pick) : null, prog: Program = { ...programFrom(brief), downstairsBedroom };
  const found: { plan: Plan; m: Metrics }[] = [];
  const siteFails = new Map<string, number>();
  if (f.zone.w <= 0 || f.zone.h <= 0) return { f, found, siteFails, any: false };
  let any = false, got = Infinity;
  for (const [tier, t] of TIERS.flatMap((x, i) => x[brief.houseType].map((s) => [i, s] as const))) {
    if (only && t.key !== only) continue;
    if (tier > got) break;
    const frames = [f, ...(beside && beside.lim.W > 7 ? [beside] : [])].filter((x) => x.lim.W > 0 && x.lim.D > 0);
    const raws = frames.flatMap((fr) => collect(t, prog, fr.lim, fr.maxFootprint, keep, brief.attached === "both" ? fr.lim.W - STRETCH : 0).map((raw) => ({ raw: brief.attached === "both" ? reachBoth(raw, fr.lim.W) : raw, fr })));
    any ||= raws.length > 0;
    let best: { plan: Plan; m: Metrics } | null = null;
    const why = new Map<string, number>();
    // Rank houses first, then place the site items for the best few only.
    const houses: { raw: Raw; fr: Frame; mirror: boolean; score: number }[] = [];
    for (const { raw, fr } of raws) for (const mirror of [false, true]) {
      const x = finish(raw, mirror, brief, fr, false, why);
      if (x) houses.push({ raw, fr, mirror, score: x.plan.score });
    }
    houses.sort((a, b) => b.score - a.score);
    let tried = 0;
    for (const h of houses) {
      if (tried >= (best ? (firstOnly ? 0 : 2) : 10)) break;
      const x = finish(h.raw, h.mirror, brief, h.fr, true, why);
      tried++;
      if (x && (!best || x.plan.score > best.plan.score)) best = x;
    }
    for (const [k, n] of why) if (k.startsWith("site:")) siteFails.set(k.slice(5), (siteFails.get(k.slice(5)) ?? 0) + n);
    trace?.push({ concept: t.key, candidates: raws.length, kept: best ? 1 : 0, dropped: Object.fromEntries(why) });
    if (best) { found.push(best); got = Math.min(got, tier); }
    if (best && firstOnly) break;
  }
  return { f, found, siteFails, any };
}

/** Three plans, best first, never two near-relatives when something more different is available. */
function choose(found: { plan: Plan; m: Metrics }[]) {
  const sorted = [...found].sort((a, b) => b.plan.score - a.plan.score || a.plan.id.localeCompare(b.plan.id));
  const kin = (a: string, b: string) => new Set([a, b]).size === 2 && ["front-back", "two-blocks"].includes(a) && ["front-back", "two-blocks"].includes(b);
  const out: typeof found = [];
  const later: typeof found = [];
  for (const x of sorted) (out.some((o) => kin(o.plan.concept.key, x.plan.concept.key)) ? later : out).push(x);
  return [...out, ...later].slice(0, 3);
}

export function generate(brief: Brief, trace?: Trace[]): Result {
  const first = runTemplates(brief, 14, { trace });
  let { found } = first, pick = 0;
  while (!found.length && ++pick < first.f.places) ({ found } = runTemplates(brief, 14, { trace, pick }));
  if (!found.length) return { ok: false, ...explain(brief, first.f, first.siteFails, first.any) };
  const top = choose(found);
  // Few shapes fit a tight plot. A bedroom downstairs, or none, is still a real choice for a family.
  if (brief.houseType === "duplex") for (const base of [...top]) {
    if (top.length >= 3) break;
    const down = !base.plan.buildings[0]!.storeys[0]!.rooms.some((r) => isBed(r.type));
    const other = runTemplates(brief, 14, { only: base.plan.concept.key, downstairsBedroom: down, pick }).found[0];
    if (!other) continue;
    const key = `${base.plan.concept.key}-${down ? "down" : "up"}`;
    top.push({ ...other, plan: { ...other.plan, id: key, concept: { key, ...conceptInfo(key) } } });
  }
  describe(top);
  const note = top.length < 3
    ? `Only ${top.length === 1 ? "one idea fits" : "two different ideas fit"} this plot and brief. We would rather show fewer plans than squeeze in a bad one. A smaller brief or a larger plot gives more choice.`
    : null;
  return { ok: true, plans: top.map((x) => x.plan), note };
}

const fits = (brief: Brief) => {
  const { found, f } = runTemplates(brief, 5, { firstOnly: true });
  for (let pick = 1; !found.length && pick < f.places; pick++) if (runTemplates(brief, 5, { firstOnly: true, pick }).found.length) return true;
  return found.length > 0;
};
const FEATURE_WORDS: Partial<Record<Brief["features"][number], string>> = {
  bq: "the boys' quarters", study: "the study", prayerRoom: "the prayer room", familyLounge: "the family lounge", laundry: "the laundry", inverter: "the inverter room",
  shop: "the shop", store: "the store", outdoorKitchen: "the outdoor kitchen", gatehouse: "the gatehouse", generator: "the generator space", borehole: "the borehole", overheadTank: "the overhead tank", septic: "the septic tank and soakaway",
};

/** The smallest size that would have worked, found by re-running the templates with one limit removed. */
function smallest(brief: Brief, lim: B.Limits) {
  const prog = programFrom(brief);
  const min = (free: B.Limits, get: (r: Raw) => number) => {
    let m = Infinity;
    for (const t of TIERS.flatMap((x) => x[brief.houseType])) t.run(prog, free, (r) => { m = Math.min(m, get(r)); });
    return m;
  };
  return { depth: min({ W: lim.W, D: 60 }, (r) => r.D), width: Math.min(min({ W: 8.5, D: lim.D }, (r) => r.W), min({ W: 16, D: lim.D }, (r) => r.W), lim.D < 7 ? min({ W: 45, D: lim.D }, (r) => r.W) : Infinity) };
}

function explain(brief: Brief, f: Frame, siteFails: Map<string, number>, any: boolean): { title: string; reasons: string[]; suggestions: Suggestion[] } {
  const { zone } = f, s = f.rules.setbacks, odd = brief.plot.kind === "quad";
  const m = (n: number) => `${n.toFixed(2)} m`;
  const kind = { bungalow: "bungalow", duplex: "duplex", flats: "pair of flats", selfcontain: "row of rooms" }[brief.houseType];
  const reasons: string[] = [];
  const left = `After the setbacks (${s.front} m front, ${s.rear} m back, ${brief.attached === "both" ? "none at the sides" : brief.attached ? `${Math.max(s.left, s.right)} m on the open side` : s.left === s.right ? `${s.left} m each side` : `${s.left} m and ${s.right} m at the sides`}) you can build on ${zone.w > 0 && zone.h > 0 ? `${m(zone.w)} x ${m(zone.h)}${odd ? ", the largest part of this plot with square corners" : ""}` : "nothing at all"}.`;
  reasons.push(left);
  const flats = brief.houseType === "flats", rooms = isRooms(brief), narrowest = LEAST.width[brief.houseType], shallow = zone.h < LEAST.depth[brief.houseType], asked = askedText(brief);
  let title = rooms ? `${brief.bedrooms} self-contain rooms do not fit this plot` : flats ? `Two ${brief.bedrooms}-bedroom flats do not fit this plot` : `A ${brief.bedrooms}-bedroom ${kind} does not fit this plot`;
  if (zone.w < narrowest || shallow) {
    title = rooms ? `This plot is too ${zone.w < narrowest ? "narrow" : "shallow"} for self-contain rooms` : flats ? `This plot is too ${zone.w < narrowest ? "narrow" : "shallow"} for two flats` : zone.w < narrowest ? `This plot is too narrow for a ${brief.attached ? "house" : "detached house"}` : `This plot is too shallow for a ${zone.h < LEAST.depth.bungalow ? (brief.attached ? "house" : "detached house") : kind}`;
    if (zone.w < narrowest) reasons.push(rooms ? `A row of rooms needs at least ${m(narrowest)} of building width for a room, its kitchen and bathroom, and a walkway.` : `${flats ? "Two flats need" : `A ${brief.attached ? "house" : "detached house"} needs`} at least ${m(narrowest)} of building width for a living room, a hall and ${flats ? "the shared stairs" : "a way in"}.${odd ? "" : ` That means a plot about ${m(narrowest + s.left + s.right)} (${Math.ceil((narrowest + s.left + s.right) / 0.3048)} ft) wide with these setbacks.`}`);
    if (shallow) reasons.push(`Our smallest ${kind} needs about ${{ bungalow: 6, duplex: 9, flats: 9, selfcontain: 5.65 }[brief.houseType]} m of building depth. This plot leaves ${m(Math.max(0, zone.h))}.`);
    if (zone.w < LEAST.width.bungalow || zone.h < LEAST.depth.bungalow) { if (!brief.attached && !odd && !rooms) reasons.push("Small plots are often built as terraces or semi-detached houses, which share a side wall with the neighbour. Ask your planning office if your street allows that."); }
  } else if (!any) {
    const need = smallest(brief, f.lim);
    const bq = brief.features.includes("bq") ? " once the boys' quarters and its 3 m gap are taken off" : "", shop = shopDepth(brief) ? ` once ${bq ? "the shop, the boys' quarters and their 3 m gaps" : "the shop and the 3 m behind it"} are taken off` : bq;
    if (Number.isFinite(need.depth) && need.depth > f.lim.D) reasons.push(`At this width, the smallest layout for your rooms is ${m(need.depth + EXT)} deep. You have ${m(Math.max(0, f.lim.D + EXT))}${shop}.`);
    if (Number.isFinite(need.width) && need.width > f.lim.W) reasons.push(`At this depth, it would need to be ${m(need.width + EXT)} wide. You have ${m(f.lim.W + EXT)}.`);
    if (reasons.length === 1) reasons.push("The rooms you asked for need more floor area than this plot allows without making them too small.");
    const small = f.rules.set.rules.minPlotArea, area = landArea(f.plot);
    if (small && area < small.value - 1) reasons.push(`Your plot is ${Math.round(area)} m². ${f.rules.set.state} sets ${small.value} m² as the smallest plot for a home, and its room sizes are made for that.`);
    reasons.push("We do not shrink rooms below a comfortable size to force a fit.");
  } else {
    const worst = [...siteFails].sort((a, b) => b[1] - a[1])[0];
    if (worst?.[0] === "parking") reasons.push(`The ${rooms ? "rooms fit" : "house fits"}, but ${brief.parking} parking spaces of 2.5 x 5 m do not fit ${carsBesideHouse(f.rules.set) ? "beside or behind it, where this state counts them" : "around it"}.`);
    else if (worst) reasons.push(`The ${rooms ? "rooms fit" : "house fits"}, but there is no good place left for ${worst[0] === "path" ? "a path from the gate to the front door" : FEATURE_WORDS[worst[0] as Brief["features"][number]] ?? "everything outside"}.`);
    else reasons.push("We could not arrange these rooms without breaking a layout rule, such as a bedroom that opens off the kitchen.");
  }
  if (asked && zone.w >= narrowest && !shallow) reasons.push(`You asked for these sizes or larger: ${asked}. We only draw plans that reach them.`);
  return { title, reasons, suggestions: suggest(brief, zone.w < narrowest || shallow) };
}

function suggest(brief: Brief, tight: boolean): Suggestion[] {
  const out: Suggestion[] = [], flats = brief.houseType === "flats";
  if (isRooms(brief)) {
    const test = (label: string, why: string, b: Brief) => { if (out.length < 3 && fits(b)) out.push({ label, why, brief: b }); };
    const kept = (...f: Brief["features"]): Brief => ({ ...brief, features: brief.features.filter((x) => !f.includes(x)) }), out1 = brief.features.filter((x) => x !== "septic");
    for (const x of out1) test(`Leave out ${FEATURE_WORDS[x]}`, "All the rooms stay.", kept(x));
    if (brief.parking > 1) test(`Park ${brief.parking - 1} instead of ${brief.parking}`, "All the rooms stay.", { ...brief, parking: brief.parking - 1 });
    // The most rooms that fit, as they are and then on emptier ground.
    for (const [b, but, why] of [[brief, "", "Everything else stays the same."], [kept(...out1), " and leave out the extras", "The septic tank stays, and more ground goes to the rooms."]] as const) {
      if (b !== brief && !out1.length) continue;
      const most = Array.from({ length: Math.max(0, brief.bedrooms - BEDS.selfcontain[0]) }, (_, i) => brief.bedrooms - 1 - i).find((n) => fits({ ...b, bedrooms: n }));
      if (most && !out.some((x) => x.brief.bedrooms === most)) test(`Build ${most} rooms${but}`, why, { ...b, bedrooms: most });
    }
    test("Build one 2-bedroom bungalow", "A home for one family.", { ...brief, houseType: "bungalow", bedrooms: 2, ensuites: 1, parking: Math.min(2, brief.parking) });
    test("Build one 3-bedroom duplex", "A home for one family, on two floors.", { ...brief, houseType: "duplex", bedrooms: 3, ensuites: 1, parking: Math.min(2, brief.parking) });
    return out;
  }
  const without = (...f: Brief["features"]) => ({ ...brief, features: brief.features.filter((x) => !f.includes(x)) });
  const beds = (n: number, b = brief): Brief => ({ ...b, bedrooms: n, ensuites: Math.min(b.ensuites, n) });
  const tries: (() => Suggestion | null)[] = [];
  const add = (label: string, why: string, b: Brief) => tries.push(() => (fits(b) ? { label, why, brief: b } : null));
  const small = (b: Brief): Brief => ({ ...b, houseType: "duplex", bedrooms: 3, ensuites: Math.min(1, b.ensuites), features: without("study", "prayerRoom", "familyLounge", "laundry", "bq").features });
  const ONE = "One side wall stands against the neighbour's. We take the left side, and you can change it.", BOTH = "Both side walls stand against the neighbours'.", ASK = " Only where your street allows it.";
  /** Standing against a neighbour frees the side setback. It needs the office and the neighbour, so it is the last idea, unless the land is too tight for anything else. */
  const walls = () => {
    if (brief.plot.kind === "quad") return; // A shared wall needs a boundary that is square to the road.
    if (flats) { const one = { ...small(brief), parking: Math.min(2, brief.parking) }; add("Build one 3-bedroom semi-detached duplex", ONE + ASK, { ...one, attached: "left" }); add("Build one 3-bedroom terraced duplex", BOTH + ASK, { ...one, attached: "both" }); add("Build one 3-bedroom terraced duplex, one car", BOTH + ASK, { ...one, parking: 1, attached: "both" }); return; }
    if (brief.attached === "both") { add("Leave one side open", ONE, { ...brief, attached: "left" }); if (brief.houseType === "bungalow" || brief.bedrooms > 3 || brief.ensuites > 1) add("Build a 3-bedroom terraced duplex", "A smaller house, still between both neighbours.", small(brief)); return; }
    if (!brief.attached) { add("Build it semi-detached", ONE + ASK, { ...brief, attached: "left" }); }
    add("Build it as a terrace house", BOTH + ASK, { ...brief, attached: "both" });
    if (!brief.attached) add("Build a 3-bedroom semi-detached duplex", ONE + ASK, { ...small(brief), attached: "left" });
    add("Build a 3-bedroom terraced duplex", BOTH + ASK, { ...small(brief), attached: "both" });
  };
  // Few houses are as wide as a full plot, so between two neighbours the first idea is to open one side. Trying everything else would take a phone very long.
  if (brief.attached === "both") {
    walls();
    if (brief.houseType === "bungalow" && brief.bedrooms > 1) add("Build a 1-bedroom terraced bungalow", "Still between both neighbours, with fewer rooms.", beds(1, without("study", "prayerRoom", "familyLounge", "laundry", "bq")));
    add("Let the house stand alone", "Open ground on both sides, and windows all round.", { ...brief, attached: undefined });
    for (const t of tries) { if (out.length >= 3) break; const s = t(); if (s) out.push(s); }
    return out;
  }
  if (tight && !flats) walls();
  // Their own sizes come first: dropping one is the smallest change to the house.
  const ask = SIZED_ROOMS.filter((r) => wanted(brief)[r]);
  if (ask.length > 1) for (const r of ask) { const roomSizes = { ...brief.roomSizes }; delete roomSizes[r]; add(`Use our usual size for ${r === "bedroom" ? "the other bedrooms" : `the ${SIZED_NAMES[r].toLowerCase()}`}`, "Your other room sizes stay.", { ...brief, roomSizes }); }
  if (ask.length) { const usual = { ...brief }; delete usual.roomSizes; add("Use our usual room sizes", "Every room still passes the size rules.", usual); }
  for (const x of ["shop", "bq", "outdoorKitchen", "gatehouse", "generator", "borehole", "overheadTank", "septic"] as const) if (brief.features.includes(x)) add(`Leave out ${FEATURE_WORDS[x]}`, "Everything else stays the same.", without(x));
  if (brief.features.includes("shop") && brief.features.includes("bq")) add("Leave out the shop and the boys' quarters", "Only the house stays.", without("shop", "bq"));
  if (brief.houseType === "bungalow" && brief.bedrooms >= 3) add(`Build a ${brief.bedrooms}-bedroom duplex`, "Same rooms on two floors, so it needs less ground.", { ...brief, houseType: "duplex" });
  if (brief.parking > 1) add(`Park ${brief.parking - 1} instead of ${brief.parking}`, "Everything else stays the same.", { ...brief, parking: brief.parking - 1 });
  for (const x of ["study", "prayerRoom", "familyLounge", "laundry"] as const) if (brief.features.includes(x)) add(`Leave out ${FEATURE_WORDS[x]}`, "Everything else stays the same.", without(x));
  const soft = (["study", "prayerRoom", "familyLounge", "laundry", "bq"] as const).filter((x) => brief.features.includes(x));
  if (soft.length > 1) add("Leave out all the extra rooms", `That is ${soft.map((x) => FEATURE_WORDS[x]).join(", ")}.`, without(...soft));
  if (brief.ensuites > 1) add("Have one en-suite and share a bathroom", "Fewer bathrooms save length and money.", { ...brief, ensuites: 1 });
  if (brief.ensuites > 0) add(brief.bedrooms > 1 ? "Share one bathroom" : "Have a bathroom off the hall", "No bedroom gets its own bathroom.", { ...brief, ensuites: 0 });
  const minBeds = BEDS[brief.houseType][0];
  for (let n = brief.bedrooms - 1; n >= minBeds; n--) add(`Choose ${n} bedroom${n > 1 ? "s" : ""}`, "Everything else stays the same.", beds(n));
  if (soft.length) for (let n = brief.bedrooms - 1; n >= minBeds; n--) add(`Choose ${n} bedroom${n > 1 ? "s" : ""} and leave out the extra rooms`, "The closest fit we could find.", beds(n, without(...soft)));
  if (flats) add("Build one 3-bedroom duplex", "Two floors for one family, with the stairs inside.", { ...beds(3, without(...soft)), houseType: "duplex", parking: Math.min(2, brief.parking) });
  if (brief.houseType !== "bungalow") for (const n of [3, 2, 1]) {
    const flat = beds(n, { ...without(...soft), houseType: "bungalow", ...(flats ? { parking: Math.min(2, brief.parking) } : {}) });
    add(`Build ${flats ? "one" : "a"} ${n}-bedroom bungalow`, "A single floor with fewer rooms.", flat);
    if (n === 3 && flat.ensuites) add(`Build ${flats ? "one" : "a"} 3-bedroom bungalow with a shared bathroom`, "A single floor. No bedroom gets its own bathroom.", { ...flat, ensuites: 0 });
  }
  if (brief.houseType === "bungalow") if (brief.bedrooms !== 3 || soft.length) add(`Build a 3-bedroom duplex${soft.length ? " with no extra rooms" : ""}`, "Two floors need less ground.", beds(3, { ...without(...soft), houseType: "duplex" }));
  for (const t of tries) { if (out.length >= 3) break; const s = t(); if (s) out.push(s); }
  if (!out.length && (!tight || flats)) { const from = tries.length; walls(); for (const t of tries.slice(from)) { if (out.length >= 2) break; const s = t(); if (s) out.push(s); } }
  // Tight land may need fewer bedrooms and fewer bathrooms together.
  if (!out.length && brief.ensuites > 1) for (let n = brief.bedrooms - 1; n >= minBeds; n--) {
    const b: Brief = { ...beds(n, without(...soft)), ensuites: 1 };
    if (fits(b)) { out.push({ label: `Choose ${n} bedroom${n > 1 ? "s" : ""} and one en-suite${soft.length ? ", and leave out the extra rooms" : ""}`, why: "The closest fit we could find.", brief: b }); break; }
  }
  return out;
}
