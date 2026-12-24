import { describe, expect, it } from "vitest";
import { furthest, movable } from "@/engine/edit";
import { generate } from "@/engine/generate";
import { mainBuilding } from "@/engine/geometry";
import type { Plan } from "@/engine/model";
import { validatePlan } from "@/engine/validate";
import { cleanChoices, estimate } from "@/cost/estimate";
import { ask } from "@/lib/ask";
import { decodeBrief } from "@/lib/share";

const draw = (plot: string, house: string, state = "lagos", extras = "1_5") => generate(decodeBrief(`1_${plot}ft_b_n_${state}_${house}_${extras}`)!.brief);
const plans = (...a: Parameters<typeof draw>): Plan[] => { const r = draw(...a); if (!r.ok) throw new Error(`${a.join(" ")}: ${r.title}`); return r.plans; };

/** Plots that got no plan at all before these shapes, although a house fits. */
const NEW: [string, string, string][] = [
  ["50x60", "d3_1", "short"], ["60x60", "d3_2", "short"], ["60x60", "d4_3", "short"], ["60x60", "d5_4", "short"], ["120x60", "d4_3", "short"],
  ["60x60", "b1_0", "compact"], ["120x60", "b2_1", "compact"], ["120x60", "b3_1", "wide"], ["120x60", "b4_2", "compact"],
  ["45x90", "b2_1", "suite"], ["45x90", "b3_1", "suite"], ["45x100", "b3_2", "suite"], ["45x100", "b4_2", "suite"],
];

describe("shapes for shallow and narrow land", () => {
  it.each(NEW)("%s ft takes a home (%s)", (plot, house, key) => {
    const all = plans(plot, house);
    expect(all.map((p) => p.concept.key)).toContain(key);
    for (const p of all) { expect(validatePlan(p)).toEqual([]); expect(p.concept.name).toBeTruthy(); expect(estimate(p, cleanChoices(null)).total.low).toBeGreaterThan(1e6); }
    expect(JSON.stringify(plans(plot, house))).toBe(JSON.stringify(all));
  });
  it("keeps them for land where nothing else fits", () => {
    for (const [plot, house] of [["50x100", "b3_1"], ["60x120", "d4_3"], ["50x80", "d3_2"], ["100x100", "b4_2"], ["45x90", "d3_2"]] as const) for (const p of plans(plot, house)) expect(["short", "compact", "suite"]).not.toContain(p.concept.key);
  });
  it("still says no to land that is too small, and offers something that fits", () => {
    for (const [plot, house] of [["50x60", "d3_2"], ["50x60", "d4_3"], ["60x60", "b2_1"], ["60x60", "b3_1"], ["50x60", "b1_0"]] as const) {
      const r = draw(plot, house); if (r.ok) throw new Error(`${plot} ${house} fits now`);
      expect(r.suggestions.length).toBeGreaterThan(0); expect(new Set(r.suggestions.map((s) => JSON.stringify(s.brief))).size).toBe(r.suggestions.length);
      for (const s of r.suggestions) expect(generate(s.brief).ok).toBe(true);
    }
    expect(draw("50x50", "d3_1").ok).toBe(false); expect(draw("30x60", "d3_1").ok).toBe(false);
  });
  it("lets walls and doors move, by hand and by typing", () => {
    for (const [plot, house] of [["60x60", "d4_3"], ["120x60", "b3_1"], ["45x90", "b3_1"]] as const) {
      const p = plans(plot, house)[0]!, b = mainBuilding(p);
      let moved = 0;
      for (const s of b.storeys) for (const r of s.rooms) for (const w of movable(b, s.level, r.id)) for (const by of [20, -20]) {
        const f = furthest(p, [], { level: s.level, room: r.id, side: w.side, by });
        if (f.plan) { expect(validatePlan(f.plan)).toEqual([]); moved++; }
      }
      expect(moved).toBeGreaterThan(8);
      expect(ask("make the kitchen bigger", p).kind).toBe("done");
    }
  });
  it("passes every rule on shallow and narrow plots in every state", () => {
    let n = 0;
    for (const state of ["lagos", "ekiti", "anambra", "other-Ogun"]) for (const plot of ["55x62", "70x60", "90x65", "45x95", "47x85"]) for (const house of ["b2_1", "b3_2", "d3_1", "d5_2"]) {
      const r = draw(plot, house, state); if (!r.ok) continue;
      for (const p of r.plans) { expect(validatePlan(p)).toEqual([]); n++; }
    }
    expect(n).toBeGreaterThan(40);
  }, 60_000);
});
