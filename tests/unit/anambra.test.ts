import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { checkPlan } from "@/engine/checks";
import { clearRect, coverage } from "@/engine/geometry";
import { SPEC, HALL, STAIR } from "@/engine/rooms";
import type { Plan } from "@/engine/model";
import { RULE_SETS } from "@/rules";
import { brief, type O } from "../briefs";
import { fuzz } from "../fuzz";

const plans = (o: O): Plan[] => { const r = generate(brief({ ruleSet: "anambra", ensuites: 2, ...o })); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans; };
const check = (p: Plan, id: string) => checkPlan(p).find((c) => c.id === id);

describe("Anambra", () => {
  const all = [plans({ w: 60, d: 100 }), plans({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, extra: ["bq"], parking: 3 })].flat();
  it("draws to the state's own sizes", () => {
    for (const p of all) {
      expect(p.setbacks).toEqual({ front: 4.5, rear: 3, left: 3, right: 3.6 });
      expect(coverage(p)).toBeLessThanOrEqual(0.45 + 1e-6);
      for (const s of p.buildings[0]!.storeys) {
        expect(s.ceiling).toBeGreaterThanOrEqual(3.048);
        for (const r of s.rooms) {
          const c = clearRect(s, r), side = Math.min(c.w, c.h);
          if (r.type === "kitchen") { expect(side).toBeGreaterThan(3.03); expect(c.w * c.h).toBeGreaterThan(10.97); }
          if (r.type === "hall") expect(side).toBeGreaterThan(1.48);
          if (r.type === "bath") expect(c.w * c.h).toBeGreaterThan(3.97);
        }
      }
      for (const st of p.buildings[0]!.stairs) { expect(st.going).toBeGreaterThanOrEqual(0.28); expect(st.riser).toBeLessThanOrEqual(0.2); }
      expect(checkPlan(p).filter((c) => c.status === "fail")).toEqual([]);
    }
  });
  it("parks cars beside or behind the house, with a clear drive from the gate", () => {
    for (const p of all) {
      const cars = p.site.filter((i) => i.kind === "parking"), drives = p.site.filter((i) => i.kind === "drive");
      expect(cars).toHaveLength(p.brief.parking);
      for (const c of cars) { expect(c.shape.y).toBeGreaterThanOrEqual(4.5); expect(drives.some((d) => d.shape.x === c.shape.x && d.shape.y === 0)).toBe(true); }
      expect(p.site.filter((i) => i.kind === "gate")).toHaveLength(drives.length);
    }
  });
  it("does not count a car in front of the house", () => {
    const p = structuredClone(all[0]!); p.site.find((i) => i.kind === "parking")!.shape.y = 0.4;
    expect(check(p, "parkingPerDwelling")!.status).toBe("fail");
  });
  it("asks for the store and toilets the state wants", () => {
    const [p] = plans({ w: 60, d: 120, features: [], ensuites: 0, bedrooms: 2 });
    expect(check(p!, "minStoreArea")!.status).toBe("fail"); expect(check(p!, "toiletsBungalow")!.status).toBe("fail");
  });
  it("raises a question, not a fault, when the plot is under the smallest size", () => {
    const [p] = plans({ w: 50, d: 100, bedrooms: 2 });
    expect(check(p!, "minPlotArea")!.status).toBe("warning"); expect(check(all[0]!, "minPlotArea")!.status).toBe("pass");
  });
  it("leaves no trace on the next state's plans", () => {
    const lagos = brief({ houseType: "duplex", bedrooms: 4 }), before = JSON.stringify(generate(lagos)), sizes = JSON.stringify([SPEC, HALL, STAIR]);
    generate(brief({ ruleSet: "anambra" })); expect(JSON.stringify([SPEC, HALL, STAIR])).not.toBe(sizes);
    expect(JSON.stringify(generate(lagos))).toBe(before);
    // Only Anambra and Ekiti ask for more than we already draw. Change this on purpose, not by accident.
    for (const r of RULE_SETS) if (r.id !== "anambra" && !r.id.startsWith("ekiti")) { generate(brief({ ruleSet: r.id })); expect(JSON.stringify([SPEC, HALL, STAIR]), r.id).toBe(sizes); }
  });
});

fuzz(600, 680, "anambra");
