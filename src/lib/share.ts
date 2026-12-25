/**
 * A brief as a short code for links: 1_50x100ft_b_0_lagos_b3_1_2_5
 * The engine always gives the same plans for the same brief, so the link only needs the brief.
 */
import { BEDS, FEATURES, FT, isRooms, ROOMS_FEATURES, type Brief, type DoorMove, type Feature, type Move } from "@/engine/model";
import { isChoice, SIZED_ROOMS } from "@/engine/sizes";
import { cornersOf, isSquare } from "@/engine/plot";
import { MOVED_STATES, STATE_OPTIONS } from "@/rules";

/** Raise this when a change to the engine changes the plans, and say below whose plans changed, so only their old links warn people. */
export const ENGINE_VERSION = 4;
const CHANGED: Record<number, (b: Brief) => boolean> = {
  2: (b) => b.features.includes("septic"), // septic tanks and soakaways keep their distance
  3: (b) => b.ruleSet.startsWith("ekiti"), // bathroom and store sizes from regulation 35
  4: (b) => !!b.ruleOverrides && Math.min(b.ruleOverrides.setbacks.left, b.ruleOverrides.setbacks.right) < 0.5, // no windows in a wall on the boundary
};
const outOfDate = (version: string, b: Brief) => { const v = /^\d{1,3}$/.test(version) ? Number(version) : 0; return v < 1 || v > ENGINE_VERSION || Object.entries(CHANGED).some(([at, touches]) => v < Number(at) && touches(b)); };

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;
const slug = (v: string) => v.replace(":", "-").replace(/ /g, "+");
const ROADS = { t: "top", r: "right", b: "bottom", l: "left" } as const;
export const toUnit = (metres: number, unit: "ft" | "m") => round(unit === "ft" ? metres / FT : metres);
export const fromUnit = (n: number, unit: "ft" | "m") => round(n) * (unit === "ft" ? FT : 1);

/** Sizes in a fixed order, and only for rooms this house has. */
function tidySizes(b: Brief): Brief["roomSizes"] {
  const e = SIZED_ROOMS.filter((r) => b.roomSizes?.[r] && (r !== "bedroom" || b.bedrooms > 1)).map((r) => [r, b.roomSizes![r]]);
  return e.length ? (Object.fromEntries(e) as Brief["roomSizes"]) : undefined;
}

/** Lengths as typed. Four sides that make a plain rectangle are a plain rectangle, so both ways of typing it give the same link. */
function tidyPlot(p: Brief["plot"]): Brief["plot"] {
  const u = p.unit, at = (n: number) => fromUnit(toUnit(n, u), u), size = { width: at(p.width), depth: at(p.depth), unit: u };
  if (p.kind === "rect") return { ...p, ...size };
  const { back, right, corner } = p.sides, q = { kind: "quad" as const, ...size, sides: { back: at(back), right: at(right), corner: typeof corner === "number" ? at(corner) : corner } };
  return isSquare(q) ? { kind: "rect", ...size } : q;
}

/** Same brief, same bytes: sizes rounded to the unit typed in, features in a fixed order. */
export function normalise(b: Brief): Brief {
  // Rooms to let have one bathroom each and sizes of our own, and nothing in them belongs to one family.
  const rooms = isRooms(b), max = rooms ? 0 : b.bedrooms, { attached, ...rest } = b;
  return {
    ...rest, ...(attached && !rooms ? { attached } : {}), plot: tidyPlot(b.plot),
    north: b.northKnown ? ((Math.round(b.north) % 360) + 360) % 360 : 0, ensuites: Math.min(b.ensuites, max),
    features: FEATURES.filter((f) => b.features.includes(f) && (!rooms || ROOMS_FEATURES.has(f))), roomSizes: rooms ? undefined : tidySizes(b),
  };
}

