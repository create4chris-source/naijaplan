import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { FT, type Plan } from "@/engine/model";
import { buildable, coverage, grossArea, mainBuilding } from "@/engine/geometry";
import { effectiveRules, RULE_SETS, STATE_OPTIONS, getRuleSet } from "@/rules";
import { RuleSetSchema } from "@/rules/schema";
import { validatePlan } from "@/engine/validate";
import { checkPlan } from "@/engine/checks";
import { splits } from "@/engine/program";
import { allocate } from "@/engine/rooms";
import { brief } from "../briefs";

const area = (w: number, d: number) => {
  const { setbacks } = effectiveRules(brief());
  return buildable({ plot: { kind: "rect", width: w * FT, depth: d * FT }, setbacks });
};
const plans = (o: Parameters<typeof brief>[0]) => { const r = generate(brief(o)); if (!r.ok) throw new Error(r.title); return r.plans; };

describe("buildable area", () => {
  it("50 x 100 ft leaves about 9.24 x 21.48 m", () => { const a = area(50, 100); expect(a.w).toBeCloseTo(9.24, 2); expect(a.h).toBeCloseTo(21.48, 2); });
  it("60 x 120 ft leaves about 12.29 x 27.58 m", () => { const a = area(60, 120); expect(a.w).toBeCloseTo(12.29, 2); expect(a.h).toBeCloseTo(27.58, 2); });
  it("a 30 x 120 ft half plot is only 3.14 m wide and is rejected with help", () => {
    expect(area(30, 120).w).toBeCloseTo(3.14, 2);
    for (const houseType of ["bungalow", "duplex"] as const) {
      const r = generate(brief({ w: 30, d: 120, houseType }));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.title).toMatch(/too narrow/);
      expect(r.reasons.join(" ")).toMatch(/3\.14 m/);
      expect(r.reasons.join(" ")).toMatch(/terraces or semi-detached/);
    }
  });
});

