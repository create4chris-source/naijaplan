import { expect, it } from "vitest";
import { checkPlan } from "@/engine/checks";
import { generate } from "@/engine/generate";
import { covered, footprintArea, grow } from "@/engine/geometry";
import { EXT } from "@/engine/model";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import { effectiveRules } from "@/rules";
import { buildModel } from "@/three/build";
import { siteSheet } from "@/draw/site";
import { decodeBrief, encodeBrief, normalise } from "@/lib/share";
import { heights, landOf, oddBrief, sizeOf } from "./odd-briefs";

/** Plans on uneven land, measured again by code that shares nothing with the engine. */
export function oddFuzz(from: number, to: number) {
  it(`uneven plots ${from} to ${to - 1}`, { timeout: 300_000 }, () => {
    let plans = 0;
    for (let i = from; i < to; i++) {
      const brief = normalise(oddBrief(i)), r = generate(brief), tag = `odd ${i}`;
      expect(brief.plot.kind, tag).toBe("quad");
      expect(decodeBrief(encodeBrief(brief))?.brief, tag).toEqual(brief);
      if (!r.ok) { for (const x of [r.title, ...r.reasons]) expect(x, tag).toMatch(/^(?!.*(undefined|NaN|Infinity)).{10,}$/); for (const s of r.suggestions) expect(s.brief.attached, tag).toBeUndefined(); continue; }
      const s = effectiveRules(brief).setbacks, need = [s.front, s.right, s.rear, s.left];
      for (const p of r.plans) {
        plans++;
        const land = landOf(p), at = `${tag} ${p.id}`;
        expect(validatePlan(p), at).toEqual([]);
        expect(PlanSchema.safeParse(JSON.parse(JSON.stringify(p))).success, at).toBe(true);
        for (const b of p.buildings) for (const st of b.storeys) for (const q of covered(st)) heights(land, q.type === "porch" ? q.shape : grow(q.shape, EXT / 2)).forEach((h, k) => expect(h, `${at} ${q.name} ${k}`).toBeGreaterThan(need[k]! - 0.021));
        // Gates stand in the fence line itself.
        for (const q of p.site) expect(Math.min(...heights(land, q.shape)), `${at} ${q.name}`).toBeGreaterThan(q.kind === "gate" || q.kind === "pedestrianGate" ? -0.06 : -0.002);
        expect(footprintArea(p) / sizeOf(land), at).toBeLessThan(p.maxCoverage + 1e-6);
        for (const c of checkPlan(p)) { expect(c.line, at).not.toMatch(/undefined|NaN|Infinity/); if (/^(setback|maxCoverage|drainGap)/.test(c.id)) expect(c.status, `${at} ${c.line}`).not.toBe("fail"); }
        expect(JSON.stringify([siteSheet(p).prims, buildModel(p).layers[0]]), at).not.toMatch(/null/);
      }
    }
    expect(plans).toBeGreaterThan((to - from) / 2);
  });
}
