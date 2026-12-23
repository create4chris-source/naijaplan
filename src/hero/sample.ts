/** The example on the landing page. The engine draws it when the site is built, so every picture is a real result. */
import { generate } from "@/engine/generate";
import type { Brief } from "@/engine/model";
import { START } from "@/components/BriefForm.defaults";

export const sample: Brief = { ...START, houseType: "duplex", bedrooms: 4, ensuites: 3, northKnown: true, north: 0, features: ["visitorsToilet", "store", "familyLounge", "septic", "borehole", "generator"] };
export function samplePlans() {
  const r = generate(sample);
  if (!r.ok) throw new Error("The sample brief must always produce plans");
  return r.plans;
}