describe("options", () => {
  it.each([[{}], [{ bedrooms: 4, ensuites: 2 }], [{ houseType: "duplex" as const }], [{ houseType: "duplex" as const, bedrooms: 4, ensuites: 3 }], [{ w: 60, d: 120, houseType: "duplex" as const, bedrooms: 5, ensuites: 5 }], [{ w: 100, d: 100, bedrooms: 4 }]])("gives three different ideas for %j", (o) => {
    const p = plans(o);
    expect(p).toHaveLength(3);
    expect(new Set(p.map((x) => x.concept.key)).size).toBe(3);
    // Different ideas must differ in outline or room order, not just hand.
    const shape = (x: Plan) => mainBuilding(x).storeys.map((s) => s.rooms.map((r) => `${r.id}${r.shape.w}x${r.shape.h}`).sort().join()).join("/");
    expect(new Set(p.map(shape)).size).toBe(3);
  });
  it("is deterministic", () => { const o = { houseType: "duplex" as const, bedrooms: 4, extra: ["bq" as const, "study" as const] }; expect(plans(o)).toEqual(plans(o)); });
  it("honours the brief exactly", () => {
    for (const p of plans({ bedrooms: 4, ensuites: 2, parking: 3 })) {
      const rooms = mainBuilding(p).storeys.flatMap((s) => s.rooms);
      expect(rooms.filter((r) => r.type === "master" || r.type === "bedroom")).toHaveLength(4);
      expect(rooms.filter((r) => r.type === "bath" && r.servesRoom)).toHaveLength(2);
      expect(p.site.filter((i) => i.kind === "parking")).toHaveLength(3);
    }
  });
  it("offers a closer brief that works when rooms do not fit", () => {
    const r = generate(brief({ w: 40, d: 80, bedrooms: 3 }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const s of r.suggestions) expect(generate(s.brief).ok, s.label).toBe(true);
  });
  it("uses edited setbacks and coverage", () => {
    const b = { ...brief({ ruleSet: "other:Ogun" }), ruleOverrides: { setbacks: { front: 4, rear: 2, left: 2, right: 1.5 }, maxCoverage: 0.5 } };
    const r = generate(b);
    if (!r.ok) throw new Error(r.title);
    for (const p of r.plans) { expect(p.setbacks.front).toBe(4); expect(coverage(p)).toBeLessThanOrEqual(0.5); }
  });
});

describe("the hard rules catch broken plans", () => {
  const base = plans({ houseType: "duplex", extra: ["bq"] })[0]!;
  const broken = (change: (p: Plan) => void) => { const p = structuredClone(base); change(p); return validatePlan(p).map((v) => v.rule); };
  const g = (p: Plan) => p.buildings[0]!.storeys[0]!;
  const room = (p: Plan, type: string, level = 0) => p.buildings[0]!.storeys[level]!.rooms.find((r) => r.type === type)!;
  it("accepts the original", () => expect(validatePlan(base)).toEqual([]));
  it("overlap", () => expect(broken((p) => { room(p, "living").shape.w += 1; room(p, "living").shape.x -= 0.5; })).toContain("overlap"));
  it("setback", () => expect(broken((p) => { p.setbacks = { ...p.setbacks, front: 7 }; })).toContain("setback"));
  it("unreachable room", () => expect(broken((p) => { const s = g(p); s.doors = s.doors.filter((d) => !d.between.includes("kitchen")); })).toEqual(expect.arrayContaining(["reach", "back-door"])));
  it("no window", () => expect(broken((p) => { const s = g(p); s.windows = s.windows.filter((w) => w.roomId !== "living"); })).toContain("window"));
  it("stairs out of line", () => expect(broken((p) => { room(p, "stair", 1).shape.y += 0.4; })).toContain("stairs"));
  it("coverage", () => expect(broken((p) => { p.maxCoverage = 0.1; })).toContain("coverage"));
  it("door with no room to swing", () => expect(broken((p) => { g(p).doors.find((d) => d.swing)!.width = 5; })).toContain("door-swing"));
  it("bedroom reached only through the kitchen", () => expect(broken((p) => {
    const s = p.buildings[0]!.storeys[1]!; const bed = s.rooms.find((r) => r.type === "master")!;
    s.rooms.find((r) => r.type === "hall")!.type = "kitchen"; void bed;
  })).toContain("bedroom-access"));
  it("outbuilding too close", () => expect(broken((p) => { for (const r of p.buildings[1]!.storeys[0]!.rooms) r.shape.y -= 6; })).toContain("bq-gap"));
});

describe("rules files", () => {
  it.each(RULE_SETS.map((r) => [r.id, r] as const))("%s is valid", (_, r) => { expect(() => RuleSetSchema.parse(r)).not.toThrow(); });
  it("lists every state and marks the assumed ones", () => {
    expect(new Set(STATE_OPTIONS.map((s) => s.value)).size).toBe(STATE_OPTIONS.length);
    expect(STATE_OPTIONS.filter((s) => s.value.startsWith("other:"))).toHaveLength(34);
    expect(Object.values(getRuleSet("other:Kano").rules).every((r) => r.status === "unverified")).toBe(true);
  });
  it("never passes a check on an unverified figure", () => {
    const [p] = plans({ ruleSet: "other:Kano" });
    for (const c of checkPlan(p!)) if (c.rule && c.rule.status !== "verified") expect(c.status).not.toBe("pass");
  });
  it("calls no Lagos figure verified until someone has read the full document", () => {
    for (const id of ["lagos", "lagos-vi"]) for (const [k, r] of Object.entries(getRuleSet(id).rules)) expect(r.status, `${id} ${k}`).toBe(/quoted extracts/.test(r.source) ? "quoted" : "unverified");
    const c = checkPlan(plans({ ruleSet: "lagos" })[0]!).find((q) => q.id === "setbackFront")!;
    expect([c.status, c.rule!.status]).toEqual(["pass", "quoted"]);
  });
  it("names the document behind every checked set", () => { for (const r of RULE_SETS) if (r.id !== "other") expect(r.regulation).toMatch(/regulations$/); });
  it.each([["ekiti", 0.5], ["ekiti-gra", 0.3]] as const)("%s draws to its own setbacks and coverage, and fails nothing", (ruleSet, cover) => {
    for (const o of [{ w: 50, d: 100 }, { w: 60, d: 120, houseType: "duplex", bedrooms: 4 }] as const) for (const p of plans({ ...o, ruleSet })) {
      expect(p.setbacks).toEqual({ front: 6, rear: 1.8, left: 1.8, right: 1.8 });
      expect(coverage(p)).toBeLessThanOrEqual(cover + 1e-6);
      const c = checkPlan(p);
      expect(c.filter((q) => q.status === "fail")).toEqual([]);
      expect(c.find((q) => q.id === "setbackSide")!.status).toBe("pass");
      expect(c.find((q) => q.id === "softLandscaping")!.status).toBe("warning");
    }
  });
  it("Victoria Island needs 9 m at the front", () => expect(effectiveRules(brief({ ruleSet: "lagos-vi" })).setbacks.front).toBe(9));
});

describe("helpers", () => {
  it("does not repeat splits of identical bedrooms", () => {
    const u = [2, 3, 4].map((i) => ({ id: `bed${i}`, type: "bedroom" as const, name: `Bedroom ${i}` }));
    expect(splits(u, 2)).toHaveLength(4);
  });
  it("shares out a length exactly", () => {
    const a = allocate(10, [{ min: 2, pref: 3, max: 5 }, { min: 1, pref: 2, max: 3 }, { min: 2, pref: 3, max: 6 }])!;
    expect(a.reduce((x, y) => x + y)).toBeCloseTo(10, 6);
    expect(allocate(20, [{ min: 1, pref: 2, max: 3 }])).toBeNull();
  });
  it("gross area of a plain box matches the outside dimensions", () => {
    const box = plans({ bedrooms: 3 }).flatMap((p) => mainBuilding(p).storeys);
    for (const s of box) expect(grossArea(s)).toBeGreaterThan(s.rooms.filter((r) => r.type !== "court").reduce((t, r) => t + r.shape.w * r.shape.h, 0));
  });
});
