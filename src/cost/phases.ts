/** The same rough cost, in the order the house goes up. For people who build a stage at a time. */
import { isRooms, type Plan } from "@/engine/model";
import { naira, round, type Estimate, type Line, type Money } from "./estimate";
import { PRICES, type PriceKey } from "./prices";
import { upstairsShare } from "./quantities";

export type PhaseKey = "first" | "foundation" | "walls" | "upper" | "roof" | "close" | "services" | "finish" | "compound";
export interface Phase extends Money {
  key: PhaseKey; name: string;
  /** How the name reads inside a sentence. */
  noun: string;
  /** What is standing when this stage is done. */
  ends: string;
  lines: Line[];
  /** The builder's costs and the money for surprises that belong to this stage. Included in low and high. */
  extra: Money;
  /** This stage and all before it. */
  soFar: Money;
  /** At least half of the money rests on prices we could not verify. */
  unsure: boolean;
}

/** The usual order. The fence, gate and borehole can also come first: see `firstJobs`. */
const ORDER: Record<PriceKey, PhaseKey> = {
  ground: "foundation",
  wallOuter: "walls", wallInner: "walls", frame1: "walls", frame2: "walls", upperFloor: "walls", stair: "walls",
  roofTimber: "roof", roofCover: "roof", roofEdges: "roof",
  windows: "close", windowBars: "close", doorsOuter: "close", shutter: "close",
  plumbing: "services", electrical: "services", plaster: "services", septic: "services", borehole: "services", tank: "services",
  screed: "finish", floorTiles: "finish", wallTiles: "finish", ceilings: "finish", paintInner: "finish", paintOuter: "finish", doorsInner: "finish", kitchen: "finish", wardrobes: "finish",
  paving: "compound", fence: "compound", gate: "compound", gatehouse: "compound", outdoorKitchen: "compound",
};
const FIRST: PriceKey[] = ["fence", "gate", "borehole"];
const KEYS: PhaseKey[] = ["first", "foundation", "walls", "upper", "roof", "close", "services", "finish", "compound"];

const sum = (xs: Money[]): Money => xs.reduce<Money>((t, x) => ({ low: t.low + x.low, high: t.high + x.high }), { low: 0, high: 0 });
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** The jobs in this plan that some people do before the foundation, as words: "fence and borehole". Empty when there are none. */
export const firstJobs = (e: Estimate): string => {
  const has = (k: PriceKey) => e.stages.some((s) => s.lines.some((l) => l.key === k));
  return list([...(has("fence") ? ["fence"] : []), ...(has("borehole") ? ["borehole"] : [])]);
};

export function phases(p: Plan, e: Estimate): Phase[] {
  const up = upstairsShare(p), k = PRICES[e.choices.run === "builder" ? "builder" : "own"], safe = PRICES.contingency;
  const lines = e.stages.flatMap((s) => s.lines), first = firstJobs(e), duplex = lines.some((l) => l.key === "upperFloor");
  const put = lines.flatMap((l): { at: PhaseKey; line: Line }[] => {
    if (e.choices.firstJobs && FIRST.includes(l.key)) return [{ at: "first", line: l }];
    const part = up[l.key] ?? 0, cut = (f: number): Line => ({ ...l, qty: l.qty * f, low: l.low * f, high: l.high * f });
    return part > 0 ? [{ at: "walls", line: cut(1 - part) }, { at: "upper", line: cut(part) }] : [{ at: ORDER[l.key], line: l }];
  });
  const words = (at: PhaseKey, own: Line[]): Pick<Phase, "name" | "noun" | "ends"> => {
    switch (at) {
      case "first": return { name: first.charAt(0).toUpperCase() + first.slice(1), noun: `the ${first}`, ends: list([...(first.includes("fence") ? ["The land is closed off"] : []), ...(first.includes("borehole") ? [first.includes("fence") ? "there is water for the work" : "There is water for the work"] : [])]) };
      // "Groundwork", because the PDF prints this name and must never sound like structural work.
      case "foundation": return { name: "Groundwork", noun: "the groundwork", ends: "The foundation is done, up to floor level. A soil test can change this a lot" };
      case "walls": return duplex ? { name: "Walls up to decking", noun: "the decking", ends: "The upper floor and the stairs are in" } : { name: "Walls", noun: "the walls", ends: "Walls are up to roof height" };
      case "upper": return { name: "Upstairs walls", noun: "the upstairs walls", ends: "Walls are up to roof height" };
      case "roof": return { name: "Roof", noun: "the roof", ends: "Rain stays off the rooms" };
      case "close": return { name: "Windows and doors", noun: "the windows and doors", ends: `You can lock the ${isRooms(p.brief) ? "rooms" : "house"}` };
      case "services": return { name: "Pipes, wiring and plaster", noun: "the plaster", ends: "Water and light are run in, and the walls are smooth" };
      case "finish": return { name: "Floors and fittings", noun: "the fittings", ends: "The rooms are tiled, painted and fitted" };
      case "compound": { const what = list(own.map((l) => ({ paving: "paving", fence: "fence", gate: "gate", gatehouse: "gatehouse", outdoorKitchen: "outdoor kitchen" } as Partial<Record<PriceKey, string>>)[l.key] ?? l.label.toLowerCase())); return { name: "The compound", noun: "the compound", ends: `${what.charAt(0).toUpperCase()}${what.slice(1)} ${own.length > 1 ? "are" : "is"} done` }; }
    }
  };
  let soFar: Money = { low: 0, high: 0 };
  return KEYS.flatMap((key): Phase[] => {
    const own = put.filter((x) => x.at === key).map((x) => x.line);
    if (!own.length) return [];
    const works = sum(own), all = { low: works.low * (1 + k.low) * (1 + safe.low), high: works.high * (1 + k.high) * (1 + safe.high) };
    soFar = sum([soFar, all]);
    const weak = sum(own.filter((l) => l.status === "unverified"));
    return [{ key, ...words(key, own), lines: own, ...all, extra: { low: all.low - works.low, high: all.high - works.high }, soFar, unsure: weak.low + weak.high >= (works.low + works.high) / 2 }];
  });
}

