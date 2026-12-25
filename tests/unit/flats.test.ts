import { describe, expect, it } from "vitest";
import { checkPlan } from "@/engine/checks";
import { generate } from "@/engine/generate";
import { guards, mainBuilding, overlaps } from "@/engine/geometry";
import type { Brief, Plan } from "@/engine/model";
import { LEAST } from "@/engine/rooms";
import { validatePlan } from "@/engine/validate";
import { ask } from "@/lib/ask";
import { decodeBrief, encodeBrief } from "@/lib/share";
import { houseText } from "@/lib/words";
import { effectiveRules, rulesFor } from "@/rules";
import { buildModel } from "@/three/build";

const brief = (code: string) => decodeBrief(code)!.brief;
const plans = (code: string): Plan[] => { const r = generate(brief(code)); if (!r.ok) throw new Error(`${code}: ${r.reasons.join(" ")}`); return r.plans; };
const COMMON = ["4_50x100ft_b_0_lagos_f2_1_4_5", "4_50x100ft_b_0_lagos_f3_1_2_5", "4_60x120ft_b_0_lagos_f3_1_4_5", "4_100x100ft_b_0_lagos_f3_3_4_5", "4_80x60ft_b_0_lagos_f3_1_4_5", "4_60x120ft_b_0_anambra_f3_1_4_5"];
const line = (p: Plan, id: string) => checkPlan(p).find((c) => c.id === id);

