import { expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { checkPlan } from "@/engine/checks";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import type { Brief } from "@/engine/model";
import { randomBrief } from "./random-briefs";

/** Every plan returned must pass every hard rule. Every rejection must say why. */
export function fuzz(from: number, to: number, ruleSet?: string, change: (b: Brief, i: number) => Brief = (b) => b) {
  it(`random briefs ${from} to ${to - 1}${ruleSet ? ` in ${ruleSet}` : ""}`, { timeout: 300_000 }, () => {
    let plans = 0, rejected = 0;
    for (let i = from; i < to; i++) {
      const any = change(randomBrief(i), i), brief = ruleSet ? { ...any, ruleSet } : any, r = generate(brief), tag = `brief ${i}`;
      if (!r.ok) {
        rejected++;
        expect(r.title.length, tag).toBeGreaterThan(10);
        expect(r.reasons.length, tag).toBeGreaterThan(1);
        for (const x of r.reasons) expect(x, tag).not.toMatch(/undefined|NaN|Infinity/);
        continue;
      }
      expect(r.plans.length, tag).toBeGreaterThan(0);
      expect(new Set(r.plans.map((p) => p.concept.key)).size, tag).toBe(r.plans.length);
      if (r.plans.length < 3) expect(r.note, tag).toBeTruthy();
      for (const p of r.plans) {
        plans++;
        expect(validatePlan(p), `${tag} ${p.id}`).toEqual([]);
        expect(PlanSchema.safeParse(JSON.parse(JSON.stringify(p))).success, `${tag} ${p.id}`).toBe(true);
        for (const t of [p.bestFeature, p.compromise, ...checkPlan(p).map((c) => c.line)]) expect(t, `${tag} ${p.id}`).toMatch(/^(?!.*(undefined|NaN|Infinity)).{12,}$/);
        // The only check a returned plan may fail is one the user chose, such as too little parking, too few toilets or no store.
        expect(checkPlan(p).filter((c) => c.status === "fail").map((c) => c.id).filter((id) => id !== "parkingPerDwelling" && !id.startsWith("toilets") && !(id === "minStoreArea" && !brief.features.includes("store")) && !(id === "roomsPerBath" && brief.ensuites < Math.floor((brief.bedrooms + 2 + brief.features.filter((f) => /^(study|prayerRoom|familyLounge)$/.test(f)).length) / 3))), `${tag} ${p.id}`).toEqual([]);
      }
    }
    console.log(`briefs ${from}-${to - 1}: ${plans} plans, ${rejected} rejections with reasons`);
  });
}
