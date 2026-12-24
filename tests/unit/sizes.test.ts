import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { checkPlan } from "@/engine/checks";
import { clearRect } from "@/engine/geometry";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import { SIZE_CHOICES, SIZED_ROOMS, type SizedRoom } from "@/engine/sizes";
import { FT, type Brief, type Plan } from "@/engine/model";
import { mainRooms } from "@/lib/schedule";
import { decodeBrief, encodeBrief } from "@/lib/share";
import { brief, type O } from "../briefs";
import { fuzz } from "../fuzz";

const run = (o: O) => generate(brief(o));
const plans = (o: O): Plan[] => { const r = run(o); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans; };
/** Measured here from the drawing, not with the engine's own check. */
const reaches = (p: Plan, type: SizedRoom, [a, b]: readonly [number, number]) => p.buildings[0]!.storeys.flatMap((s) => s.rooms.filter((r) => r.type === type).map((r) => clearRect(s, r)))
  .every((c) => Math.min(c.w, c.h) > a * FT - 0.012 && Math.max(c.w, c.h) > b * FT - 0.012);

describe("room sizes a family asks for", () => {
  for (const room of SIZED_ROOMS) it(`draws every ${room} size on offer`, () => {
    for (const size of SIZE_CHOICES[room]) {
      let drawn = 0;
      for (const o of [{ houseType: "bungalow", bedrooms: 3 }, { houseType: "duplex", bedrooms: 4 }] as const) {
        const r = run({ w: 60, d: 120, ...o, roomSizes: { [room]: [...size] } });
        if (!r.ok) continue;
        for (const p of r.plans) { drawn++; expect(reaches(p, room, size), `${room} ${size} ${p.id}`).toBe(true); expect(validatePlan(p)).toEqual([]); expect(checkPlan(p).find((c) => c.id === "asked")!.status).toBe("pass"); }
      }
      // A size nobody can get must not be on the list.
      expect(drawn, `${room} ${size}`).toBeGreaterThan(0);
    }
  });
  it("keeps the sizes together, in Anambra too", () => {
    const roomSizes: Brief["roomSizes"] = { living: [16, 18], kitchen: [12, 12], master: [14, 14], bedroom: [12, 12] };
    for (const ruleSet of ["lagos", "anambra"]) for (const p of plans({ w: 100, d: 100, ruleSet, ensuites: 2, roomSizes })) {
      for (const r of SIZED_ROOMS) expect(reaches(p, r, roomSizes[r]!), `${ruleSet} ${r}`).toBe(true);
      expect(checkPlan(p).filter((c) => c.status === "fail")).toEqual([]);
      expect(PlanSchema.parse(JSON.parse(JSON.stringify(p))).brief.roomSizes).toEqual(roomSizes);
    }
  });
  it("says so when they do not fit, and offers the smallest change first", () => {
    const r = run({ w: 50, d: 100, roomSizes: { living: [20, 22], master: [12, 14] } });
    expect(r.ok).toBe(false); if (r.ok) return;
    expect(r.reasons.join(" ")).toContain("living room 20 x 22 ft");
    expect(r.suggestions[0]!.label).toBe("Use our usual size for the living room");
    expect(r.suggestions[0]!.brief.roomSizes).toEqual({ master: [12, 14] });
  });
  it("lists the same rooms for every plan, so two can sit side by side", () => {
    const one = mainRooms(plans({ bedrooms: 1 })[0]!), four = mainRooms(plans({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, extra: ["bq"] })[0]!);
    expect(one.map((r) => r.label)).toEqual(four.map((r) => r.label)); expect(one[3]!.size).toBeNull();
    // The boys' quarters room is the smallest bedroom on the plot, but it is not in the house.
    for (const r of four) { const [a, b] = r.size!.split(" x ").map(Number); expect(a! * b!, r.label).toBeGreaterThan(7.9); expect(a!).toBeLessThanOrEqual(b!); }
  });
  it("leaves no trace on the next plan", () => {
    const plain = JSON.stringify(run({})); run({ roomSizes: { living: [18, 20], bedroom: [14, 16] } });
    expect(JSON.stringify(run({}))).toBe(plain);
  });
  it("travels in the link, and old links read as before", () => {
    const b = brief({ roomSizes: { bedroom: [12, 14], living: [16, 18] } }), code = encodeBrief(b);
    expect(code).toMatch(/_r-l16x18-b12x14$/); expect(decodeBrief(code)!.brief.roomSizes).toEqual({ living: [16, 18], bedroom: [12, 14] });
    const typed = { ...b, ruleOverrides: { setbacks: { front: 4, rear: 3, left: 2, right: 2 }, maxCoverage: 0.5 } };
    expect(decodeBrief(encodeBrief(typed))!.brief).toMatchObject({ ruleOverrides: typed.ruleOverrides, roomSizes: b.roomSizes });
    expect(encodeBrief(brief())).not.toContain("r-"); expect(decodeBrief(encodeBrief(brief()))!.brief.roomSizes).toBeUndefined();
    expect(encodeBrief(brief({ bedrooms: 1, roomSizes: { bedroom: [12, 14] } }))).not.toContain("r-");
    for (const bad of ["r-l99x99", "r-l16x18-l16x18", "r-x16x18", "r-", "r-l16x18-"]) expect(decodeBrief(`${encodeBrief(brief())}_${bad}`), bad).toBeNull();
  });
});

// One to four sizes at a time, over random plots, states and houses.
fuzz(700, 800, undefined, (b, i) => ({ ...b, roomSizes: Object.fromEntries(SIZED_ROOMS.filter((_, k) => (i % 15) + 1 & (1 << k)).map((r, k) => [r, [...SIZE_CHOICES[r][(i + k) % SIZE_CHOICES[r].length]!]])) }));
