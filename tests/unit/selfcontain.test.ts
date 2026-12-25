import { describe, expect, it } from "vitest";
import { estimate, DEFAULTS } from "@/cost/estimate";
import { checkPlan } from "@/engine/checks";
import { doorLabel, movable, moveWalls } from "@/engine/edit";
import { standing } from "@/engine/doors";
import { furnish } from "@/engine/furniture";
import { generate } from "@/engine/generate";
import { clearArea, mainBuilding } from "@/engine/geometry";
import { BEDS, homes, isBed, type Brief, type Plan } from "@/engine/model";
import { LEAST } from "@/engine/rooms";
import { validatePlan } from "@/engine/validate";
import { ask, examples } from "@/lib/ask";
import { toHouse, toRooms } from "@/lib/retype";
import { mainRooms } from "@/lib/schedule";
import { decodeBrief, encodeBrief } from "@/lib/share";
import { houseText } from "@/lib/words";
import { buildModel } from "@/three/build";

const brief = (code: string) => decodeBrief(code)!.brief;
const plans = (code: string): Plan[] => { const r = generate(brief(code)); if (!r.ok) throw new Error(`${code}: ${r.reasons.join(" ")}`); return r.plans; };
const line = (p: Plan, id: string) => checkPlan(p).find((c) => c.id === id);
const COMMON: [string, number][] = [
  ["4_50x100ft_b_0_lagos_s4_0_2_0", 4], ["4_50x100ft_b_0_lagos_s5_0_2_0", 5], ["4_50x100ft_r_90_lagos_s3_0_1_0", 3], ["4_60x120ft_b_0_lagos_s7_0_2_0", 7], ["4_100x100ft_b_0_lagos_s8_0_4_0", 8],
  ["4_50x100ft_b_0_ekiti_s4_0_2_0", 4], ["4_60x120ft_b_0_anambra_s5_0_2_0", 5], ["4_100x50ft_b_0_lagos_s4_0_2_0", 4],
];

