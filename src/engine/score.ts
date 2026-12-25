/** Measures a finished plan and turns the measurements into a score and plain-language summary. */
import { CIRCULATION, isRooms, OPEN_AIR, isBed, type Plan, type Room, type Storey } from "./model";
import { builtUpArea, clearArea, clearRect, enclosedArea, footprintArea, gapBetween, mainBuilding, covered, wallLength, buildable } from "./geometry";
import { SPEC } from "./rooms";

export interface Metrics {
  builtUp: number; footprint: number; hallShare: number;
  /** Bedrooms and living rooms with windows on two sides. */
  crossVent: string[]; oneSided: string[];
  westBeds: string[]; generatorGap: number | null; wellGap: number | null;
  wetGroups: number; wetRooms: number; sizeGap: number; perimeter: number; living: number; master: number; openGround: number; mechanical: string[]; streetBaths: string[];
}

export const isWest = (bearing: number) => Math.abs(((bearing - 270 + 540) % 360) - 180) <= 50;
const WET = new Set(["bath", "wc", "kitchen", "laundry"]);

export function measure(p: Plan): Metrics {
  const main = mainBuilding(p);
  const rooms: { r: Room; s: Storey }[] = main.storeys.flatMap((s) => s.rooms.map((r) => ({ r, s })));
  const sides = ({ r, s }: { r: Room; s: Storey }) => new Set(s.windows.filter((w) => w.roomId === r.id).map((w) => w.facing));
  // Two flats have the same rooms, so each name says which flat it is in.
  const let1 = isRooms(p.brief);
  const named = ({ r, s }: { r: Room; s: Storey }) => (let1 ? (r.servesRoom ? `${s.rooms.find((q) => q.id === r.servesRoom)!.name}'s ${r.name.toLowerCase()}` : r.name) : p.brief.houseType === "flats" ? `${r.name} ${FLAT[s.level ? 1 : 0]}` : r.name);
  const key = rooms.filter(({ r }) => isBed(r.type) || r.type === "living");
  const crossVent = key.filter((x) => sides(x).size > 1).map(named);
  const oneSided = key.filter((x) => sides(x).size <= 1).map(named);
  const westBeds = key.filter(({ r, s }) => isBed(r.type) && (() => { const f = [...sides({ r, s })]; return f.length > 0 && f.every(isWest); })()).map(named);
  const bedWindows = main.storeys.flatMap((s) => s.windows.filter((w) => isBed(s.rooms.find((r) => r.id === w.roomId)!.type)).map((w) => ({ x: w.at.x, y: w.at.y, w: 0, h: 0 })));
  const siteOf = (k: string) => p.site.filter((i) => i.kind === k).map((i) => i.shape);
  const gen = siteOf("generator")[0], well = siteOf("borehole")[0], dirty = [...siteOf("soakaway"), ...siteOf("septic")];
  const wet = rooms.filter(({ r }) => WET.has(r.type));
  let paired = 0;
  for (const { r, s } of wet) {
    const beside = s.walls.some((w) => w.rooms.includes(r.id) && wallLength(w) > 0.8 && w.rooms.some((id) => id && id !== r.id && WET.has(s.rooms.find((q) => q.id === id)!.type)));
    const stacked = wet.some((o) => o.s !== s && Math.min(o.r.shape.x + o.r.shape.w, r.shape.x + r.shape.w) - Math.max(o.r.shape.x, r.shape.x) > 0.8 && Math.min(o.r.shape.y + o.r.shape.h, r.shape.y + r.shape.h) - Math.max(o.r.shape.y, r.shape.y) > 0.8);
    if (beside || stacked) paired++;
  }
  let sizeGap = 0;
  for (const { r, s } of rooms) {
    if (OPEN_AIR.has(r.type) || CIRCULATION.has(r.type)) continue;
    const a = clearArea(s, r), sp = SPEC[r.type], c = clearRect(s, r), aspect = Math.max(c.w, c.h) / Math.min(c.w, c.h);
    const weight = r.type === "living" || isBed(r.type) ? 1.4 : 0.6;
    sizeGap += weight * (a < sp.pref ? (sp.pref - a) / sp.pref : (a - sp.pref) / sp.pref * 0.55);
    if (weight > 1 && aspect > 1.35) sizeGap += (aspect - 1.35) * 1.2;
  }
  const halls = rooms.filter(({ r }) => r.type === "hall").reduce((t, { r, s }) => t + clearArea(s, r), 0);
  const enclosed = main.storeys.reduce((t, s) => t + enclosedArea(s), 0);
  // Outside wall per square metre: a fair stand-in for how costly the shape is.
  const wallRun = main.storeys.reduce((t, s) => t + s.walls.filter((w) => w.exterior).reduce((u, w) => u + wallLength(w), 0), 0);
  const area = (t: string) => { const x = rooms.find(({ r }) => r.type === t); return x ? clearArea(x.s, x.r) : 0; };
  const mechanical = rooms.filter(({ r, s }) => (r.type === "bath" || r.type === "wc") && !s.windows.some((w) => w.roomId === r.id)).map(named);
  // Bathroom windows on the street elevation are private enough at high level, but few people want them there.
  const streetBaths = rooms.filter(({ r, s }) => r.type === "bath" && s.windows.some((w) => w.roomId === r.id && w.facing === p.frontBearing)).map(named);
  return {
    streetBaths, builtUp: builtUpArea(p), footprint: footprintArea(p), hallShare: halls / enclosed, crossVent, oneSided, westBeds,
    generatorGap: gen ? Math.min(...bedWindows.map((w) => gapBetween(gen, w))) : null,
    wellGap: well && dirty.length ? Math.min(...dirty.map((d) => gapBetween(well, d))) : null,
    wetGroups: paired, wetRooms: wet.length, sizeGap, perimeter: wallRun / enclosed, living: area("living"), master: let1 ? Math.min(...rooms.filter(({ r }) => isBed(r.type)).map(({ r, s }) => clearArea(s, r))) : area("master"),
    openGround: p.plot.width * p.plot.depth - footprintArea(p), mechanical,
  };
}

