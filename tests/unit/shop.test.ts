import { describe, expect, it } from "vitest";
import { EXT, FT, SHOP, shopDepth, type Brief, type Plan } from "@/engine/model";
import { actualSetbacks, checkPlan } from "@/engine/checks";
import { generate } from "@/engine/generate";
import { covered, frontOf, gapBetween, grow, mainBuilding, overlaps } from "@/engine/geometry";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import { effectiveRules, getRuleSet } from "@/rules";
import { quantities } from "@/cost/quantities";
import { siteSheet } from "@/draw/site";
import { buildModel } from "@/three/build";
import { decodeBrief, encodeBrief } from "@/lib/share";
import { schedule } from "@/lib/schedule";
import { ask } from "@/lib/ask";
import { moveWalls } from "@/engine/edit";

const brief = (over: Partial<Brief> = {}, w = 50, d = 100): Brief => ({
  plot: { kind: "rect", width: w * FT, depth: d * FT, unit: "ft" }, roadSide: "bottom", north: 0, northKnown: true, ruleSet: "lagos",
  houseType: "duplex", bedrooms: 4, ensuites: 2, parking: 2, features: ["visitorsToilet", "store", "shop"], ...over,
});
const plans = (b: Brief): Plan[] => { const r = generate(b); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans; };
const shopOf = (p: Plan) => p.buildings.find((b) => b.kind === "shop")!;
const item = (p: Plan, id: string) => p.site.find((i) => i.id === id)!;

const CASES: [string, Brief][] = [
  ["duplex, 50 x 100 ft", brief()],
  ["bungalow, 60 x 120 ft", brief({ houseType: "bungalow", bedrooms: 3, ensuites: 1 }, 60, 120)],
  ["two flats, 60 x 120 ft", brief({ houseType: "flats", bedrooms: 3, ensuites: 1, parking: 4 }, 60, 120)],
  ["Ekiti, 50 x 100 ft", brief({ ruleSet: "ekiti", bedrooms: 3, ensuites: 1 })],
  ["Anambra, 60 x 120 ft", brief({ ruleSet: "anambra" }, 60, 120)],
  ["with everything outside, 70 x 140 ft", brief({ features: ["visitorsToilet", "store", "bq", "gatehouse", "generator", "borehole", "overheadTank", "septic", "outdoorKitchen", "shop"] }, 70, 140)],
  ["semi-detached, 50 x 100 ft", brief({ attached: "left" })],
  ["uneven sides", brief({ bedrooms: 3, plot: { kind: "quad", width: 50 * FT, depth: 120 * FT, unit: "ft", sides: { back: 60 * FT, right: 110 * FT, corner: "left" } } })],
];

describe.each(CASES)("a shop in front: %s", (_, b) => {
  const all = plans(b);
  it("passes every hard rule and stays a valid file", () => {
    for (const p of all) { expect(validatePlan(p)).toEqual([]); expect(PlanSchema.safeParse(p).success).toBe(true); }
  });
  it("opens to the road and has its own back door", () => {
    for (const p of all) {
      const s = shopOf(p).storeys[0]!, q = s.rooms[0]!.shape, shutter = s.doors.find((d) => d.kind === "shutter")!, back = s.doors.find((d) => d.kind === "back")!;
      expect(shutter.at.y).toBeCloseTo(q.y, 5);
      expect(shutter.width).toBe(2.4);
      expect(back.at.y).toBeCloseTo(q.y + q.h, 2);
    }
  });
  it("stands at least 3 m in front of the house", () => {
    for (const p of all) {
      const q = grow(shopOf(p).storeys[0]!.rooms[0]!.shape, EXT / 2);
      for (const r of covered(mainBuilding(p).storeys[0]!)) expect(gapBetween(q, r.type === "porch" ? r.shape : grow(r.shape, EXT / 2))).toBeGreaterThanOrEqual(SHOP.gap - 0.13);
      expect(q.y + q.h).toBeLessThan(frontOf(mainBuilding(p)));
    }
  });
  it("keeps the customers' front apart from the family's path, cars and compound", () => {
    for (const p of all) {
      const front = item(p, "shopfront").shape, q = grow(shopOf(p).storeys[0]!.rooms[0]!.shape, EXT / 2);
      expect(front.h).toBeCloseTo(q.y, 1);
      for (const i of p.site) if (!["shopfront", "shopgate"].includes(i.id)) expect(overlaps(front, i.shape, 0.02), `${i.name} is on the shop front`).toBe(false);
      for (const i of p.site) if (i.kind === "path" || i.kind === "drive") expect(overlaps(q, i.shape, 0.02), `${i.name} runs into the shop`).toBe(false);
      // Each side is shut off by a fence, or by the neighbour's wall.
      const fences = p.site.filter((i) => i.kind === "sideFence");
      expect(fences.length).toBe(b.attached && q.x < 0.1 ? 1 : 2);
      for (const f of fences) { expect(f.shape.y).toBe(0); expect(f.shape.h).toBeCloseTo(q.y, 1); }
    }
  });
  it("leads the family's path to the front door", () => {
    for (const p of all) {
      const porch = mainBuilding(p).storeys[0]!.rooms.find((r) => r.type === "porch")!.shape, paths = p.site.filter((i) => i.id === "path" || i.id === "path2");
      expect(paths.some((i) => gapBetween(i.shape, porch) < 0.02)).toBe(true);
    }
  });
  it("draws in 2D and 3D, and is in the list of rooms and the price", () => {
    for (const p of all) {
      expect(JSON.stringify(siteSheet(p))).toContain("SHOP");
      expect(buildModel(p).layers.some((l) => l.building === "shop" && l.kind === "roof")).toBe(true);
      expect(schedule(p).some((f) => f.title === "Shop" && f.rows.length === 1)).toBe(true);
      const q = quantities(p, true);
      expect(q.shutter).toBe(1);
      expect(q.fence).toBeGreaterThan(0);
    }
  });
  it("says that a shop needs permission", () => {
    for (const p of all) expect(checkPlan(p).find((c) => c.id === "shopUse")).toMatchObject({ status: "warning", group: "planning" });
  });
  it("comes back from a link", () => { expect(decodeBrief(encodeBrief(b))!.brief.features).toContain("shop"); });
});