describe("self-contain rooms", () => {
  it.each(COMMON)("%s gives every room a front door, a kitchen and a bathroom of its own", (code, n) => {
    for (const p of plans(code)) {
      expect(validatePlan(p)).toEqual([]);
      const b = mainBuilding(p), s = b.storeys[0]!, beds = s.rooms.filter((r) => isBed(r.type));
      expect([b.storeys.length, beds.length, homes(p.brief)]).toEqual([1, n, n]);
      expect(beds.map((r) => r.name).sort()).toEqual(Array.from({ length: n }, (_, i) => `Room ${i + 1}`));
      for (const r of beds) {
        const mine = [r.id, ...s.rooms.filter((q) => q.servesRoom === r.id).map((q) => q.id)], own = (t: string) => s.rooms.filter((q) => q.servesRoom === r.id && q.type === t).length;
        expect([own("kitchen"), own("bath")], r.name).toEqual([1, 1]);
        expect(s.doors.filter((d) => d.kind === "entrance" && d.between.includes(r.id)), r.name).toHaveLength(1);
        // No door joins one home to the next.
        for (const d of s.doors.filter((q) => q.kind === "door")) expect(d.between.filter((x) => mine.includes(x!)).length % 2, `${r.name} ${d.id}`).toBe(0);
        expect(s.windows.some((w) => s.walls.find((q) => q.id === w.wallId)!.rooms.includes(r.id)), r.name).toBe(true);
      }
    }
  });

  it("draws a bed in every room, and a toilet in every home and never two", () => {
    for (const [code] of COMMON) for (const p of plans(code)) {
      const s = mainBuilding(p).storeys[0]!, items = furnish(s);
      for (const r of s.rooms.filter((q) => isBed(q.type))) {
        const mine = s.rooms.filter((q) => q.servesRoom === r.id).map((q) => q.id), has = (k: string, ids: string[]) => items.filter((i) => i.kind === k && ids.includes(i.room)).length;
        expect([has("bed", [r.id]), has("wc", mine), has("shower", mine)], `${code} ${p.concept.key} ${r.name}`).toEqual([1, 1, 1]);
      }
    }
  });

  it("keeps the toilet and the shower apart where the state asks for it", () => {
    const names = (code: string) => new Set(mainBuilding(plans(code)[0]!).storeys[0]!.rooms.map((r) => r.name));
    for (const c of ["4_50x100ft_b_0_ekiti_s4_0_2_0", "4_60x120ft_b_0_anambra_s5_0_2_0"]) { expect(names(c).has("Shower") && names(c).has("Toilet") && !names(c).has("Bathroom"), c).toBe(true); expect(line(plans(c)[0]!, "apartToilet")!.status).toBe("pass"); }
    expect(names("4_50x100ft_b_0_lagos_s4_0_2_0").has("Bathroom")).toBe(true);
    expect(line(plans("4_50x100ft_b_0_lagos_s4_0_2_0")[0]!, "apartToilet")).toBeUndefined();
  });

  it("uses the state's room sizes", () => {
    const least = (code: string, type: string) => Math.min(...plans(code).flatMap((p) => { const s = mainBuilding(p).storeys[0]!; return s.rooms.filter((r) => r.type === type).map((r) => clearArea(s, r)); }));
    expect(least("4_60x120ft_b_0_anambra_s5_0_2_0", "kitchen")).toBeGreaterThanOrEqual(7.4);
    expect(least("4_50x100ft_b_0_lagos_s5_0_2_0", "kitchen")).toBeGreaterThanOrEqual(5.4);
    expect(least("4_50x100ft_b_0_ekiti_s4_0_2_0", "bedroom")).toBeGreaterThanOrEqual(10.8);
  });

  it("says plainly what the rules may not allow", () => {
    const ek = plans("4_50x100ft_b_0_ekiti_s4_0_2_0")[0]!, gra = plans("4_100x100ft_b_0_ekiti-gra_s4_0_4_0")[0]!, la = plans("4_50x100ft_b_0_lagos_s4_0_2_0")[0]!;
    expect(line(ek, "homesOnPlot")).toMatchObject({ status: "warning", line: expect.stringMatching(/36 homes on a hectare, which is 1 on this plot\. This plan has 4\..*ground floor for cars/) });
    expect(line(gra, "homesOnPlot")).toMatchObject({ status: "warning", line: expect.stringMatching(/1 home on a plot/) });
    expect(line(la, "homesOnPlot")).toBeUndefined();
    expect(line(la, "roomsToLet")!.line).toMatch(/do not allow 4 homes on one plot/);
    expect(line(la, "parkingPerDwelling")).toMatchObject({ status: "warning", line: expect.stringMatching(/which would be 8 here/) });
    expect(line(ek, "parkingPerDwelling")!.line).toMatch(/need 4 for each floor/);
    expect(line(ek, "visitors")).toBeUndefined();
  });
  it("holds two flats to the same rule on homes for each hectare", () => {
    expect(line(plans("4_50x100ft_b_0_ekiti_f2_1_4_0")[0]!, "homesOnPlot")).toMatchObject({ status: "warning", line: expect.stringMatching(/This plan has 2/) });
    expect(line(plans("4_100x100ft_b_0_ekiti_f2_1_4_0")[0]!, "homesOnPlot")!.status).toBe("pass");
    expect(line(plans("4_60x120ft_b_0_ekiti_d4_2_2_0")[0]!, "homesOnPlot")).toBeUndefined();
  });

  it("explains what does not fit, and every idea it offers does", () => {
    for (const [code, title] of [["4_50x100ft_b_0_lagos_s8_0_2_0", /^8 self-contain rooms do not fit/], ["4_36x100ft_b_0_lagos_s3_0_1_0", /too narrow for self-contain rooms/], ["4_100x45ft_b_0_lagos_s3_0_1_0", /too shallow for self-contain rooms/]] as const) {
      const r = generate(brief(code)); if (r.ok) throw new Error(`${code} fits`);
      expect(r.title).toMatch(title);
      for (const s of r.suggestions) expect(generate(s.brief).ok, s.label).toBe(true);
      expect(new Set(r.suggestions.map((s) => s.label)).size).toBe(r.suggestions.length);
      expect(r.reasons.join(" ")).not.toMatch(/\bhouse\b/);
    }
    const r = generate(brief("4_50x100ft_b_0_lagos_s8_0_2_0")); expect(!r.ok && r.suggestions[0]!.label).toMatch(/^Build \d rooms$/);
  });
  it("fits the narrowest land the form promises, and nothing smaller", () => {
    const b = { ...brief("4_50x100ft_b_0_lagos_s2_0_0_0") }, on = (width: number, depth: number) => generate({ ...b, plot: { kind: "rect", width, depth, unit: "m" } }).ok;
    expect([on(LEAST.width.selfcontain + 6.02, 40), on(LEAST.width.selfcontain + 5.9, 40)]).toEqual([true, false]);
    expect([on(40, LEAST.depth.selfcontain + 9.02), on(40, LEAST.depth.selfcontain + 8.9)]).toEqual([true, false]);
  });

  it("keeps rooms in a link and refuses links that make no sense", () => {
    const code = "4_50x100ft_b_0_lagos_s4_0_2_0", b = brief(code);
    expect([b.houseType, b.bedrooms, houseText(b), encodeBrief(b)]).toEqual(["selfcontain", 4, "4 self-contain rooms", code]);
    for (const bad of ["s1_0", "s9_0", "s4_2", "b5_0", "b8_1", "d6_1", "f5_1"]) expect(decodeBrief(`4_50x100ft_b_0_lagos_${bad}_2_0`), bad).toBeNull();
    // A study belongs to a house, and so does a wall shared with the neighbour.
    const study = encodeBrief({ ...brief("4_50x100ft_b_0_lagos_b3_1_2_0"), features: ["study"] }).split("_").pop();
    expect(decodeBrief(`4_50x100ft_b_0_lagos_s4_0_2_${study}`)).toBeNull();
    expect(encodeBrief({ ...b, attached: "left", ensuites: 3, features: ["study"], roomSizes: { bedroom: [4, 4] } } as Brief)).toBe(code);
  });

  it("goes from a house to rooms and back without losing the house", () => {
    const house: Brief = { ...brief("4_50x100ft_b_0_lagos_d5_3_2_0"), features: ["study", "store", "borehole"], attached: "left" }, rooms = toRooms(house);
    expect(rooms).toMatchObject({ houseType: "selfcontain", bedrooms: 4, ensuites: 0, features: ["borehole"], parking: 2 });
    expect(rooms.attached).toBeUndefined();
    const back = toHouse({ ...rooms, features: ["borehole", "septic"] }, "duplex", house);
    expect(back).toMatchObject({ houseType: "duplex", bedrooms: 5, ensuites: 3, attached: "left" });
    expect([...back.features].sort()).toEqual(["borehole", "septic", "store", "study"]);
  });

  it("reads typed requests about rooms", () => {
    const p = plans("4_60x120ft_b_0_lagos_s4_0_2_0")[0]!, to = (t: string, q = p) => { const r = ask(t, q); return r.kind === "redraw" ? `${r.brief.houseType} ${r.brief.bedrooms} ${r.brief.parking}` : r.kind === "no" ? r.says : r.kind; };
    expect(["add another room", "add a room", "make it 6 rooms", "remove a room", "2 more rooms", "make it eight self contains", "add one more self-contain", "4 cars"].map((t) => to(t))).toEqual(["selfcontain 5 2", "selfcontain 5 2", "selfcontain 6 2", "selfcontain 3 2", "selfcontain 6 2", "selfcontain 8 2", "selfcontain 5 2", "selfcontain 4 4"]);
    expect(to("make it 12 rooms")).toMatch(/2 to 8/); expect(to("make it 9 rooms")).toMatch(/2 to 8/); expect(to("make it 4 rooms")).toMatch(/like that already/);
    expect(to("add a study")).toMatch(/for a house/); expect(to("make it a 3 bedroom bungalow")).toBe("bungalow 3 2"); expect(to("change it to a duplex")).toBe("duplex 3 2"); expect(to("make the living room bigger")).toMatch(/^These rooms have no living/);
    const d = plans("4_60x120ft_b_0_lagos_d4_3_2_0")[0]!;
    expect(["change it to self contain", "make it 6 self-contain rooms", "I want 5 self contained rooms"].map((t) => to(t, d))).toEqual(["selfcontain 4 2", "selfcontain 6 2", "selfcontain 5 2"]);
    for (const t of examples(p)) expect(["done", "redraw"], `${t}: ${JSON.stringify(ask(t, p)).slice(0, 200)}`).toContain(ask(t, p).kind);
    const r = ask("make room 2 kitchen 1 ft wider", plans("4_60x120ft_b_0_lagos_s5_0_2_0")[0]!); expect(r.kind).toBe("done");
    expect(ask("kitchen 1 ft wider", p).kind).toBe("choose");
  });

  it("moves walls, names doors, and builds the 3D model and the cost", () => {
    const p = plans("4_60x120ft_b_0_lagos_s5_0_2_0")[0]!, b = mainBuilding(p), s = b.storeys[0]!;
    expect(s.doors.filter((d) => d.kind === "entrance").map((d) => doorLabel(s, d)).sort()).toEqual([1, 2, 3, 4, 5].map((n) => `Room ${n} front door`));
    expect(movable(b, 0, "room2").length).toBeGreaterThan(2);
    // A single front door can be hung on its other side, and that survives the link.
    const front = s.doors.find((d) => d.between.includes("room3") && d.kind === "entrance")!, now = standing(s, front); expect(now.hinge).not.toBeNull();
    const swapped = ask("swap the hinge on the room 3 front door", p); expect(swapped.kind).toBe("done");
    if (swapped.kind === "done") { const t = mainBuilding(swapped.ways[0]!.plan).storeys[0]!; expect(standing(t, t.doors.find((d) => d.id === front.id)!).hinge).not.toBe(now.hinge); }
    const wider = moveWalls(p, [{ level: 0, room: "room5", side: "back", by: 30 }]); expect(wider.ok).toBe(true);
    if (wider.ok) expect(validatePlan(wider.plan)).toEqual([]);
    expect(buildModel(p).layers.length).toBeGreaterThan(1);
    const e = estimate(p, DEFAULTS); expect(JSON.stringify(e)).not.toMatch(/NaN|null,"NaN/);
    expect(mainRooms(p).find((r) => r.label === "Smallest room")!.size).toMatch(/^\d/);
    expect(BEDS.selfcontain).toEqual([2, 8]);
  });
});
