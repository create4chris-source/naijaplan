/** Planning rules live in JSON, one file per rule set, so architects can correct them without touching code. */
import type { z } from "zod";
import type * as S from "./schema";
import type { Brief, Setbacks } from "@/engine/model";
import lagos from "./states/lagos.json";
import lagosVi from "./states/lagos-vi.json";
import ekiti from "./states/ekiti.json";
import ekitiGra from "./states/ekiti-gra.json";
import other from "./states/other.json";

export const RULE_KEYS = [
  "setbackFront", "setbackSide", "setbackRear", "maxCoverage", "parkingPerDwelling", "minHabitableArea",
  "minHabitableSide", "minKitchenArea", "minCeiling", "softLandscaping", "utilityGap", "wellToSoakaway",
] as const;
export type RuleKey = (typeof RULE_KEYS)[number];

export type Rule = z.infer<typeof S.RuleSchema>;
export type RuleSet = z.infer<typeof S.RuleSetSchema>;

/** Validated in tests, so the app does not pay for parsing at start-up. */
export const RULE_SETS = [lagos, lagosVi, ekiti, ekitiGra, other] as unknown as RuleSet[];

const STATES_WITHOUT_RULES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi",
  "Edo", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi",
  "Kwara", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

/** Options for the state picker. `value` is what the brief stores: "lagos", "ekiti" or "other:Ogun". */
export const STATE_OPTIONS: { value: string; label: string }[] = [
  ...RULE_SETS.filter((r) => r.id !== "other").map((r) => ({ value: r.id, label: r.label })),
  ...STATES_WITHOUT_RULES.map((s) => ({ value: `other:${s}`, label: s })),
];

/** States that have since got their own rules. Old links and drafts still hold the name on the left. */
export const MOVED_STATES: Record<string, string> = { "other:Ekiti": "ekiti" };

export function getRuleSet(value: string): RuleSet {
  const [id, state] = value.split(":");
  const set = RULE_SETS.find((r) => r.id === id) ?? RULE_SETS[RULE_SETS.length - 1]!;
  return state && set.id === "other" ? { ...set, state, label: state } : set;
}

export function effectiveRules(brief: Pick<Brief, "ruleSet" | "ruleOverrides">): { set: RuleSet; setbacks: Setbacks; maxCoverage: number } {
  const set = getRuleSet(brief.ruleSet);
  const r = set.rules;
  return {
    set,
    setbacks: brief.ruleOverrides?.setbacks ?? { front: r.setbackFront.value, rear: r.setbackRear.value, left: r.setbackSide.value, right: r.setbackSide.value },
    maxCoverage: brief.ruleOverrides?.maxCoverage ?? r.maxCoverage.value,
  };
}
