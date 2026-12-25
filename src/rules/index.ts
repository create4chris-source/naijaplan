/** Planning rules live in JSON, one file per rule set, so architects can correct them without touching code. */
import type { z } from "zod";
import type * as S from "./schema";
import type { Brief, Setbacks } from "@/engine/model";
import type { SizeNeeds } from "@/engine/rooms";
import lagos from "./states/lagos.json";
import lagosVi from "./states/lagos-vi.json";
import ekiti from "./states/ekiti.json";
import ekitiGra from "./states/ekiti-gra.json";
import anambra from "./states/anambra.json";
import other from "./states/other.json";

export const RULE_KEYS = [
  "setbackFront", "setbackSide", "setbackRear", "maxCoverage", "parkingPerDwelling", "minHabitableArea",
  "minHabitableSide", "minKitchenArea", "minCeiling", "softLandscaping", "utilityGap", "wellToSoakaway",
] as const;
export type RuleKey = (typeof RULE_KEYS)[number];
/** Rules only some states have. A state file may leave them out, and the app then says nothing about them. */
export const EXTRA_KEYS = [
  "setbackSideWide", "parkingInFront", "minKitchenSide", "minHallWidth", "minTread", "minBathArea", "minWcArea",
  "minStoreArea", "minStoreSide", "toiletsBungalow", "toiletsDuplex", "minPlotArea", "drainGap", "crossVentilation", "minBathSide", "roomsPerBath", "stores",
  "flatKitchenArea", "flatKitchenSide", "flatHallWidth", "secondStair", "homesPerHectare", "homesPerPlot", "tenementCars", "apartToilet",
  "mixedFront", "mixedSide", "mixedRear", "mixedCoverage", "shopArea", "shopPerCar",
] as const;
export type ExtraKey = (typeof EXTRA_KEYS)[number];

export type Rule = z.infer<typeof S.RuleSchema>;
export type RuleSet = z.infer<typeof S.RuleSetSchema>;

/** Validated in tests, so the app does not pay for parsing at start-up. */
export const RULE_SETS = [lagos, lagosVi, ekiti, ekitiGra, anambra, other] as unknown as RuleSet[];