describe("two flats", () => {
  it.each(COMMON)("%s draws two whole homes, one above the other", (code) => {
    for (const p of plans(code)) {
      expect(validatePlan(p)).toEqual([]);
      const [down, over] = mainBuilding(p).storeys as [Plan["buildings"][0]["storeys"][0], Plan["buildings"][0]["storeys"][0]];
      for (const s of [down, over]) {
        const n = (t: string) => s.rooms.filter((r) => r.type === t).length;
        expect([n("living"), n("kitchen"), n("dining"), n("master"), n("bedroom"), n("stair")]).toEqual([1, 1, 1, 1, p.brief.bedrooms - 1, 1]);
        expect(s.rooms.filter((r) => r.type === "bath" && r.servesRoom)).toHaveLength(p.brief.ensuites);
        expect(s.doors.filter((d) => d.kind === "entrance")).toHaveLength(1);
      }
      // Walls stand on walls, and so do the pipes.
      for (const r of over.rooms) expect(r.shape, r.id).toEqual(down.rooms.find((q) => `${q.id}-up` === r.id)!.shape);
      // Nobody upstairs can walk out into the air.
      expect(over.doors.filter((d) => d.between.includes(null))).toEqual([]);
      expect(down.doors.filter((d) => d.kind === "back" && d.between.includes(null)).length).toBeGreaterThan(0);
    }
  });

  it("gives more than one idea on a common plot, and the same ones every time", () => {
    const a = plans(COMMON[2]!);
    expect(a.length).toBeGreaterThan(1);
    expect(JSON.stringify(plans(COMMON[2]!))).toBe(JSON.stringify(a));
  });

  it.each([["4_45x100ft_b_0_lagos_f3_1_4_5", "This plot is too narrow for two flats", /9\.12 m of building width.*the shared stairs/], ["4_30x100ft_b_0_lagos_f2_1_4_5", "This plot is too narrow for two flats", /50 ft/], ["4_100x50ft_b_0_lagos_f2_1_2_5", "This plot is too shallow for two flats", /about 9 m of building depth/], ["4_50x60ft_b_0_lagos_f2_1_2_5", "Two 2-bedroom flats do not fit this plot", /m deep/]] as const)("%s says why two flats do not fit, and offers a home that does", (code, title, why) => {
    const r = generate(brief(code));
    if (r.ok) throw new Error("fits");
    expect(r.title).toBe(title);
    expect(r.reasons.join(" ")).toMatch(why);
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const s of r.suggestions) expect(generate(s.brief).ok, s.label).toBe(true);
  });

  it("fits the narrowest and the shallowest land the form promises, and nothing smaller", () => {
    const b = { ...brief("4_50x100ft_b_0_lagos_f1_0_0_0"), features: [] }, on = (width: number, depth: number) => generate({ ...b, plot: { kind: "rect", width, depth, unit: "m" } }).ok;
    expect([on(LEAST.width.flats + 6.05, 40), on(LEAST.width.flats + 5.9, 40)]).toEqual([true, false]);
    expect([on(40, LEAST.depth.flats + 9.5), on(40, LEAST.depth.flats + 8.9)]).toEqual([true, false]);
  });

  it("puts a low wall round the open sides of the landing and nowhere else", () => {
    const [down, over] = mainBuilding(plans(COMMON[2]!)[0]!).storeys;
    expect(guards(down!)).toEqual([]);
    expect(guards(over!).length).toBeGreaterThan(0);
    for (const q of guards(over!)) for (const r of over!.rooms.filter((x) => x.type !== "porch")) expect(overlaps(q, r.shape), r.id).toBe(false);
    // The 3D house has the same low walls, about waist high.
    const top = buildModel(plans(COMMON[2]!)[0]!).layers.find((l) => l.kind === "storey" && l.level === 1 && l.building === "main")!;
    expect(top.boxes.filter((b) => b.m === "wall" && Math.abs(b.h - 1.2) < 0.001).length).toBeGreaterThanOrEqual(guards(over!).length);
  });

  it("counts cars, toilets and bathrooms for each flat", () => {
    const p = plans("4_60x120ft_b_0_lagos_f3_1_2_5")[0]!, four = plans(COMMON[2]!)[0]!;
    expect(line(p, "parkingPerDwelling")!.status).toBe("fail");
    expect(line(p, "parkingPerDwelling")!.line).toMatch(/two flats need 4/);
    expect(line(four, "parkingPerDwelling")!.status).toBe("pass");
    expect(four.bestFeature + four.compromise).not.toMatch(/(Bedroom \d)(?! in both flats).*\1(?! in both flats)/);
  });

  it("uses the state's own figures for flats, and names the source for the stairs", () => {
    const b = brief(COMMON[5]!), p = plans(COMMON[5]!)[0]!, home = { ...b, houseType: "bungalow" } as Brief;
    expect(rulesFor(b).rules.minKitchenArea!.value).toBe(7.4);
    expect(rulesFor(home).rules.minKitchenArea!.value).toBe(11);
    expect(effectiveRules(b).setbacks).toEqual(effectiveRules(home).setbacks);
    const stairs = line(p, "secondStair")!;
    expect(stairs.status).toBe("pass");
    expect(stairs.rule!.source).toMatch(/regulation 4\(9\), page 6/);
    // No figure was found for Lagos, so it is a warning and not a pass.
    expect(line(plans(COMMON[2]!)[0]!, "secondStair")!.status).toBe("warning");
    expect(line(p, "twoHomes")!.status).toBe("warning");
    expect(checkPlan(plans("4_60x120ft_b_0_lagos_d4_1_2_5")[0]!).some((c) => c.id === "twoHomes" || c.id === "secondStair")).toBe(false);
  });

  it("keeps flats in a link and refuses links that make no sense", () => {
    const b = brief(COMMON[2]!);
    expect([b.houseType, b.bedrooms, houseText(b)]).toEqual(["flats", 3, "Two 3-bedroom flats"]);
    expect(encodeBrief(b)).toBe(COMMON[2]);
    expect(decodeBrief("4_60x120ft_b_0_lagos_f5_1_4_5")).toBeNull();
    const shared = encodeBrief({ ...brief("4_40x100ft_b_0_lagos_d3_1_2_5"), attached: "left" });
    expect(decodeBrief(shared)).not.toBeNull();
    expect(decodeBrief(shared.replace("_d3_", "_f3_"))).toBeNull();
  });

  it("changes one flat when the words say which", () => {
    const p = plans(COMMON[2]!)[0]!, says = (t: string) => { const r = ask(t, p); return "says" in r ? r.says : r.kind; };
    const both = ask("kitchen 1 ft wider", p);
    expect(both.kind === "choose" && both.choices.map((c) => c.label)).toEqual(["Kitchen, ground floor", "Kitchen, first floor"]);
    for (const [t, level] of [["make bedroom 2 upstairs 1 ft deeper", 1], ["downstairs bedroom 2 1 ft deeper", 0], ["ground floor flat bedroom 2 1 ft deeper", 0]] as const) {
      const r = ask(t, p);
      if (r.kind !== "done") throw new Error(`${t}: ${r.kind}`);
      const now = mainBuilding(r.ways[0]!.plan).storeys, was = mainBuilding(p).storeys;
      expect(now[level]!.rooms, t).not.toEqual(was[level]!.rooms);
      expect(now[1 - level]!.rooms, t).toEqual(was[1 - level]!.rooms);
    }
    expect(says("5 bedrooms")).toMatch(/up to 4 bedrooms each/);
    expect(says("make it a block of 6 flats")).toMatch(/two flats, one upstairs/);
    expect(says("study bigger")).toMatch(/^These flats have no study/);
    const d = plans("4_60x120ft_b_0_lagos_d4_3_2_5")[0]!, to = ask("make it two 3-bedroom flats", d);
    expect(to.kind === "redraw" && encodeBrief(to.brief)).toBe("4_60x120ft_b_0_lagos_f3_3_4_5");
  });
});
