/**
 * Changing a plan by typing what you want: "make the parlour 2 ft wider", "swap the hinge on the store door", "add a study".
 *
 * This is a reader for a small set of words, not an AI. It runs on the phone, sends nothing anywhere, and gives the same answer every
 * time. It only decides which wall or door to move. The engine does the moving, under the same rules as the buttons.
 */
import { placeable, placeDoor, slide, standing } from "@/engine/doors";
import { doorLabel, furthest, movable, roomLabel, type Side, type WallSide } from "@/engine/edit";
import { builtUpArea, clearRect, mainBuilding } from "@/engine/geometry";
import { BEDS, isRooms, ROOMS_FEATURES, type Brief, type Door, type Feature, type Plan, type Room, type Storey } from "@/engine/model";
import { toHouse, toRooms } from "./retype";
import { FEATURE_INFO, feet, houseText } from "./words";

export interface Done { plan: Plan; says: string; level: number; room?: string; door?: string }
export type Reply =
  | { kind: "done"; /** The first is what we would do. The rest are other ways to do the same thing. */ ways: Done[]; /** A part of the request that did not work. */ but?: string }
  | { kind: "choose"; says: string; choices: { label: string; text: string }[] }
  | { kind: "redraw"; says: string; brief: Brief }
  | { kind: "undo" }
  | { kind: "no"; says: string };

type Spot = { s: Storey; r: Room };
const no = (says: string): Reply => ({ kind: "no", says });
const lower = (t: string) => t.replace(/^\w/, (c) => c.toLowerCase());
const upper = (t: string) => t.replace(/^\w/, (c) => c.toUpperCase());
const the = (s: Storey, r: Room) => (/\d/.test(r.name) && !r.servesRoom ? r.name : `the ${r.name === "Visitors' WC" ? "visitors' WC" : lower(roomLabel(s, r))}`);
const sizeOf = (s: Storey, r: Room) => { const c = clearRect(s, r); return `${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`; };

/** What a moved wall did to the other rooms and to the house, in a sentence or two. */
export function whatElse(before: Plan, after: Plan, level: number, room: string): string {
  const s = mainBuilding(before).storeys[level]!, t = mainBuilding(after).storeys[level]!, others = t.rooms.filter((q) => q.id !== room && sizeOf(t, q) !== sizeOf(s, s.rooms.find((x) => x.id === q.id)!));
  const first = others.slice(0, others.length > 2 ? 1 : 2).map((q) => `${roomLabel(t, q)} is now ${sizeOf(t, q).replace(/ /g, "\u00a0")}.`).join(" ");
  const was = Math.round(builtUpArea(before)), is = Math.round(builtUpArea(after));
  return `${others.length > 2 ? `${first} ${others.length - 1} other rooms changed too.` : first}${is === was ? "" : ` ${after.buildings.length > 1 ? "All the buildings together are" : isRooms(after.brief) ? "The building is" : "The house is"} now ${is} m².`}`.trim();
}

/* ---------- Reading ---------- */

const WORDS = ("kitchen bedroom bedrooms master living dining parlour sitting lounge store bathroom toilet visitors study laundry prayer inverter porch foyer wardrobe dressing bigger larger smaller wider narrower longer shorter deeper "
  + "increase reduce extend enlarge expand shrink decrease widen remove another hinge generator borehole gatehouse quarters septic outdoor family bungalow duplex guest garden parking metres inches left right front seven eight").split(" ");
