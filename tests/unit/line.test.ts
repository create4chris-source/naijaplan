import { describe, expect, it } from "vitest";
import { DEFAULTS, estimate } from "@/cost/estimate";
import { phases } from "@/cost/phases";
import { PARTS } from "@/hero/line";
import { samplePlans } from "@/hero/sample";

describe("the cost line on the landing page", () => {
  it("has a part for every stage of the example house, and the parts join up", () => {
    const plan = samplePlans()[0]!, ps = phases(plan, estimate(plan, DEFAULTS));
    expect(ps[0]!.key).toBe("foundation");
    expect(ps.at(-1)!.key).toBe("compound");
    for (const p of ps) expect(PARTS[p.key], p.key).toMatch(/^M8 0.*(H8|8 \d+)V64$/);
  });
  it("gives stages that add up to the total", () => {
    const plan = samplePlans()[0]!, e = estimate(plan, DEFAULTS), ps = phases(plan, e);
    expect(ps.reduce((n, p) => n + p.low, 0)).toBeCloseTo(e.total.low, 0);
    expect(ps.reduce((n, p) => n + p.high, 0)).toBeCloseTo(e.total.high, 0);
  });
});