export type Reach = "yes" | "maybe" | "no";
export interface MoneyReach {
  /** One for each stage. "yes" even at the higher prices, "maybe" only at the lower ones. */
  stages: { reach: Reach; filled: number }[];
  /** The last stage the money finishes, and the last it might finish. -1 for none. */
  sure: number; might: number;
  /** What is missing to finish the next stage at the higher prices. 0 when everything is covered. */
  short: number;
}
/**
 * How far a sum goes. "Enough" always means enough at the higher prices, because running out halfway costs the most.
 * It compares with the rounded figures on screen: a stage shown as "to ₦20m" is covered by ₦20m.
 */
export function reach(ps: Phase[], money: number): MoneyReach {
  const stages = ps.map((p) => ({
    reach: (money >= round(p.soFar.high) ? "yes" : money >= round(p.soFar.low) ? "maybe" : "no") as Reach,
    filled: money >= round(p.soFar.high) ? 1 : Math.min(1, Math.max(0, (money - (p.soFar.high - p.high)) / p.high)),
  }));
  const last = (ok: (r: Reach) => boolean) => stages.reduce((at, s, i) => (ok(s.reach) ? i : at), -1);
  const sure = last((r) => r === "yes"), next = ps[sure + 1];
  return { stages, sure, might: last((r) => r !== "no"), short: next ? round(next.soFar.high) - money : 0 };
}

/** An amount someone typed, kept as they typed it: ₦12.5m, not ₦13m. */
export const typedNaira = (n: number) => (n >= 1e9 ? `₦${+(n / 1e9).toFixed(3)}bn` : n >= 1e6 ? `₦${+(n / 1e6).toFixed(3)}m` : `₦${Math.round(n).toLocaleString("en-GB")}`);
/** Money still to find is rounded up, so nobody saves a little too little. */
const atLeast = (n: number) => { const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return naira(Math.ceil(n / s) * s); };

/** The answer in words. The first line is what is safe to count on. */
export function reachText(ps: Phase[], money: number): { main: string; rest: string[] } {
  const r = reach(ps, money), m = typedNaira(money), next = ps[r.sure + 1];
  if (!next) return { main: `${m} should finish every stage.`, rest: ["Prices can still rise while you build, so keep what is left for that."] };
  const main = r.sure < 0 ? `${m} ${r.might < 0 ? "will not" : "may not"} finish the first stage, ${next.noun}.` : `${m} should finish ${ps[r.sure]!.noun}.`;
  return { main, rest: [
    ...(r.might > r.sure ? [r.might === 0 ? "At our lower prices it could." : r.might === ps.length - 1 ? "At our lower prices it could finish everything." : `At our lower prices it could reach the end of ${ps[r.might]!.noun}.`] : []),
    `To be safe for ${next.noun}${r.sure < 0 ? "" : " too"}, have ${atLeast(r.short)} more.`,
  ] };
}

/**
 * Reads the money box. People type millions ("20", "12.5") or the whole sum ("20,000,000"), so anything from 10,000 up is taken as naira.
 * null means we cannot tell.
 */
export function readMoney(text: string): number | null {
  const t = text.replace(/[₦\s]/g, "").replace(/^n/i, "").toLowerCase(), m = /^(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?(m|million|bn|billion|k)?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  const n = Number(`${(m[1] ?? "0").replaceAll(",", "")}${m[2] ?? ""}`), unit = m[3];
  const v = unit ? n * (unit === "k" ? 1e3 : unit.startsWith("m") ? 1e6 : 1e9) : n >= 1e4 ? n : n * 1e6;
  return v > 0 && v < 1e11 ? Math.round(v) : null;
}