export function scoreOf(m: Metrics, p: Plan): number {
  let s = 100;
  s -= m.sizeGap * 5;
  s -= Math.max(0, m.hallShare - 0.08) * 130;
  s -= Math.max(0, m.perimeter - 0.36) * 60;
  s -= (m.oneSided.length / Math.max(1, m.oneSided.length + m.crossVent.length)) * 12;
  if (p.brief.northKnown) s -= m.westBeds.length * 4;
  s -= (1 - m.wetGroups / Math.max(1, m.wetRooms)) * 8;
  s -= m.mechanical.length * 4;
  s -= m.streetBaths.length * 1.5;
  if (m.generatorGap !== null) s -= Math.max(0, 6 - m.generatorGap) * 1.2;
  // A house that swallows the plot leaves no room for water, drainage or later extension.
  const zone = buildable(p);
  s -= Math.max(0, m.footprint / (zone.w * zone.h) - 0.7) * 15;
  // An unasked-for upstairs lounge is useful but costs money.
  if (mainBuilding(p).storeys.some((x) => covered(x).some((r) => r.name === "Upstairs lounge"))) s -= 2;
  return Math.round(s * 10) / 10;
}

const FLAT = ["downstairs", "upstairs"] as const;
/** "Bedroom 2 in both flats", rather than the same room twice. */
const once = (a: string[]) => { const [only] = a.length > 1 ? together(a) : []; return only ? [only] : inFlats(a); };
/** "Rooms 1, 2 and 3", rather than the word three times. The same for "the toilets of rooms 1, 2 and 3". */
const together = (a: string[]) => {
  const q = a.map((n) => /^Room (\d)(?:'s (.+))?$/.exec(n)), kind = q[0]?.[2];
  if (q.some((x) => !x || x[2] !== kind)) return [];
  const n = q.map((x) => x![1]!), which = `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
  return [kind ? `The ${kind}s of rooms ${which}` : `Rooms ${which}`];
};
const inFlats = (a: string[]) => a.flatMap((n) => { const [down, over] = FLAT, base = n.replace(/ (downstairs|upstairs)$/, ""); return base === n || !(a.includes(`${base} ${down}`) && a.includes(`${base} ${over}`)) ? [n] : n.endsWith(down) ? [`${base} in both flats`] : []; });
/** Names in a sentence: "a, b and c". */
export const list = (names: string[]) => { const a = once(names); return a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`; };
/** "Bedroom 3 in both flats" is one thing: it has, they have. */
export const many = (names: string[]) => names.length > 1 && (together(names).length > 0 || once(names).length > 1);
const sq = (n: number) => `${Math.round(n)} m²`;

/** Give each option a best feature and a compromise that set it apart from the other options. */
export function describe(items: { plan: Plan; m: Metrics }[]) {
  const usedBest = new Set<string>(), usedWorst = new Set<string>();
  const rank = (get: (m: Metrics) => number, me: Metrics, low: boolean) => {
    const v = items.map((i) => get(i.m));
    const best = low ? Math.min(...v) : Math.max(...v), worst = low ? Math.max(...v) : Math.min(...v);
    return best === worst ? 0 : low ? (worst - get(me)) / (worst - best) : (get(me) - worst) / (best - worst);
  };
  // Halls that differ by less than a point and a half print as the same share, so neither is "little" or "more".
  const halls = items.map((i) => i.m.hallShare), hallsDiffer = Math.max(...halls) - Math.min(...halls) >= 0.015;
  /** Weight for "the largest" or "the smallest": only when it is true by a margin someone would notice. */
  const most = (get: (m: Metrics) => number, me: Metrics, low: boolean, weight: number) => {
    const rest = items.filter((i) => i.m !== me).map((i) => get(i.m)), x = get(me);
    if (!rest.length) return -9;
    return (low ? x <= Math.min(...rest) * 0.97 : x >= Math.max(...rest) * 1.03) ? weight : -9;
  };
  for (const { plan, m } of items) {
    const k = plan.concept.key;
    const total = m.crossVent.length + m.oneSided.length;
    const rooms = isRooms(plan.brief), first = mainBuilding(plan).storeys[0]!;
    const good: [string, number, string][] = rooms ? [
      ["air", m.oneSided.length ? (m.crossVent.length > total / 2 ? 0.6 : 0) : 1.6, m.oneSided.length ? `${m.crossVent.length} of the ${total} rooms get air from two sides.` : "Every room gets air from the front and the back."],
      ["yard", k === "yard" ? 1.5 : 0, "Every door opens onto one yard, so people can see who comes in."],
      ["road", k === "street" ? 1.5 : 0, "Every room is a few steps from the gate."],
      ["cost", most((x) => x.builtUp, m, true, 1.1), `The smallest of these options to build, at ${sq(m.builtUp)}.`],
      ["ground", most((x) => x.openGround, m, false, 1), `Leaves the most open ground of these options: ${sq(m.openGround)}.`],
      ["size", most((x) => x.master, m, false, 0.95), `The largest rooms of these options, at least ${sq(m.master)} each.`],
      ["pipes", 0.3, "Kitchens and bathrooms stand back to back, so two rooms share one run of pipes."],
    ] : [
      ["court", k === "court" ? 1.6 : 0, `A garden court of about ${sq(plan.buildings[0]!.storeys[0]!.rooms.filter((r) => r.type === "court").reduce((t, r) => t + r.shape.w * r.shape.h, 0))} that brings air and light into the middle of the house.`],
      ["quiet", k === "two-blocks" ? 1.6 : 0, "The bedroom block stands apart from the living rooms, so noise and visitors stay at the front."],
      ["air", (m.crossVent.length / total) * 0.9 + rank((x) => x.crossVent.length, m, false) * 0.4 + (k === "long" ? 0.4 : 0), m.oneSided.length ? `${m.crossVent.length} of the ${total} main rooms get air from two sides.` : "Every bedroom and the living room get air from two sides."],
      ["cost", most((x) => x.builtUp, m, true, 1.1), `The smallest of these options to build, at ${sq(m.builtUp)}.`],
      ["hall", hallsDiffer ? rank((x) => x.hallShare, m, true) * 0.95 : 0, `Very little space goes on halls: ${Math.round(m.hallShare * 100)}% of the floor area.`],
      ["living", most((x) => x.living, m, false, 0.9), `The largest living room of these options, at ${sq(m.living)}.`],
      ["master", rank((x) => x.master, m, false) * 0.7, `A generous master bedroom of ${sq(m.master)}.`],
    ];
    const bad: [string, number, string][] = rooms ? [
      ["fan", m.mechanical.length ? 1.6 : 0, `${list(m.mechanical)} ${many(m.mechanical) ? "have" : "has"} no window, so each one needs an extractor fan.`],
      ["west", m.westBeds.length && plan.brief.northKnown ? 1.5 : 0, `${list(m.westBeds)} ${many(m.westBeds) ? "face" : "faces"} the hot west sun, so shade the windows with deep hoods, fins or trees.`],
      ["gen", m.generatorGap !== null && m.generatorGap < 5 ? 1.3 : 0, `The generator is only ${m.generatorGap?.toFixed(1)} m from a window, so it needs a soundproof housing.`],
      ["facing", k === "yard" ? 1.25 : 0, "The front doors look at each other, so people have less privacy."],
      ["cost", most((x) => x.builtUp, m, false, 1.15), `The largest of these options at ${sq(m.builtUp)}, so it will cost the most to build.`],
      ["oneside", m.oneSided.length ? 1.1 : 0, `${list(m.oneSided)} ${many(m.oneSided) ? "have" : "has"} windows on one side only, so air moves less.`],
      ["passing", 0.8, k === "street" ? "Every front window looks at the road, so people need curtains." : `To reach Room ${first.rooms.filter((r) => isBed(r.type)).length} you walk past the other doors and windows.`],
    ] : [
      ["west", m.westBeds.length && plan.brief.northKnown ? 1.5 : 0, `${list(m.westBeds)} ${many(m.westBeds) ? "face" : "faces"} the hot west sun, so shade the windows with deep hoods, fins or trees.`],
      ["gen", m.generatorGap !== null && m.generatorGap < 5 ? 1.3 : 0, `The generator is only ${m.generatorGap?.toFixed(1)} m from a bedroom window, so it needs a soundproof housing.`],
      ["fan", m.mechanical.length ? 1.2 : 0, `${list(m.mechanical)} ${many(m.mechanical) ? "have" : "has"} no window, so an extractor fan is needed.`],
      ["oneside", m.oneSided.length ? 0.6 + m.oneSided.length * 0.18 : 0, `${list(m.oneSided)} ${many(m.oneSided) ? "have" : "has"} windows on one side only, so air moves less.`],
      ["street", m.streetBaths.length ? 1 : 0, `${m.streetBaths.length > 1 ? `${m.streetBaths.length} bathrooms have` : "One bathroom has"} a high window facing the road.`],
      ["cost", most((x) => x.builtUp, m, false, 1.15), `The largest of these options at ${sq(m.builtUp)}, so it will cost the most to build.`],
      ["walls", k === "court" || k === "two-blocks" ? 0.95 : 0, "More outside walls and more roof edges than a plain box, so each square metre costs more."],
      ["hall", (hallsDiffer ? rank((x) => x.hallShare, m, false) * 0.9 : 0) + (m.hallShare > 0.12 ? 0.3 : 0), `More hall to build and clean: ${Math.round(m.hallShare * 100)}% of the floor area.`],
      ["small", m.master < 14 ? rank((x) => x.master, m, true) * 0.6 : -9, `The master bedroom is on the small side at ${sq(m.master)}.`],
      ["yard", most((x) => x.openGround, m, true, 0.5), `Leaves the least open ground of these options: ${sq(m.openGround)}.`],
      ["stairs", plan.brief.houseType === "duplex" && !plan.buildings[0]!.storeys[0]!.rooms.some((r) => r.type === "bedroom" || r.type === "master") ? 0.8 : -9, "Every bedroom is upstairs, so there is none for someone who cannot climb."],
      ["living", 0.1, `The living room is ${sq(m.living)}. Check that your furniture fits.`],
    ];
    const pick = (l: [string, number, string][], used: Set<string>) => {
      const s = [...l].sort((a, b) => b[1] - (used.has(b[0]) ? 0.6 : 0) - a[1] + (used.has(a[0]) ? 0.6 : 0))[0]!;
      used.add(s[0]);
      return s;
    };
    const g = pick(good, usedBest);
    plan.bestFeature = g[2];
    plan.compromise = pick(bad.filter((b) => !(b[0] === "hall" && g[0] === "hall")), usedWorst)[2];
  }
}