/** 50x100ft, or 50x100x48x96lft for road, left, back and right with a square front left corner. An x and a length in place of the l: from corner to corner. */
function plotCode(p: Brief["plot"]): string {
  const n = (v: number) => toUnit(v, p.unit), two = `${n(p.width)}x${n(p.depth)}`;
  if (p.kind === "rect") return `${two}${p.unit}`;
  const { back, right, corner } = p.sides;
  return `${two}x${n(back)}x${n(right)}${typeof corner === "number" ? `x${n(corner)}` : corner[0]}${p.unit}`;
}
function readPlot(code: string): Brief["plot"] | null {
  const q = /^([\d.]+(?:x[\d.]+){1,4})([lr]?)(ft|m)$/.exec(code), all = q?.[1]!.split("x") ?? [];
  if (!q || all.some((v) => !/^\d{1,4}(\.\d{1,2})?$/.test(v)) || all.length !== 2 && all.length !== (q[2] ? 4 : 5) || (all.length === 2 && q[2])) return null;
  const unit = q[3] as "ft" | "m", [width, depth, back, right, across] = all.map((v) => fromUnit(Number(v), unit)) as [number, number, number, number, number];
  if (width < 4 || width > 200 || depth < 6 || depth > 300) return null;
  if (all.length === 2) return { kind: "rect", width, depth, unit };
  if (back < 2 || back > 300 || right < 4 || right > 300 || across > 500) return null;
  const p = { kind: "quad" as const, width, depth, unit, sides: { back, right, corner: q[2] === "l" ? "left" as const : q[2] === "r" ? "right" as const : across } };
  return cornersOf(p) ? p : null;
}

export function encodeBrief(input: Brief): string {
  const b = normalise(input);
  const bits = FEATURES.reduce((n, f, i) => (b.features.includes(f) ? n | (1 << i) : n), 0);
  const o = b.ruleOverrides;
  return [
    ENGINE_VERSION, plotCode(b.plot), b.roadSide[0], b.northKnown ? b.north : "n", slug(b.ruleSet),
    `${b.houseType[0]}${b.bedrooms}`, b.ensuites, b.parking, bits.toString(36),
    ...(o ? [[o.setbacks.front, o.setbacks.rear, o.setbacks.left, o.setbacks.right, round(o.maxCoverage * 100, 1)].join("x")] : []),
    ...(b.attached ? [`w-${{ left: "l", right: "r", both: "lr" }[b.attached]}`] : []),
    // Sizes asked for, one letter a room: r-l16x18-m14x16
    ...(b.roomSizes ? [["r", ...SIZED_ROOMS.filter((r) => b.roomSizes![r]).map((r) => r[0] + b.roomSizes![r]!.join("x"))].join("-")] : []),
  ].join("_");
}

export interface Decoded { brief: Brief; olderEngine: boolean }

/** Null for anything that is not a sensible brief. Links come from strangers, so every field is checked. */
export function decodeBrief(code: string): Decoded | null {
  const p = code.split("_"), roomSizes: NonNullable<Brief["roomSizes"]> = {};
  if (p.length > 9 && p[p.length - 1]!.startsWith("r-")) for (const t of p.pop()!.slice(2).split("-")) {
    const q = /^([lkmb])(\d{1,2})x(\d{1,2})$/.exec(t), room = SIZED_ROOMS.find((r) => r[0] === q?.[1]);
    if (!q || !room || roomSizes[room] || !isChoice(room, Number(q[2]), Number(q[3]))) return null;
    roomSizes[room] = [Number(q[2]), Number(q[3])];
  }
  // The side with a neighbour's wall: w-l, w-r or w-lr
  const wall = p.length > 9 && /^w-(l|r|lr)$/.exec(p[p.length - 1]!)?.[1];
  if (wall) p.pop();
  if (p.length < 9 || p.length > 10) return null;
  const plot = readPlot(p[1]!);
  const house = /^([bdfs])([1-8])$/.exec(p[5]!), road = ROADS[p[2] as keyof typeof ROADS];
  // A state that has since got its own rules opens with those, and says the plan may have changed.
  const moved = Object.entries(MOVED_STATES).find(([old]) => slug(old) === p[4])?.[1];
  const state = STATE_OPTIONS.find((s) => (moved ? s.value === moved : slug(s.value) === p[4]));
  if (!plot || !house || !road || !state || !/^(n|\d{1,3})$/.test(p[3]!) || !/^[0-5]$/.test(p[6]!) || !/^[0-4]$/.test(p[7]!) || !/^[0-9a-z]{1,4}$/.test(p[8]!)) return null;
  // A shared wall needs a boundary that is square to the road. Flats have no layout with a blank side yet.
  if (wall && (plot.kind === "quad" || house[1] === "f" || house[1] === "s")) return null;
  const bits = parseInt(p[8]!, 36), north = p[3] === "n" ? 0 : Number(p[3]);
  if (bits >= 2 ** FEATURES.length || north > 359) return null;
  const houseType = ({ b: "bungalow", d: "duplex", f: "flats", s: "selfcontain" } as const)[house[1] as "b" | "d" | "f" | "s"], bedrooms = Number(house[2]);
  if (bedrooms < BEDS[houseType][0] || bedrooms > BEDS[houseType][1]) return null;
  let ruleOverrides: Brief["ruleOverrides"];
  if (p[9]) {
    const n = p[9].split("x").map(Number);
    if (n.length !== 5 || n.some((v) => !Number.isFinite(v) || v < 0) || n.slice(0, 4).some((v) => v > 30) || n[4]! < 5 || n[4]! > 100) return null;
    ruleOverrides = { setbacks: { front: n[0]!, rear: n[1]!, left: n[2]!, right: n[3]! }, maxCoverage: n[4]! / 100 };
  }
  const brief: Brief = {
    plot, roadSide: road, north, northKnown: p[3] !== "n", ruleSet: state.value, ...(ruleOverrides ? { ruleOverrides } : {}),
    houseType, bedrooms, ensuites: Math.min(Number(p[6]), bedrooms), parking: Number(p[7]), features: FEATURES.filter((_, i) => bits & (1 << i)) as Feature[],
    ...(wall ? { attached: ({ l: "left", r: "right", lr: "both" } as const)[wall as "l" | "r" | "lr"] } : {}), ...(Object.keys(roomSizes).length ? { roomSizes } : {}),
  };
  if (isRooms(brief) && (Object.keys(roomSizes).length || brief.ensuites || brief.features.some((f) => !ROOMS_FEATURES.has(f)))) return null;
  return { brief, olderEngine: outOfDate(p[0]!, brief) || (!!moved && !ruleOverrides) };
}