/** One wrong, missing, extra or swapped letter. */
function close(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.length - i - j, y = b.length - i - j;
  return (x <= 1 && y <= 1) || (x === 2 && y === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}
const NUMBERS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8" };
/** After "bedroom 2": the 2 is its number, unless a unit follows, as in "bedroom 2 ft wider". */
const NOT_A_SIZE = String.raw`(?!\.\d| ?(?:(?:feet|foot|ft|m|cm|mtrs?|met(?:re|er)s?|in|inch|inches|x|by)\b|['"]))`;
/** Everyday words, turned into the ones on the plan. */
const SAME: [RegExp, string][] = [
  [/\b(parlou?r|palou?r|sitting ?room|living area|living room|living|sitting)\b/g, "living room"], [/\b(dinning|dining)( room| area)?\b/g, "dining"],
  [/\bmaster'?s?( bed ?room| room)?\b/g, "master bedroom"], [/\b(guest|visitors?'?s?) (bed ?)?room\b/g, "guest bedroom"], [/\bbed ?room\b/g, "bedroom"], [/\bbed ?rooms|\bbeds\b/g, "bedrooms"], [new RegExp(String.raw`(?<!living |sitting |dining |bath |store |prayer |inverter )\broom (\d)\b${NOT_A_SIZE}`, "g"), "bedroom $1"],
  [/\b(visitors?'?s?'?|guest) (toilet|wc|loo)\b/g, "visitors wc"], [/\ben-? ?suite( bathroom| toilet)?\b/g, "ensuite"], [/\b(bath|bath ?room|toilet and bath)\b/g, "bathroom"], [/\b(toilet|loo)\b/g, "wc"],
  [/\b(corridor|passage|hallway|passageway)\b/g, "hall"], [/\b(verandah?|front porch|walkway)\b/g, "porch"], [/\b(kitchen )?(store ?room|store|pantry)\b/g, "store"],
  [/\b(family|upstairs|second) (living room|lounge)\b/g, "family lounge"], [/(?<!family )\blounge\b/g, "living room"], [/\b(boys?'?s?'? ?(quarters?)|b\.?q\.?)(?![a-z])/g, "bq"], [/\b(home )?office\b/g, "study"], [/\b(shop ?front|front shop|kiosk)\b/g, "shop"], [/\b(outdoor|outside|local) kitchen\b/g, "outdoor-kitchen"],
];
export function normalise(text: string): string {
  let t = ` ${text.toLowerCase().replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"').replace(/\u00d7|\*/g, " x ").replace(/(\d),(\d)/g, "$1.$2")} `;
  t = t.replace(/[a-z]{5,}/g, (w) => (WORDS.includes(w) ? w : (WORDS.find((k) => k.length >= 5 && close(w, k)) ?? w)));
  t = t.replace(/\b(one|two|three|four|five|six|seven|eight)\b/g, (w) => NUMBERS[w]!);
  for (const [from, to] of SAME) t = t.replace(from, to);
  t = t.replace(/\b(is |are )?too (small|narrow|tight|short)\b/g, (_, _is, w: string) => (w === "narrow" ? "wider" : w === "short" ? "longer" : "bigger")).replace(/\b(is |are )?too (big|large|wide|long)\b/g, (_, _is, w: string) => (w === "wide" ? "narrower" : w === "long" ? "shorter" : "smaller"));
  return t.replace(/[?!]/g, " ").replace(/\s+/g, " ").trim();
}

