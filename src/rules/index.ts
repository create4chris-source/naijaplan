/** Planning rules live in JSON, one file per rule set, so architects can correct them without touching code. */
import { z } from "zod";
import type { Brief, Setbacks } from "@/engine/model";
import lagos from "./states/lagos.json";
import lagosVi from "./states/lagos-vi.json";
import other from "./states/other.json";

export const RULE_KEYS = [
  "setbackFront", "setbackSide", "setbackRear", "maxCoverage", "parkingPerDwelling", "minHabitableArea",
  "minHabitableSide", "minKitchenArea", "minCeiling", "softLandscaping", "utilityGap", "wellToSoakaway",
] as const;
export type RuleKey = (typeof RULE_KEYS)[number];

export const RuleSchema = z.object({
  value: z.number().nonnegative(),
  unit: z.enum(["m", "m2", "ratio", "spaces"]),
  status: z.enum(["verified", "unverified"]),
  source: z.string().min(3),
  url: z.url(),
  checked: z.iso.date(),
  note: z.string(),
});
export type Rule = z.infer<typeof RuleSchema>;

export const RuleSetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  state: z.string(),
  label: z.string(),
  note: z.string(),
  rules: z.object(Object.fromEntries(RULE_KEYS.map((k) => [k, RuleSchema])) as Record<RuleKey, typeof RuleSchema>),
});
export type RuleSet = z.infer<typeof RuleSetSchema>;

/** Validated in tests, so the app does not pay for parsing at start-up. */
export const RULE_SETS = [lagos, lagosVi, other] as unknown as RuleSet[];

const STATES_WITHOUT_RULES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi",
  "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi",
  "Kwara", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

/** Options for the state picker. `value` is what the brief stores: "lagos" or "other:Ogun". */
export const STATE_OPTIONS: { value: string; label: string }[] = [
  ...RULE_SETS.filter((r) => r.id !== "other").map((r) => ({ value: r.id, label: r.label })),
  ...STATES_WITHOUT_RULES.map((s) => ({ value: `other:${s}`, label: s })),
];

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