const STATES_WITHOUT_RULES = [
  "Abia", "Adamawa", "Akwa Ibom", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi",
  "Edo", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi",
  "Kwara", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

/** Options for the state picker. `value` is what the brief stores: "lagos", "ekiti" or "other:Ogun". */
export const STATE_OPTIONS: { value: string; label: string }[] = [
  ...RULE_SETS.filter((r) => r.id !== "other").map((r) => ({ value: r.id, label: r.label })),
  ...STATES_WITHOUT_RULES.map((s) => ({ value: `other:${s}`, label: s })),
];

/** States that have since got their own rules. Old links and drafts still hold the name on the left. */
export const MOVED_STATES: Record<string, string> = { "other:Ekiti": "ekiti", "other:Anambra": "anambra" };

export function getRuleSet(value: string): RuleSet {
  const [id, state] = value.split(":");
  const set = RULE_SETS.find((r) => r.id === id) ?? RULE_SETS[RULE_SETS.length - 1]!;
  return state && set.id === "other" ? { ...set, state, label: state } : set;
}

/** The rules for this kind of home. Some states ask less of a flat than of a house that stands alone, and more of land with a shop on it. */
export function rulesFor(brief: Pick<Brief, "ruleSet"> & Partial<Pick<Brief, "houseType" | "features">>): RuleSet {
  const own = getRuleSet(brief.ruleSet), q = own.rules;
  const set = brief.features?.includes("shop") ? { ...own, rules: { ...q, setbackFront: q.mixedFront ?? q.setbackFront, setbackSide: q.mixedSide ?? q.setbackSide, setbackRear: q.mixedRear ?? q.setbackRear, maxCoverage: q.mixedCoverage ?? q.maxCoverage } } : own;
  if (brief.houseType !== "flats" && brief.houseType !== "selfcontain") return set;
  const r = { ...set.rules };
  delete r.stores;
  return { ...set, rules: { ...r, minKitchenArea: r.flatKitchenArea ?? r.minKitchenArea, minKitchenSide: r.flatKitchenSide ?? r.minKitchenSide, minHallWidth: r.flatHallWidth ?? r.minHallWidth } };
}

/** Does the house stand against the neighbour on this side? */
export const sharedOn = (brief: Pick<Brief, "attached">, side: "left" | "right") => brief.attached === side || brief.attached === "both";

export function effectiveRules(brief: Pick<Brief, "ruleSet" | "ruleOverrides" | "attached"> & Partial<Pick<Brief, "houseType" | "features">>): { set: RuleSet; setbacks: Setbacks; maxCoverage: number } {
  const set = rulesFor(brief);
  const r = set.rules;
  if (brief.attached) {
    // No gap where the walls meet. Where a state asks for one wider side, the side left open is that one.
    const open = effectiveRules({ ...brief, attached: undefined }), s = open.setbacks, free = brief.ruleOverrides ? null : Math.max(s.left, s.right);
    return { ...open, setbacks: { ...s, left: sharedOn(brief, "left") ? 0 : free ?? s.left, right: sharedOn(brief, "right") ? 0 : free ?? s.right } };
  }
  return {
    set,
    setbacks: brief.ruleOverrides?.setbacks ?? { front: r.setbackFront.value, rear: r.setbackRear.value, left: r.setbackSide.value, right: (r.setbackSideWide ?? r.setbackSide).value },
    maxCoverage: brief.ruleOverrides?.maxCoverage ?? r.maxCoverage.value,
  };
}

/** Sizes the engine must not go below for this set of rules. It already draws larger than most states ask. */
export function sizeNeeds({ rules: r }: RuleSet): SizeNeeds {
  return {
    room: { area: r.minHabitableArea.value, side: r.minHabitableSide.value }, kitchen: { area: r.minKitchenArea.value, side: r.minKitchenSide?.value ?? 0 },
    store: { area: r.minStoreArea?.value ?? 0, side: r.minStoreSide?.value ?? 0 }, bath: { area: r.minBathArea?.value ?? 0, side: r.minBathSide?.value ?? 0 }, wc: r.minWcArea?.value ?? 0,
    hall: r.minHallWidth?.value ?? 0, tread: r.minTread?.value ?? 0, ceiling: r.minCeiling.value,
  };
}
/** Does the figure come from a regulation, read in full or as a quote? If not, it is our assumption. */
export const published = (r: Rule) => r.status !== "unverified";
/** How sure we are of a figure, in words. */
export const STATUS_WORD: Record<Rule["status"], string> = { verified: "Verified", quoted: "Partly checked", unverified: "Unverified" };
/**
 * What the published rules ask for wherever the figures in use allow less, in words: ["6 m at the front"]. Only for rules that
 * come from a regulation. An office can agree to less, so this never stops anyone. It makes sure they know.
 */
export function belowPublished({ rules: r }: RuleSet, s: Setbacks, maxCoverage: number): string[] {
  const less = (a: number, b: number) => a < b - 0.001, wide = r.setbackSideWide ?? r.setbackSide, out: string[] = [];
  if (published(r.setbackFront) && less(s.front, r.setbackFront.value)) out.push(`${r.setbackFront.value} m at the front`);
  if (published(r.setbackRear) && less(s.rear, r.setbackRear.value)) out.push(`${r.setbackRear.value} m at the back`);
  if (published(r.setbackSide) && !sidesMeet(r, s)) out.push(wide.value > r.setbackSide.value ? `${r.setbackSide.value} m on one side and ${wide.value} m on the other` : `${r.setbackSide.value} m at each side`);
  if (published(r.maxCoverage) && less(r.maxCoverage.value, maxCoverage)) out.push(`${Math.round(r.maxCoverage.value * 100)}% coverage`);
  return out;
}
/** Where one side must be wider, it can be either side. */
export const sidesMeet = (r: RuleSet["rules"], s: Pick<Setbacks, "left" | "right">, slack = 0.001) =>
  Math.min(s.left, s.right) >= r.setbackSide.value - slack && Math.max(s.left, s.right) >= (r.setbackSideWide ?? r.setbackSide).value - slack;
/** Some states do not count cars parked in front of the house. */
export const carsBesideHouse = (set: RuleSet) => set.rules.parkingInFront?.value === 0;
