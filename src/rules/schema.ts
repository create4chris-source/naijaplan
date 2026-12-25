/** Validation for the rule files. Runs in the tests, so a mistake in a rule file fails the build. */
import { z } from "zod";
import { EXTRA_KEYS, RULE_KEYS, type ExtraKey, type RuleKey } from "./index";

export const RuleSchema = z.object({
  value: z.number().nonnegative(),
  unit: z.enum(["m", "m2", "ratio", "spaces", "toilets", "count"]),
  /** `quoted`: read as a quote from the document, not in the full text. It counts like a verified figure, but we say so. */
  status: z.enum(["verified", "quoted", "unverified"]),
  source: z.string().min(3),
  url: z.url(),
  checked: z.iso.date(),
  note: z.string(),
});

export const RuleSetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  state: z.string(),
  label: z.string(),
  /** The document the verified figures come from, as it reads after "Figures from". */
  regulation: z.string().optional(),
  note: z.string(),
  rules: z.object({
    ...(Object.fromEntries(RULE_KEYS.map((k) => [k, RuleSchema])) as Record<RuleKey, typeof RuleSchema>),
    ...(Object.fromEntries(EXTRA_KEYS.map((k) => [k, RuleSchema.optional()])) as Record<ExtraKey, z.ZodOptional<typeof RuleSchema>>),
  }).strict(),
});