/** Walls moved by hand, one after the other: 0.kitchen.r.30_1.bed2.f.-15 is floor, room, side and centimetres. */
export const encodeMoves = (moves: Move[]) => moves.map((m) => `${m.level}.${m.room}.${m.side[0]}.${m.by}`).join("_");
const WALL_SIDES = { l: "left", r: "right", f: "front", b: "back" } as const;
/** Null when any part is not a move. Whether the walls can really go there is for the engine to say. */
export function decodeMoves(code: string): Move[] | null {
  const parts = code.split("_");
  if (parts.length > 200) return null;
  const out: Move[] = [];
  for (const p of parts) {
    const q = /^([0-3])\.([a-zA-Z0-9-]{1,30})\.([lrfb])\.(-?\d{1,4})$/.exec(p), by = Number(q?.[4]);
    if (!q || !by || Math.abs(by) > 2000) return null;
    out.push({ level: Number(q[1]), room: q[2]!, side: WALL_SIDES[q[3] as keyof typeof WALL_SIDES], by });
  }
  return out;
}

/** Doors placed by hand: 0.hall-bed2.r.145.sa is floor, the two rooms, side, centimetres, then hinge at the start or end, and which room it opens into. */
export const encodeDoors = (doors: DoorMove[]) => doors.map((d) => `${d.level}.${d.door.replace(/^d-/, "")}.${d.side[0]}.${d.at}.${d.hinge?.[0] ?? "n"}${d.into === null ? "n" : "ab"[d.into]}`).join("_");
export function decodeDoors(code: string): DoorMove[] | null {
  const parts = code.split("_"), out: DoorMove[] = [];
  if (parts.length > 80) return null;
  for (const p of parts) {
    const q = /^([0-3])\.([a-zA-Z0-9-]{3,60})\.([lrfb])\.(\d{1,4})\.([sen])([abn])$/.exec(p), at = Number(q?.[4]);
    if (!q || at > 6000) return null;
    out.push({ level: Number(q[1]), door: `d-${q[2]}`, side: WALL_SIDES[q[3] as keyof typeof WALL_SIDES], at, hinge: q[5] === "s" ? "start" : q[5] === "e" ? "end" : null, into: q[6] === "a" ? 0 : q[6] === "b" ? 1 : null });
  }
  return new Set(out.map((d) => `${d.level} ${d.door}`)).size === out.length ? out : null;
}

/** What people changed by hand on a plan. */
export interface Changes { moves: Move[]; doors?: DoorMove[] }
export const planHash = (brief: Brief, concept?: string, by?: Changes) => `#plan=${encodeBrief(brief)}${concept ? `&o=${concept}` : ""}${concept && by?.moves.length ? `&m=${encodeMoves(by.moves)}` : ""}${concept && by?.doors?.length ? `&d=${encodeDoors(by.doors)}` : ""}`;
export const shareUrl = (origin: string, brief: Brief, concept?: string, by?: Changes) => `${origin}/design/${planHash(brief, concept, by)}`;