const UNIT = String.raw`(?:feet|foot|ft|'|metres?|meters?|mtrs?|m|cm|inches|inch|in|")(?![a-z])`;
const metres = (n: number, unit: string) => (/^(f|')/.test(unit) ? n * 0.3048 : unit === "cm" ? n / 100 : /^(in|")/.test(unit) ? n * 0.0254 : n);
/** One length with its unit: "2 ft", "1 ft 6 in", "0.5 m". */
function oneLength(t: string): number | null {
  const q = new RegExp(String.raw`(\d+(?:\.\d+)?) ?(${UNIT})(?: ?(\d+(?:\.\d+)?) ?(?:inches|inch|in|")(?![a-z]))?`).exec(t);
  return q ? metres(Number(q[1]), q[2]!) + (q[3] ? Number(q[3]) * 0.0254 : 0) : null;
}
/** "12 x 14 ft" in metres. With no unit, 8 or more on both sides is feet: nobody asks for a room 12 metres wide. */
function twoLengths(t: string): [number, number] | null {
  const q = new RegExp(String.raw`(\d+(?:\.\d+)?) ?(${UNIT})? ?(?:x|by) ?(\d+(?:\.\d+)?) ?(${UNIT})?`).exec(t);
  if (!q) return null;
  const a = Number(q[1]), b = Number(q[3]), unit = q[4] ?? q[2] ?? (Math.min(a, b) >= 8 ? "ft" : "m");
  return [metres(a, q[2] ?? unit), metres(b, unit)];
}

const NUMBERED = String.raw`(?<!master |guest )bedroom \d(?!\d)${NOT_A_SIZE}`, BED = `(?:master bedroom|guest bedroom|${NUMBERED})`, OWN = "(?:ensuite|bathroom|wc|wardrobe|dressing)", OWN_ROOMS = "(?:ensuite|bathroom|wc|kitchen)";
const isOwn = (w: string) => (r: Room) => (w === "kitchen" ? r.type === "kitchen" : w === "wardrobe" || w === "dressing" ? r.type === "wardrobe" : r.type === "bath" || r.type === "wc");
/** Words for rooms, longest first, and the rooms each could mean. */
const ROOM_WORDS: [string, (r: Room) => boolean][] = [
  ["master bedroom", (r) => r.type === "master"], ["guest bedroom", (r) => r.name === "Guest bedroom"], ["living room", (r) => r.type === "living"], ["family lounge", (r) => r.type === "lounge"], ["visitors wc", (r) => r.type === "wc" && !r.servesRoom],
  ["dining", (r) => r.type === "dining"], ["kitchen", (r) => r.type === "kitchen"], ["store", (r) => r.type === "store"], ["laundry", (r) => r.type === "laundry"], ["study", (r) => r.type === "study"], ["prayer(?: room)?", (r) => r.type === "prayer"], ["inverter(?: room)?", (r) => r.type === "inverter"],
  ["foyer", (r) => r.type === "foyer"], ["lobby", (r) => r.name === "Lobby"], ["hall", (r) => r.type === "hall"], ["porch", (r) => r.type === "porch"], ["balcony", (r) => r.type === "balcony"], ["stairs?|staircase", (r) => r.type === "stair"],
  ["ensuite", (r) => r.type === "bath" && !!r.servesRoom], ["bathroom", (r) => r.type === "bath"], ["wc", (r) => r.type === "wc" || r.type === "bath"], ["wardrobe|dressing", (r) => r.type === "wardrobe"], ["bedroom", (r) => r.type === "bedroom" || r.type === "master"],
];
const UPPER = "zup", LOWER = "zlo";
const whichFlat = (text: string) => text.replace(/\b(?:(?:in|on|of|for) )?(?:the )?(?:upstairs|(?:upper|top|first)[ -](?:floor|flat))(?: flat)?\b/gi, ` ${UPPER} `).replace(/\b(?:(?:in|on|of|for) )?(?:the )?(?:downstairs|(?:lower|bottom|ground)[ -](?:floor|flat))(?: flat)?\b/gi, ` ${LOWER} `);
interface Mention { word: string; spots: Spot[] }
function mentions(t: string, plan: Plan): { found: Mention[]; rest: string } {
  // "Upstairs" and "downstairs" pick one of two flats.
  const flat = new RegExp(`\\b(${UPPER}|${LOWER})\\b`).exec(t)?.[0], all = mainBuilding(plan).storeys.filter((s) => !flat || (flat === UPPER) === s.level > 0).flatMap((s) => s.rooms.map((r): Spot => ({ s, r }))), found: (Mention & { at: number })[] = [];
  let rest = flat ? t.replaceAll(flat, "").replace(/\s+/g, " ").trim() : t;
  const take = (re: RegExp, spots: (q: RegExpExecArray) => Spot[]) => { for (let q = re.exec(rest); q; q = re.exec(rest)) { found.push({ word: q[0], at: q.index, spots: spots(q) }); rest = rest.slice(0, q.index) + "#".repeat(q[0].length) + rest.slice(q.index + q[0].length); } };
  const let1 = isRooms(plan.brief), mine = let1 ? OWN_ROOMS : OWN;
  const bed = (name: string) => all.filter(({ r }) => (name === "master bedroom" ? r.type === "master" : r.name.toLowerCase() === (let1 ? name.replace(/^bed/, "") : name)));
  const own = (name: string, w: string) => { const b = bed(name).map((x) => x.r.id); return all.filter(({ r }) => !!r.servesRoom && b.includes(r.servesRoom) && isOwn(w)(r)); };
  take(new RegExp(`\\b(${BED})(?:'?s)? (${mine})\\b`), (q) => own(q[1]!, q[2]!));
  take(new RegExp(`\\b(${mine}) (?:of|in|for|to) (?:the )?(${BED})\\b`), (q) => own(q[2]!, q[1]!));
  take(new RegExp(`\\b${NUMBERED}`), (q) => bed(q[0]));
  for (const [w, is] of ROOM_WORDS) take(new RegExp(`\\b(?:${w})\\b`), () => all.filter(({ r }) => is(r)));
  return { found: found.sort((a, b) => a.at - b.at), rest };
}

/* ---------- Rooms ---------- */

const across = (side: Side) => side === "left" || side === "right";
const cost = (w: WallSide) => (w.outside ? 2 : w.beyond.some((r) => r.type === "stair") ? 1 : 0);
interface Try { plan: Plan; short: number; cost: number; why: string | null }
/** Every way to change a room by this much, best first: the whole amount, then the walls that change the least, then the better plan. */
function resize(plan: Plan, { s, r }: Spot, by: number, only: (side: Side) => boolean): Try[] {
  const walls = movable(mainBuilding(plan), s.level, r.id).filter((w) => only(w.side)), out: Try[] = [];
  for (const w of walls) {
    const f = furthest(plan, plan.edits?.moves ?? [], { level: s.level, room: r.id, side: w.side, by });
    let got = f.by, now = f.plan, why = f.why, c = cost(w);
    // One wall was not enough: the wall opposite takes the rest.
    if (Math.abs(got) < Math.abs(by)) for (const o of walls) if (o !== w && across(o.side) === across(w.side)) {
      const g = furthest(now ?? plan, (now ?? plan).edits?.moves ?? [], { level: s.level, room: r.id, side: o.side, by: by - got });
      if (g.plan) { got += g.by; now = g.plan; c = Math.max(c, cost(o)); } why = g.why ?? (got === by ? null : why);
    }
    if (now) out.push({ plan: now, short: Math.max(0, Math.abs(by) - Math.abs(got)), cost: c, why }); else if (why) out.push({ plan, short: Infinity, cost: c, why });
  }
  return out.sort((a, b) => a.short - b.short || a.cost - b.cost || b.plan.score - a.plan.score);
}
const spotIn = (p: Plan, { s, r }: Spot): Spot => { const t = mainBuilding(p).storeys[s.level]!; return { s: t, r: t.rooms.find((q) => q.id === r.id)! }; };
function told(before: Plan, at: Spot, x: Try): Done {
  const { s, r } = spotIn(x.plan, at), c = clearRect(s, r);
  const size = `${upper(the(s, r))} is now ${sizeOf(s, r).replace(/ /g, "\u00a0")} (${feet(c.w)} x ${feet(c.h)}).`;
  return { plan: x.plan, level: s.level, room: r.id, says: [size, x.short > 0 ? `That is as far as it goes. ${x.why ?? ""}`.trim() : x.why, whatElse(before, x.plan, s.level, r.id)].filter(Boolean).join(" ") };
}
const settle = (before: Plan, at: Spot, tries: Try[]): Reply => {
  const good = tries.filter((x) => x.short < Infinity), seen = new Set<string>();
  if (!good.length) return no(`${upper(the(at.s, at.r))} cannot change that way. ${tries[0]?.why ?? "Its walls are held by the stairs or a garden court."}`);
  return { kind: "done", ways: good.filter((x) => x.short <= good[0]!.short + 10).map((x) => told(before, at, x)).filter((d) => !seen.has(d.says) && !!seen.add(d.says)) };
};

const LESS = /\b(smaller|reduce|shrink|decrease|narrower|narrow|shorter|cut|less)\b/, MORE = /\b(bigger|larger|big|large|increase|extend|enlarge|expand|widen|wider|longer|deeper|add|more|extra|grow|push|stretch|spacious)\b/;
function sizeChange(t: string, rest: string, at: Spot, plan: Plan): Reply {
  const c = clearRect(at.s, at.r), pair = twoLengths(rest), one = pair ? null : oneLength(rest), less = LESS.test(rest), more = MORE.test(rest), name = the(at.s, at.r);
  if (at.r.type === "stair") return no(STAIRS);
  if (pair) {
    const fit = ([w, h]: [number, number]): Try => {
      let now = plan, short = 0, worst = 0, why: string | null = null;
      for (const [x, want] of [[true, w], [false, h]] as const) {
        const q = spotIn(now, at), k = clearRect(q.s, q.r), by = Math.round((want - (x ? k.w : k.h)) * 100);
        if (!by) continue;
        const a = resize(now, q, by, (side) => across(side) === x)[0];
        if (!a || a.short === Infinity) { short += Math.abs(by); why = a?.why ?? why; continue; }
        now = a.plan; short += a.short; worst = Math.max(worst, a.cost); why = a.why ?? why;
      }
      return { plan: now, short: now === plan && short ? Infinity : short, cost: worst, why };
    };
    const ways = [fit(pair), fit([pair[1], pair[0]])].sort((a, b) => a.short - b.short || a.cost - b.cost || b.plan.score - a.plan.score);
    if (ways[0]!.plan === plan && !ways[0]!.short) return no(`${upper(name)} is that size already.`);
    return settle(plan, at, ways);
  }
  const wall = /\b(left|right|front|back) wall\b/.exec(rest)?.[1] as Side | undefined;
  const wideWord = /\b(wide|wider|width|widen|narrower|narrow)\b/.test(rest), deepWord = /\b(deep|deeper|depth)\b/.test(rest), longWord = /\b(long|longer|length|shorter)\b/.test(rest);
  const x = wideWord ? true : deepWord ? false : longWord ? c.w > c.h : null, only = (side: Side) => (wall ? side === wall : x === null || across(side) === x);
  if (one !== null && !less && !more && !wall || (one !== null && /\bto (?:be )?(?:about )?\d/.test(rest))) {
    if (x === null) return { kind: "choose", says: `Should ${name} be ${feet(one!)} wide or deep?`, choices: [{ label: "Wide", text: `${t} wide` }, { label: "Deep", text: `${t} deep` }] };
    const by = Math.round((one! - (x ? c.w : c.h)) * 100);
    return by ? settle(plan, at, resize(plan, at, by, only)) : no(`${upper(name)} is that size already.`);
  }
  const bare = one === null && /(?:^|[^#\d.])\d/.test(rest);
  if (bare) return no("Say metres or feet with the number, such as 2 ft or 0.5 m.");
  if (!less && !more && !wall) return { kind: "choose", says: `What should change about ${name}?`, choices: [{ label: "Make it bigger", text: `${t} bigger` }, { label: "Make it smaller", text: `${t} smaller` }] };
  const inward = less || (!!wall && /\b(in|inwards?)\b/.test(rest) && one === null), by = Math.max(5, Math.round((one ?? (/\b(much|lot|very)\b/.test(rest) ? 0.6 : 0.3)) * 100)) * (inward ? -1 : 1);
  return settle(plan, at, resize(plan, at, by, only));
}

/* ---------- Doors ---------- */

function doorChange(t: string, found: Mention[], plan: Plan): Reply {
  const all = mainBuilding(plan).storeys.flatMap((s) => placeable(s).map((d) => ({ s, d }))), has = (d: Door, m: Mention) => m.spots.some((x) => d.between.includes(x.r.id));
  const into = /\b(?:into|towards?|inside)\b/.test(t) && /\bopen/.test(t) && found.length > 1 ? found[found.length - 1]! : null, named = into ? found.slice(0, -1) : found;
  let fit = /\bfront door|main door|entrance\b/.test(t) ? all.filter(({ d }) => d.kind === "entrance" && (!isRooms(plan.brief) || named.every((m) => has(d, m)))) : /\bback door\b/.test(t) ? all.filter(({ d }) => d.kind === "back" && named.every((m) => has(d, m))) : all.filter(({ d }) => d.kind !== "entrance" && named.length > 0 && named.every((m) => has(d, m)));
  // "The store door" is the one that leads to the store, not one out of it.
  if (fit.length > 1 && named.length === 1) { const to = fit.filter(({ d }) => named[0]!.spots.some((x) => x.r.id === d.between[1])); if (to.length) fit = to; }
  if (!fit.length) return no(named.length || /front|back/.test(t) ? "There is no door like that to move. Name the two rooms it joins, such as the kitchen and store door." : "Which door? Say the room it leads to, such as the store door.");
  if (fit.length > 1) {
    const what = t.replace(/^.*?\bdoors?\b/, "").replace(/^\W+/, "") || "other way";
    return { kind: "choose", says: "Which door?", choices: fit.slice(0, 6).map(({ s, d }) => ({ label: doorLabel(s, d), text: `[${s.level} ${d.id}] door ${what}${/\bhinge/.test(t) && !/\bhinge/.test(what) ? " hinge" : ""}${/\bleft|right|forward/.test(t) && !/\bleft|right|forward/.test(what) ? ` ${/\bleft|right|forward/.exec(t)![0]}` : ""}` })) };
  }
  return oneDoor(t, fit[0]!.s, fit[0]!.d, into, plan);
}
function oneDoor(t: string, s: Storey, d: Door, into: Mention | null, plan: Plan): Reply {
  const now = standing(s, d), name = doorLabel(s, d);
  const done = (p: Plan, why: string | null = null): Reply => {
    const u = mainBuilding(p).storeys[s.level]!, moved = u.doors.filter((q) => q.id !== d.id && JSON.stringify(q.at) !== JSON.stringify(s.doors.find((o) => o.id === q.id)!.at)).length;
    return { kind: "done", ways: [{ plan: p, level: s.level, door: d.id, says: [`Done: ${name}.`, why, moved ? "Another door moved over to make room." : null].filter(Boolean).join(" ") }] };
  };
  if (/\bhinges?\b/.test(t)) { if (!now.hinge) return no(`${name} has no single hinge to swap.`); const r = placeDoor(plan, { ...now, hinge: now.hinge === "start" ? "end" : "start" }); return r.ok ? done(r.plan) : no(r.why); }
  if (/\b(other way|opposite|open|opens|swing|inwards?|outwards?|flip|reverse)\b/.test(t)) {
    if (now.into === null || d.between.includes(null)) return no(`${name} can only open the way it does now.`);
    const want = into ? d.between.findIndex((id) => into.spots.some((x) => x.r.id === id)) : now.into ? 0 : 1;
    if (want < 0) return no("That door does not lead to that room."); if (want === now.into) return no("It opens that way already.");
    const r = placeDoor(plan, { ...now, into: want as 0 | 1 }); return r.ok ? done(r.plan) : no(r.why);
  }
  const flat = d.axis === "x", way = /\bleft\b/.test(t) ? "left" : /\bright\b/.test(t) ? "right" : /\b(down|front|road|forwards?)\b/.test(t.replace(/front door/g, "")) ? "down" : /\b(up|back|backwards?)\b/.test(t.replace(/back door/g, "")) ? "up" : null;
  if (!way) return { kind: "choose", says: `What should change about the door, ${name}?`, choices: [...(flat ? ["left", "right"] : ["to the front", "to the back"]).map((w) => ({ label: `Move it ${w}`, text: `[${s.level} ${d.id}] door ${w}` })), ...(now.hinge ? [{ label: "Swap the hinge", text: `[${s.level} ${d.id}] door hinge` }] : []), ...(now.hinge && !d.between.includes(null) ? [{ label: "Open the other way", text: `[${s.level} ${d.id}] door other way` }] : [])] };
  if (flat !== (way === "left" || way === "right")) return no(`${name} is on a wall that runs ${flat ? "side to side, so it moves left or right" : "front to back, so it moves to the front or the back"}.`);
  const len = oneLength(t), go = way === "right" || way === "up" ? 1 : -1;
  if (len !== null) { const r = placeDoor(plan, { ...now, at: Math.max(0, now.at + go * Math.round(len * 100)) }); return r.ok ? done(r.plan) : no(r.why); }
  const r = slide(plan, s.level, d.id, go, 30);
  return r.plan ? done(r.plan, r.why) : no(r.why ?? "The door cannot move that way.");
}

/* ---------- The house itself ---------- */

const SELF = /\bself[- ]?contain/, ROOMS_LIMIT = "We draw 2 to 8 self-contain rooms.";
const EXTRAS: [RegExp, Feature][] = [
  [/\bvisitors wc\b/, "visitorsToilet"], [/\bstore\b/, "store"], [/\bfamily lounge\b/, "familyLounge"], [/\blaundry\b/, "laundry"], [/\bstudy\b/, "study"], [/\bprayer\b/, "prayerRoom"], [/\boutdoor-kitchen\b/, "outdoorKitchen"], [/\bbq\b/, "bq"], [/\bshop\b/, "shop"],
  [/\b(gate ?house|gate ?man|security (post|house))\b/, "gatehouse"], [/\b(gen|generator)\b/, "generator"], [/\binverter\b/, "inverter"], [/\bborehole\b/, "borehole"], [/\b(overhead tank|water tank|tank)\b/, "overheadTank"], [/\b(septic|soak ?away)\b/, "septic"],
];
function houseChange(t: string, b: Brief): { brief: Brief } | { why: string } | null {
  const add = /\b(add|another|extra|include|put|want|need|give|more|with)\b/.test(t), drop = /\b(remove|delete|without|no|take out|take away|drop)\b/.test(t);
  let next = b;
  if (/\bshops\b/.test(t)) return { why: "We draw one shop, at the front of the plot. Say: add a shop." };
  if (/\bshop\b/.test(t) && !add && !drop) return { why: b.features.includes("shop") ? "The shop keeps its size, about 13 x 11 ft, and its place. You can take it away: remove the shop." : "This plan has no shop. Say: add a shop." };
  if (SELF.test(t) && !isRooms(b)) next = toRooms(b);
  if (/\bbungalow\b/.test(t) && /\b(make|change|turn|want|to|into)\b|^bungalow$/.test(t)) next = toHouse(next, "bungalow");
  if (/\b(duplex|upstairs? house|storey|one storey|two storeys?)\b/.test(t) && /\b(make|change|turn|want|to|into)\b|^duplex$/.test(t)) next = toHouse(next, "duplex");
  if (/\bflats\b/.test(t) && /\b(make|change|turn|want|to|into|build)\b|^(2 )?(\d ?-?bedroom )?flats$|\bblock of \d+ flats\b/.test(t)) {
    if (/\b([3-9]|\d\d) flats\b|\bblock of ([3-9]|\d\d)\b/.test(t)) return { why: "We draw two flats, one upstairs and one downstairs. With more than one flat upstairs, some states ask for a second staircase." };
    next = toHouse(next, "flats");
  }
  // Each flat has its own cars, and we have no flats with a blank side wall.
  if (!isRooms(b) && !isRooms(next) && next.houseType !== b.houseType && (next.houseType === "flats" || b.houseType === "flats")) { const f = next.houseType === "flats"; next = { ...next, parking: f ? Math.min(4, b.parking * 2) : Math.ceil(b.parking / 2) }; if (f) delete next.attached; }
  const beds = /\b(\d) ?-?bedrooms?\b/.exec(t), cars = /\b(\d) (?:cars?|parking)/.exec(t), oneMore = /\b(another|extra|1 more|1 extra) bedroom\b|\badd (?:a |1 )?(?:new )?bedroom\b(?! \d)/.test(t);
  if (isRooms(next)) { /* counted below */ } else if (oneMore) next = { ...next, bedrooms: b.bedrooms + 1 };
  else if (/\b(\d) (?:more|extra) bedrooms?\b/.test(t)) next = { ...next, bedrooms: b.bedrooms + Number(/(\d) (?:more|extra) bedrooms?/.exec(t)![1]) };
  else if (/\bremove (?:a|1) bedroom\b(?! \d)|\b1 less bedroom\b/.test(t)) next = { ...next, bedrooms: b.bedrooms - 1 };
  else if (beds) next = { ...next, bedrooms: Number(beds[1]) };
  if (cars) { if (Number(cars[1]) > 4) return { why: "We park up to 4 cars." }; next = { ...next, parking: Number(cars[1]) }; }
  if (add || drop) for (const [re, f] of EXTRAS) if (re.test(t)) {
    const name = lower(FEATURE_INFO[f].name).replace(/^bQ/, "BQ"), has = b.features.includes(f);
    if (drop && !has) return { why: `This plan has no ${name}.` };
    if (!drop && has) return { why: `This plan already has it: ${name}.` };
    next = { ...next, features: drop ? next.features.filter((x) => x !== f) : [...next.features, f] };
  }
  if (isRooms(next)) {
    // The same words as for bedrooms, because a room to let is what this count is of.
    const u = t.replace(/\b(a|another|extra|1) (?:self[- ]?contain\w*(?: (?:bed)?rooms?)?|room)\b(?! \d)/g, "$1 bedroom").replace(/\bself[- ]?contain\w*(?: (?:bed)?rooms?)?\b|\brooms\b/g, "bedrooms");
    if (/\b\d{2,} ?-?bedrooms\b/.test(u)) return { why: ROOMS_LIMIT };
    const said = /\b(\d) ?-?bedrooms?\b/.exec(u)?.[1], more = /\b(\d) (?:more|extra) bedrooms?\b/.exec(u)?.[1], less = /\b(?:remove|drop|take out|take away) (?:(\d) |a )bedrooms?\b|\b(\d) (?:less|fewer) bedrooms?\b/.exec(u);
    const n = less ? next.bedrooms - Number(less[1] ?? less[2] ?? 1) : more ? next.bedrooms + Number(more) : /\b(?:another|extra) bedroom\b|\badd (?:a|1) (?:new )?bedroom\b/.test(u) ? next.bedrooms + 1 : said ? Number(said) : next.bedrooms;
    if (n < BEDS.selfcontain[0] || n > BEDS.selfcontain[1]) return { why: ROOMS_LIMIT };
    const odd = next.features.find((f) => !ROOMS_FEATURES.has(f));
    if (odd) return { why: `${upper(lower(FEATURE_INFO[odd].name))} is for a house, not for rooms to let.` };
    if (n !== next.bedrooms) next = { ...next, bedrooms: n };
    if (next === b) return said || SELF.test(t) ? { why: "The plan is like that already." } : null;
    if (next.houseType === b.houseType && next.bedrooms === b.bedrooms && next.parking === b.parking && next.features === b.features) return { why: "The plan is like that already." };
    return { brief: next };
  }
  if (next === b) return null;
  if (next.bedrooms < 1 || next.bedrooms > 5) return { why: "We draw homes with 1 to 5 bedrooms." };
  if (next.houseType === "bungalow" && next.bedrooms > 4) return { why: "We draw bungalows with up to 4 bedrooms. Ask for a duplex to get 5." };
  if (next.houseType === "flats" && next.bedrooms > 4) return { why: "We draw flats with up to 4 bedrooms each. Say how many you want, such as: make it two 3-bedroom flats." };
  if (next.houseType === "duplex" && next.bedrooms < 3) return { why: "We draw duplexes with 3 to 5 bedrooms." };
  if (next.bedrooms === b.bedrooms && next.houseType === b.houseType && next.parking === b.parking && next.features === b.features) return { why: "The plan is like that already." };
  return { brief: { ...next, ensuites: Math.min(next.ensuites, next.bedrooms) } };
}
const cars = (n: number) => (n ? `parking for ${n} ${n === 1 ? "car" : "cars"}` : "no parking");
function briefWords(a: Brief, b: Brief): string {
  const more = b.features.filter((f) => !a.features.includes(f)), less = a.features.filter((f) => !b.features.includes(f)), name = (f: Feature) => f === "shop" ? "a shop in front" : FEATURE_INFO[f].name.replace(/^(?!Boys)\w/, (c) => c.toLowerCase());
  return [houseText({ ...b, features: [] }).replace(/^T/, "t"), ...(a.parking !== b.parking ? [cars(b.parking)] : []), ...more.map((f) => `with ${name(f)}`), ...less.map((f) => `without ${name(f)}`)].join(", ");
}

/* ---------- One request ---------- */

const STAIRS = "The stairs keep their size. Move a wall beside them instead.";
const HELP = "I did not understand that. Name a room or a door and what should change, such as: make the kitchen 1 ft wider.";
function part(t: string, plan: Plan): Reply {
  if (/^(undo|go back|take (that|it) back|cancel)\b/.test(t)) return { kind: "undo" };
  if (/\b(don'?t|do not|never|not)\b/.test(t)) return no("Tell me what to change, not what to leave alone.");
  // A choice that was tapped names its room or its door outright.
  const room = /^\[(\d) room ([a-zA-Z0-9-]+)\] ?(.*)$/.exec(t);
  if (room) { const s = mainBuilding(plan).storeys[Number(room[1])], r = s?.rooms.find((q) => q.id === room[2]); return s && r ? sizeChange(t, room[3]!, { s, r }, plan) : no(HELP); }
  const exact = /^\[(\d) ([a-zA-Z0-9-]+)\] (.*)$/.exec(t);
  if (exact) { const s = mainBuilding(plan).storeys[Number(exact[1])], d = s?.doors.find((q) => q.id.toLowerCase() === exact[2]!.toLowerCase()); return s && d ? oneDoor(exact[3]!, s, d, null, plan) : no(HELP); }
  const { found, rest } = mentions(t, plan);
  if (/\bdoors?\b/.test(t)) {
    if (/\b(add|remove|another|extra|delete|wider|bigger)\b/.test(t)) return no("I cannot add a door, remove one or change its width yet. I can move it, swap its hinge or make it open the other way.");
    return doorChange(t, found, plan);
  }
  if (/\bwindows?\b/.test(t)) return no("Windows place themselves. They move when a wall or a door does.");
  if (/\b(remove|delete|knock|take out|break)\b.*\bwall\b/.test(t)) return no("I cannot take a wall out. I can move it: make one of the rooms beside it bigger.");
  const sized = twoLengths(rest) !== null || oneLength(rest) !== null || (found.length > 0 && /\b(bigger|larger|smaller|wider|longer|deeper|shorter|narrower|increase|reduce|enlarge|expand|extend|shrink|widen)\b/.test(rest));
  if (!sized) { const h = houseChange(t, plan.brief); if (h) return "why" in h ? no(h.why) : { kind: "redraw", brief: h.brief, says: `That needs new plans: ${briefWords(plan.brief, h.brief)}.${plan.edits ? " The new plans start without the walls and doors you moved." : ""}` }; }
  if (!found.length) return no(/\b(house|building|plan|everything)\b/.test(t) ? "Name one room to change, such as: make the living room bigger. The house grows with it when it needs to." : HELP);
  const m = found[0]!;
  if (!m.spots.length) return no(`${isRooms(plan.brief) ? "These rooms have" : plan.brief.houseType === "flats" ? "These flats have" : "This house has"} no ${m.word === "wc" ? "toilet" : m.word}.${EXTRAS.some(([re]) => re.test(m.word)) ? ` You can type: add a ${m.word}.` : ""}`);
  if (m.spots.every((x) => x.r.type === "stair")) return no(STAIRS);
  if (m.spots.length > 1) {
    const label = ({ s, r }: Spot) => roomLabel(s, r), all = m.spots.slice(0, 8);
    return { kind: "choose", says: "Which one?", choices: all.map((x) => ({ label: all.filter((y) => label(y) === label(x)).length > 1 ? `${label(x)}, ${x.s.name.toLowerCase()}` : label(x), text: `[${x.s.level} room ${x.r.id}] ${rest.replace(/#+/g, "").replace(/\s+/g, " ").trim()}` })) };
  }
  if (found.length > 1) {
    // "Make the kitchen and dining bigger": the same change for each, one after the other.
    if (!twoLengths(rest) && !/\b(from|into|between|than|as)\b/.test(rest) && found.every((x) => x.spots.length === 1)) return inTurn(found.map((x) => `${x.word} ${rest.replace(/#+/g, "").replace(/\band\b/g, "").trim()}`), plan);
    return no("One room at a time, please.");
  }
  return sizeChange(t, rest, m.spots[0]!, plan);
}
/** Several requests, one after the other. What worked is kept, and what did not is said. */
function inTurn(parts: string[], plan: Plan): Reply {
  let now = plan, last: Done | null = null;
  const says: string[] = [];
  for (const p of parts) {
    const r = part(p, now);
    if (r.kind !== "done") return last ? { kind: "done", ways: [{ ...last, says: says.join(" ") }], but: r.kind === "no" || r.kind === "choose" ? r.says : r.kind === "redraw" ? r.says : undefined } : r;
    last = r.ways[0]!; now = last.plan; says.push(last.says);
  }
  return { kind: "done", ways: [{ ...last!, says: says.join(" ") }] };
}
/** What to do about what someone typed. */
export function ask(text: string, plan: Plan): Reply {
  if (/^\[\d /.test(text)) return part(text, plan);
  const t = normalise(plan.brief.houseType === "flats" ? whichFlat(text.slice(0, 300)) : text.slice(0, 300));
  if (!t) return no(HELP);
  const parts = t.split(/ ?[;,] ?(?:and |then )?| (?:and )?then |\. /).map((x) => x.trim()).filter(Boolean), both = parts.flatMap((p) => { const h = p.split(/ and /); return h.length > 1 && h.every((x) => /\b(move|swap|open|increase|reduce|extend|widen|bigger|smaller|wider|larger|deeper|longer|shorter|narrower|add|remove)\b/.test(x) || twoLengths(x)) ? h : [p]; });
  // A new room or a shop means new plans, so what can be done on this plan comes first.
  const redraw = (p: string) => houseChange(p, plan.brief) !== null;
  if (both.length > 1 && (!redraw(t) || !both.every(redraw))) return inTurn([...both.filter((p) => !redraw(p)), ...both.filter(redraw)], plan);
  return part(both.length > 1 ? t : both[0]!, plan);
}
/** Things to try, for this house. */
export const examples = (plan: Plan): string[] => { if (isRooms(plan.brief)) return ["Make room 2 bigger", plan.brief.bedrooms < BEDS.selfcontain[1] ? "Add another room" : "Make it 6 rooms", plan.brief.parking < 4 ? "Parking for 4 cars" : "Parking for 2 cars"]; const s = mainBuilding(plan).storeys[0]!; return ["Make the living room bigger", ...(s.rooms.some((r) => r.type === "kitchen") ? ["Kitchen 1 ft wider"] : []), plan.brief.features.includes("study") ? "Remove the study" : "Add a study"]; };