describe("rules for a home with a shop", () => {
  const ekiti = getRuleSet("ekiti").rules, r = (over: Partial<Brief>) => effectiveRules(brief(over));
  it("uses the average of the home and shop figures in Ekiti", () => {
    expect(r({ ruleSet: "ekiti" }).setbacks).toEqual({ front: (6 + 9) / 2, rear: (1.8 + 6) / 2, left: 3.9, right: 3.9 });
    expect(effectiveRules(brief({ ruleSet: "ekiti", features: [] })).setbacks.front).toBe(ekiti.setbackFront.value);
  });
  it("covers less of the plot in Anambra", () => {
    expect(r({ ruleSet: "anambra" }).maxCoverage).toBe(0.4);
    expect(r({ ruleSet: "anambra", features: [] }).maxCoverage).toBe(0.45);
  });
  it("changes nothing in Lagos or where we have no figures", () => {
    for (const ruleSet of ["lagos", "other:Ogun"]) expect(r({ ruleSet })).toEqual(r({ ruleSet, features: [] }));
  });
  it("fails a typed figure that allows less than the mixed rule", () => {
    const p = plans(brief({ ruleSet: "ekiti", bedrooms: 3, ensuites: 1, ruleOverrides: { setbacks: { front: 6, rear: 1.8, left: 1.8, right: 1.8 }, maxCoverage: 0.5 } }))[0]!;
    expect(checkPlan(p).find((c) => c.id === "setbackFront")!.status).toBe("fail");
  });
  it("measures the front setback to the shop, which is nearest the road", () => {
    const p = plans(brief())[0]!, c = checkPlan(p).find((x) => x.id === "setbackFront")!;
    expect(actualSetbacks(p).front).toBeCloseTo(6, 1);
    expect(c.line).toContain("The shop starts 6.00 m");
  });
  it("counts cars beside the house from the house, not from the shop", () => {
    const p = plans(brief({ ruleSet: "anambra" }, 60, 120))[0]!, from = frontOf(mainBuilding(p));
    for (const i of p.site.filter((x) => x.kind === "parking")) expect(i.shape.y).toBeGreaterThanOrEqual(from - 0.02);
    expect(checkPlan(p).find((c) => c.id === "parkingPerDwelling")!.status).toBe("pass");
  });
});

describe("when the shop does not fit, or changes", () => {
  it("offers the same house without it", () => {
    const r = generate(brief({ bedrooms: 3, ensuites: 1, parking: 1 }, 40, 80));
    if (r.ok) throw new Error("fits");
    expect(r.reasons.join(" ")).toContain("once the shop and the 3 m behind it are taken off");
    expect(r.suggestions[0]!.label).toBe("Leave out the shop");
    expect(generate(r.suggestions[0]!.brief).ok).toBe(true);
  });
  it("offers to leave out the shop and the boys' quarters together", () => {
    const r = generate(brief({ bedrooms: 3, ensuites: 1, parking: 1, features: ["bq", "shop"] }, 40, 80));
    expect(!r.ok && r.suggestions.map((s) => s.label)).toContain("Leave out the shop and the boys' quarters");
  });
  it("takes the same depth it promises", () => {
    const [a, b] = [plans(brief())[0]!, plans(brief({ features: ["visitorsToilet", "store"] }))[0]!];
    expect(frontOf(mainBuilding(a)) - frontOf(mainBuilding(b))).toBeCloseTo(shopDepth(a.brief), 1);
  });
  it("does not let the front wall come closer to the shop", () => {
    const p = plans(brief({}, 60, 120))[0]!, living = mainBuilding(p).storeys[0]!.rooms.find((r) => r.type === "living")!;
    const r = moveWalls(p, [{ level: 0, room: living.id, side: "front", by: 60 }]);
    expect(r).toMatchObject({ ok: false, why: "The house would be less than 3 m from the shop." });
  });
  it("adds and removes the shop from a typed request", () => {
    const home = plans(brief({ features: ["store"] }))[0]!, shop = plans(brief())[0]!;
    for (const t of ["add a shop", "I want a shop in front", "put a kiosk"]) { const r = ask(t, home); expect(r.kind === "redraw" && r.brief.features).toContain("shop"); }
    const gone = ask("remove the shop", shop);
    expect(gone.kind === "redraw" && gone.brief.features).not.toContain("shop");
    expect(ask("add a store", plans(brief({ features: [] }))[0]!)).toMatchObject({ kind: "redraw", brief: { features: ["store"] } });
    expect(ask("add two shops", home)).toMatchObject({ kind: "no" });
    expect(ask("make the shop bigger", shop)).toMatchObject({ kind: "no" });
  });
  it("does what it can on this plan first, and says what is left", () => {
    const r = ask("make the kitchen 1 ft wider and add a shop", plans(brief({ houseType: "bungalow", bedrooms: 3, ensuites: 1, features: ["store"] }, 60, 120))[0]!);
    expect(r.kind === "done" && r.but).toContain("with a shop in front");
  });
});
