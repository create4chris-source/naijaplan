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
  ["60x60", "b2_0", "compact"], ["100x60", "b1_1", "road"], ["100x50", "b1_0", "road"], ["100x50", "b2_2", "road"], ["100x50", "b3_0", "road"], ["120x50", "b3_3", "road"], ["120x50", "b4_2", "road"],
];

describe("shapes for shallow and narrow land", () => {
  it.each(NEW)("%s ft takes a home (%s)", (plot, house, key) => {
    const all = plans(plot, house);
    expect(all.map((p) => p.concept.key)).toContain(key);
    for (const p of all) { expect(validatePlan(p)).toEqual([]); expect(p.concept.name).toBeTruthy(); expect(estimate(p, cleanChoices(null)).total.low).toBeGreaterThan(1e6); }
    expect(JSON.stringify(plans(plot, house))).toBe(JSON.stringify(all));
  });
  it("keeps them for land where nothing else fits", () => {
    for (const [plot, house] of [["50x100", "b3_1"], ["60x120", "d4_3"], ["50x80", "d3_2"], ["100x100", "b4_2"], ["45x90", "d3_2"]] as const) for (const p of plans(plot, house)) expect(["short", "compact", "suite", "road"]).not.toContain(p.concept.key);
  });
  it("still says no to land that is too small, and offers something that fits", () => {
    for (const [plot, house] of [["50x60", "d3_2"], ["50x60", "d4_3"], ["60x60", "b2_1"], ["60x60", "b3_1"], ["50x60", "b1_0"]] as const) {
      const r = draw(plot, house); if (r.ok) throw new Error(`${plot} ${house} fits now`);
      expect(r.suggestions.length).toBeGreaterThan(0); expect(new Set(r.suggestions.map((s) => JSON.stringify(s.brief))).size).toBe(r.suggestions.length);
      for (const s of r.suggestions) expect(generate(s.brief).ok).toBe(true);
    }
    expect(draw("50x50", "d3_1").ok).toBe(false); expect(draw("30x60", "d3_1").ok).toBe(false);
  });
  it("keeps the last shapes behind the ones before them", () => {
    for (const house of ["b2_1", "b3_1", "b4_2"]) expect(plans("120x60", house).map((p) => p.concept.key)).not.toContain("road");
  });
  it("ends the hall at the last bedroom of a house along the road", () => {
    for (const house of ["b1_0", "b2_1"]) {
      const rooms = mainBuilding(plans("100x50", house)[0]!).storeys[0]!.rooms, bed = rooms.find((r) => r.type === "master")!, living = rooms.find((r) => r.type === "living")!;
      expect(bed.shape.h).toBeCloseTo(living.shape.h, 2);
    }
  });
  it("offers a bungalow when the land is too shallow for a duplex", () => {
    const r = draw("100x50", "d3_1"); if (r.ok) throw new Error("fits now");
    expect(r.title).toBe("This plot is too shallow for a duplex"); expect(r.reasons.join(" ")).not.toContain("Half plots");
    expect(r.suggestions.map((s) => s.label)).toContain("Build a 3-bedroom bungalow with a shared bathroom");
    const none = draw("100x45", "b1_0"); if (none.ok) throw new Error("fits now");
    expect(none.title).toBe("This plot is too shallow for a detached house"); expect(none.suggestions).toEqual([]);
  });
  it("lets walls and doors move, by hand and by typing", () => {
    for (const [plot, house] of [["60x60", "d4_3"], ["120x60", "b3_1"], ["45x90", "b3_1"], ["100x50", "b2_1"]] as const) {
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
  it("gives the same answer whatever was asked before", () => {
    // The engine remembers strips and room lists between requests. Another state or size must not leak into the next one.
    const asks = ["1_60x60ft_b_n_lagos_d4_3_2_5", "1_50x100ft_b_n_other-Oyo_d4_2_2_5", "1_100x50ft_b_n_lagos_b2_1_2_5", "1_45x90ft_b_n_ekiti_b3_1_1_5"].map((c) => decodeBrief(c)!.brief);
    const first = asks.map((b) => JSON.stringify(generate(b)));
    expect([...asks].reverse().map((b) => JSON.stringify(generate(b))).reverse()).toEqual(first);
  }, 60_000);
  it("passes every rule on shallow and narrow plots in every state", () => {
    let n = 0;
    for (const state of ["lagos", "ekiti", "anambra", "other-Ogun"]) for (const plot of ["55x62", "70x60", "90x65", "45x95", "47x85", "105x50", "130x52"]) for (const house of ["b2_1", "b3_2", "d3_1", "d5_2"]) {
      const r = draw(plot, house, state); if (!r.ok) continue;
      for (const p of r.plans) { expect(validatePlan(p)).toEqual([]); n++; }
    }
    expect(n).toBeGreaterThan(40);
  }, 60_000);
});
