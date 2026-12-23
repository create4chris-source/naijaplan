/** Validation for the price files. Runs in the tests, so a mistake in a price file fails the build. */
import { z } from "zod";

const Range = z.tuple([z.number().nonnegative(), z.number().nonnegative()]).refine(([a, b]) => a <= b, "The low figure must come first.");
const Quote = z.object({ id: z.string(), says: z.string().min(5) });
/** `sourced`: a published price for this very work, with a date. `unverified`: worked out from other figures, or our own allowance. */
const Status = z.enum(["sourced", "unverified"]);

export const STAGES = ["ground", "walls", "roof", "openings", "services", "finishes", "fitted", "site"] as const;

export const PriceSchema = z.object({
  label: z.string().min(3),
  stage: z.enum(STAGES),
  unit: z.enum(["m2", "m", "each"]),
  /** What is being counted, when the label does not say. */
  counted: z.string().optional(),
  /** Naira for one unit, low and high, in the base place. */
  rate: z.object({ basic: Range, standard: Range, high: Range }),
  status: Status,
  note: z.string().min(5),
  sources: z.array(Quote),
  checked: z.iso.date(),
}).refine((p) => p.status === "unverified" || p.sources.length > 0, "A sourced price needs at least one source.");

/** A share or a multiplier, such as 0.15 for 15%. */
export const FactorSchema = z.object({ low: z.number().nonnegative(), high: z.number().nonnegative(), status: Status, note: z.string().min(5), sources: z.array(Quote), checked: z.iso.date() })
  .refine((f) => f.low <= f.high, "The low figure must come first.")
  .refine((f) => f.status === "unverified" || f.sources.length > 0, "A sourced figure needs at least one source.");

export const PriceBookSchema = z.object({
  id: z.string().regex(/^\d{4}-\d{2}$/),
  label: z.string(),
  base: z.string(),
  checked: z.iso.date(),
  sources: z.record(z.string(), z.object({ name: z.string(), url: z.url(), date: z.string().regex(/^\d{4}(-\d{2}){0,2}$/) })),
  items: z.record(z.string(), PriceSchema),
  wetGround: FactorSchema, builder: FactorSchema, own: FactorSchema, contingency: FactorSchema, fees: FactorSchema, placesNote: FactorSchema,
  places: z.array(z.object({ id: z.enum(["lagos", "island", "abuja", "other"]), label: z.string(), factor: z.number().positive() })).length(4),
});
