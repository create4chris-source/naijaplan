/** A rough building cost for a plan: what it needs, times published prices, always as a range. */
import { builtUpArea } from "@/engine/geometry";
import type { Plan } from "@/engine/model";
import { FINISHES, placeOf, PRICES, PRICE_KEYS, STAGE_INFO, type Finish, type Price, type PriceKey, type StageKey } from "./prices";
import { quantities } from "./quantities";

export interface Choices {
  finish: Finish;
  /** null: use what is usual for the place. */
  ground: "firm" | "wet" | null;
  run: "builder" | "own";
  fence: boolean;
  /** Fence, gate and borehole before the foundation. Moves money between stages and never changes the total. */
  firstJobs: boolean;
  /** Raise or lower every price, in percent. */
  adjust: number;
}
export const DEFAULTS: Choices = { finish: "standard", ground: null, run: "builder", fence: true, firstJobs: false, adjust: 0 };
export const ADJUST = { min: -30, max: 100, step: 5 };

export interface Money { low: number; high: number }
export interface Line extends Money { key: PriceKey; label: string; qty: number; unit: Price["unit"]; rate: Money; status: Price["status"]; counted?: string }
export interface Stage extends Money { key: StageKey; name: string; lines: Line[] }
export interface Estimate {
  choices: Choices; place: string; priced: string; ground: "firm" | "wet";
  stages: Stage[]; works: Money; running: Money; contingency: Money; total: Money;
  /** The buildings and the compound, each with its share of the builder's costs and the money kept aside. */
  house: Money; compound: Money; perM2: Money; fees: Money;
}

const add = (xs: Money[]): Money => xs.reduce<Money>((t, x) => ({ low: t.low + x.low, high: t.high + x.high }), { low: 0, high: 0 });
const times = (m: Money, low: number, high = low): Money => ({ low: m.low * low, high: m.high * high });

/** On the Island side much of the land is sand-filled, so start from the dearer ground. */
export const usualGround = (ruleSet: string) => (ruleSet === "lagos-vi" ? "wet" : "firm");

export function estimate(p: Plan, c: Choices): Estimate {
  const q = quantities(p, c.fence), place = placeOf(p.brief.ruleSet), ground = c.ground ?? usualGround(p.brief.ruleSet);
  const move = place.factor * (1 + c.adjust / 100);
  const lines = PRICE_KEYS.flatMap((key): (Line & { stage: StageKey })[] => {
    const it = PRICES.items[key], [lo, hi] = it.rate[c.finish], wet = key === "ground" && ground === "wet" ? PRICES.wetGround : { low: 1, high: 1 };
    const rate = { low: lo * move * wet.low, high: hi * move * wet.high };
    return q[key] > 0 && hi > 0 ? [{ key, stage: it.stage, label: it.label, qty: q[key], unit: it.unit, rate, status: it.status, counted: it.counted, ...times(rate, q[key]) }] : [];
  });
  const stages = STAGE_INFO.map(({ key, name }) => {
    const mine = lines.filter((l) => l.stage === key);
    return { key, name: key === "walls" && !q.upperFloor ? "Walls" : name, lines: mine, ...add(mine) };
  }).filter((s) => s.lines.length);
  const works = add(stages), k = PRICES[c.run === "builder" ? "builder" : "own"], safe = PRICES.contingency;
  const running = times(works, k.low, k.high), contingency = times(add([works, running]), safe.low, safe.high), total = add([works, running, contingency]);
  const share = (s: Money) => times(s, (1 + k.low) * (1 + safe.low), (1 + k.high) * (1 + safe.high));
  const house = share(add(stages.filter((s) => s.key !== "site"))), compound = share(add(stages.filter((s) => s.key === "site")));
  return { choices: c, place: place.label, priced: PRICES.label, ground, stages, works, running, contingency, total, house, compound, perM2: times(house, 1 / builtUpArea(p)), fees: times(total, PRICES.fees.low, PRICES.fees.high) };
}

/** Choices read from storage may be old or damaged, so take only what makes sense. */
export function cleanChoices(x: unknown): Choices {
  const c = (x && typeof x === "object" ? x : {}) as Partial<Choices>;
  return {
    finish: FINISHES.includes(c.finish as Finish) ? c.finish! : DEFAULTS.finish,
    ground: c.ground === "firm" || c.ground === "wet" ? c.ground : null,
    run: c.run === "own" ? "own" : "builder",
    fence: c.fence !== false,
    firstJobs: c.firstJobs === true,
    adjust: typeof c.adjust === "number" && Number.isFinite(c.adjust) ? Math.min(ADJUST.max, Math.max(ADJUST.min, Math.round(c.adjust / ADJUST.step) * ADJUST.step)) : 0,
  };
}

/** The figure people see. Two digits, because more would claim a precision these prices do not have. From 100 up we go in fives, so the parts still seem to add up. */
export const round = (n: number) => { if (n <= 0) return 0; const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1), step = n >= 1e8 && n < 1e9 ? 5e6 : s; return Math.round(n / step) * step; };
export function naira(n: number): string {
  const r = round(n);
  if (r >= 1e9) return `₦${+(r / 1e9).toFixed(1)}bn`;
  return r >= 1e6 ? `₦${+(r / 1e6).toFixed(1)}m` : `₦${Math.round(r).toLocaleString("en-GB")}`;
}
/** "₦85m to ₦130m", or one figure when both ends round to the same. */
export function range(m: Money): string { const a = naira(m.low), b = naira(m.high); return a === b ? a : `${a} to ${b}`; }
/** A price for one unit, to three figures, so it matches the Prices page. */
export function rateText(m: Money): string {
  const one = (n: number) => { const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 2), r = Math.round(n / s) * s; return r >= 1e6 ? `₦${+(r / 1e6).toFixed(2)}m` : `₦${Math.round(r).toLocaleString("en-GB")}`; };
  const a = one(m.low), b = one(m.high);
  return a === b ? a : `${a} to ${b}`;
}
const UNIT = { m2: "m²", m: "m", each: "" } as const;
export const quantity = (l: Pick<Line, "qty" | "unit" | "counted">) => (l.unit === "each" ? `${+l.qty.toFixed(1)}${l.counted ? ` ${l.counted}` : ""}` : `${Math.round(l.qty).toLocaleString("en-GB")} ${UNIT[l.unit]}`);

export const NOT_A_QUOTE = "A rough guide, not a quotation";
export const notCounted = (e: Estimate): string[] => [
  "The land, its papers and the survey",
  `Architect, engineer and quantity surveyor: often 5% to 12% of the building cost, so about ${range(e.fees)} here`,
  "Building permit, inspection fees and the soil test",
  "Generator, inverter, solar panels and air conditioners",
  "Rails for stairs and balconies, furniture, curtains and appliances",
  "Price rises while you build",
];
