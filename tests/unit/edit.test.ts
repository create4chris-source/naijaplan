import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { furthest, movable, moveWalls, original, SIDES, tidy } from "@/engine/edit";
import { buildable, builtUpArea, clearRect, footprintArea, mainBuilding, outerRects } from "@/engine/geometry";
import { checkPlan } from "@/engine/checks";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import type { Move, Plan } from "@/engine/model";
import { decodeMoves, encodeMoves, shareUrl } from "@/lib/share";
import { readProjectFile, toFile } from "@/lib/projects";
import { feet, readLength } from "@/lib/words";
import { brief } from "../briefs";
import { randomBrief } from "../random-briefs";

const first = (o: Parameters<typeof brief>[0] = {}): Plan => { const r = generate(brief(o)); if (!r.ok) throw new Error(r.title); return r.plans[0]!; };
const duplex = () => first({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, ensuites: 3 });
const kitchen = (p: Plan) => { const s = mainBuilding(p).storeys[0]!; return clearRect(s, s.rooms.find((r) => r.id === "kitchen")!); };
const go = (p: Plan, m: Move[]) => { const r = moveWalls(p, m); if (!r.ok) throw new Error(r.why); return r.plan; };
/** Any one move that works, for tests that do not care which. */
function anyMove(p: Plan, by = 10): Move {
  const b = mainBuilding(p);
  for (const s of b.storeys) for (const r of s.rooms) for (const { side } of movable(b, s.level, r.id).filter((x) => !x.outside)) { const m = { level: s.level, room: r.id, side, by }; if (moveWalls(p, [m]).ok) return m; }
  throw new Error("nothing moves");
}

describe("moving walls", () => {
  it("moves the wall by exactly what was asked, and the neighbour gives up the same", () => {
    const p = duplex(), before = kitchen(p), s = mainBuilding(p).storeys[0]!;
    const back = movable(mainBuilding(p), 0, "kitchen").find((m) => m.side === "back")!;
    const q = go(p, [{ level: 0, room: "kitchen", side: "back", by: 20 }]), after = mainBuilding(q).storeys[0]!;
    expect(kitchen(q).h).toBeCloseTo(before.h + 0.2, 5);
    expect(kitchen(q).w).toBeCloseTo(before.w, 5);
    for (const b of back.beyond) expect(clearRect(after, after.rooms.find((r) => r.id === b.id)!).h).toBeCloseTo(clearRect(s, b).h - 0.2, 5);
    expect(validatePlan(q)).toEqual([]);
  });
  it("an inside wall never changes the outside, the site or the stairs", () => {
    const p = duplex(), q = go(p, [anyMove(p, 15)]);
    expect(footprintArea(q)).toBeCloseTo(footprintArea(p), 6);
    expect(q.site).toEqual(p.site);
    expect(mainBuilding(q).stairs).toEqual(mainBuilding(p).stairs);
    const zone = buildable(q);
    for (const r of outerRects(mainBuilding(q).storeys[0]!)) expect(r.x).toBeGreaterThanOrEqual(zone.x - 0.13);
  });
  it("knows which walls are on the outside, and never offers the stairs or a court", () => {
    for (const p of [duplex(), first(), first({ w: 100, d: 100 })]) { const b = mainBuilding(p); for (const s of b.storeys) for (const r of s.rooms) {
      const sides = movable(b, s.level, r.id);
      if (["stair", "court"].includes(r.type)) { expect(sides).toEqual([]); continue; }
      for (const m of sides) if (!m.beyond.length || m.beyond.some((x) => ["porch", "balcony", "court"].includes(x.type))) expect(m.outside, `${p.id} ${r.id} ${m.side}`).toBe(true);
    } }
  });
  it("an outside wall makes the house larger, and the floor above comes along", () => {
    const p = duplex(), b = mainBuilding(p), spots = b.storeys[0]!.rooms.flatMap((r) => movable(b, 0, r.id).filter((m) => m.outside && !m.beyond.length).map((m) => ({ level: 0, room: r.id, side: m.side })));
    const works = spots.filter((m) => moveWalls(p, [{ ...m, by: 30 }]).ok);
    expect(works.length).toBeGreaterThan(0);
    for (const m of works) {
      const q = go(p, [{ ...m, by: 30 }]), s = mainBuilding(q).storeys[0]!, was = clearRect(b.storeys[0]!, b.storeys[0]!.rooms.find((r) => r.id === m.room)!), now = clearRect(s, s.rooms.find((r) => r.id === m.room)!);
      expect(now.w + now.h).toBeCloseTo(was.w + was.h + 0.3, 5);
      expect(footprintArea(q)).toBeGreaterThan(footprintArea(p));
      expect(validatePlan(q)).toEqual([]);
      expect(q.notes.at(-1)).toContain(`The built-up area was ${Math.round(builtUpArea(p))} m² and is now ${Math.round(builtUpArea(q))} m².`);
      expect(original(q)).toEqual(p);
    }
  });
  it("stops at the setback and names it", () => {
    const p = duplex(), b = mainBuilding(p), why = new Set<string>();
    for (const r of b.storeys[0]!.rooms) for (const m of movable(b, 0, r.id)) if (m.outside) { const f = furthest(p, [], { level: 0, room: r.id, side: m.side, by: 900 }); if (f.plan) { expect(validatePlan(f.plan)).toEqual([]); if (f.end) expect(moveWalls(p, [{ level: 0, room: r.id, side: m.side, by: f.by + 5 }]).ok).toBe(false); } why.add(f.why!); }
    expect([...why].some((w) => /^The rules here ask you to leave [\d.]+ m (at the front|at the back|on the left|on the right)\.$/.test(w)), [...why].join("\n")).toBe(true);
  });
  it("steps past a size where the doors jam, and says so", () => {
    const r = generate(randomBrief(8)); if (!r.ok) throw new Error(r.title);
    const p = r.plans.find((q) => q.concept.key === "front-back")!, m = { level: 0, room: "living", side: "right" as const, by: 10 };
    expect(moveWalls(p, [m]).ok).toBe(false);
    const near = furthest(p, [], m), on = furthest(near.plan!, near.plan!.edits!.moves, m);
    expect([near.by, near.end]).toEqual([5, false]); expect(near.why).toMatch(/at that size/);
    expect([on.by, on.end]).toEqual([20, false]); expect(on.why).toMatch(/skipped/); expect(validatePlan(on.plan!)).toEqual([]);
  });
  it("opens files saved before outside walls could move", async () => {
    const p = duplex(), q = go(p, [anyMove(p)]), f = JSON.parse(JSON.stringify(toFile("Old", q)));
    delete f.plan.edits.from.stairs; delete f.plan.edits.from.site;
    const r = await readProjectFile(JSON.stringify(f));
    expect(r.ok && original(r.plan)).toEqual(p);
  });
  it("stops with a reason before a room gets too small, and goes as far as it can", () => {
    const p = duplex(), far = moveWalls(p, [{ level: 0, room: "kitchen", side: "back", by: 300 }]);
    expect(far.ok).toBe(false);
    const r = furthest(p, [], { level: 0, room: "kitchen", side: "back", by: 300 });
    expect(r.by).toBeGreaterThan(0); expect(r.by).toBeLessThan(300);
    expect(r.why).toMatch(/would/); expect(validatePlan(r.plan!)).toEqual([]);
    expect(moveWalls(p, [{ level: 0, room: "kitchen", side: "back", by: r.by + 5 }]).ok).toBe(false);
  });
  it("goes back to the first drawing, and joins steps on the same wall", () => {
    const p = duplex(), m = anyMove(p), q = go(p, [m]);
    expect(original(q)).toEqual(p);
    expect(go(q, [])).toEqual(p);
    expect(go(q, [m, { ...m, by: -m.by }])).toEqual(p);
    expect(tidy([m, m, { ...m, by: -5 }])).toEqual([{ ...m, by: 15 }]);
    // A second move is worked out from the first drawing, not from the last one.
    expect(go(q, [m, m]).edits).toEqual(go(p, [{ ...m, by: 20 }]).edits);
  });
  it("tells the truth afterwards: notes, best feature and checks follow the new sizes", () => {
    const p = duplex(), q = go(p, [{ level: 0, room: "kitchen", side: "back", by: 20 }]);
    expect(q.notes.at(-1)).toBe("You moved inside walls after we drew this plan, to change the kitchen.");
    expect(checkPlan(q).find((c) => c.id === "minKitchenArea")!.line).toContain((kitchen(q).w * kitchen(q).h).toFixed(1));
    const asked = first({ w: 60, d: 120, roomSizes: { bedroom: [12, 12] } }), s = mainBuilding(asked).storeys[0]!;
    for (const r of s.rooms.filter((x) => x.type === "bedroom")) for (const { side } of movable(mainBuilding(asked), 0, r.id)) {
      const f = furthest(asked, [], { level: 0, room: r.id, side, by: -40 });
      if (f.plan && Math.min(clearRect(mainBuilding(f.plan).storeys[0]!, mainBuilding(f.plan).storeys[0]!.rooms.find((x) => x.id === r.id)!).w, clearRect(mainBuilding(f.plan).storeys[0]!, mainBuilding(f.plan).storeys[0]!.rooms.find((x) => x.id === r.id)!).h) < 3.6) expect(checkPlan(f.plan).find((c) => c.id === "asked")!.status).toBe("fail");
    }
  });
});

describe("moved walls in links and files", () => {
  it("a link gives the same plan, wall for wall", () => {
    const p = duplex(), m = anyMove(p, 15), q = go(p, [m]), code = new URL(shareUrl("https://x.ng", q.brief, q.concept.key, q.edits!)).hash.split("&m=")[1]!;
    expect(go(duplex(), decodeMoves(code)!)).toEqual(q);
    expect(shareUrl("https://x.ng", p.brief, p.concept.key, { moves: [] })).not.toContain("&m=");
  });
  it("refuses codes that are not moves", () => {
    for (const x of ["", "0.kitchen.b", "0.kitchen.x.10", "9.kitchen.b.10", "0.kitchen.b.0", "0.kitchen.b.9999", "0.<b>.b.10", "0.kitchen.b.10_", Array(201).fill("0.a.l.1").join("_")]) expect(decodeMoves(x), x).toBeNull();
    const m: Move[] = [{ level: 0, room: "kitchen", side: "back", by: 20 }, { level: 1, room: "bed2-bath", side: "left", by: -15 }];
    expect(decodeMoves(encodeMoves(m))).toEqual(m);
    expect(moveWalls(duplex(), [{ level: 0, room: "nowhere", side: "back", by: 20 }]).ok).toBe(false);
    expect(moveWalls(duplex(), [{ level: 0, room: "toString", side: "back", by: 20 }]).ok).toBe(false);
  });
  it("a project file keeps the moves, and a broken first drawing is refused", async () => {
    const p = duplex(), q = go(p, [anyMove(p)]), f = toFile("Mine", q), r = await readProjectFile(JSON.stringify(f));
    expect(r.ok && r.plan).toEqual(q);
    const bad = structuredClone(f); bad.plan.edits!.from.storeys[0]!.rooms[0]!.shape.w += 3;
    expect((await readProjectFile(JSON.stringify(bad))).ok).toBe(false);
  });
  it("reads lengths the way people type them", () => {
    for (const [t, n] of [["3.6", 3.6], ["3,60 m", 3.6], ["12 ft", 3.6576], ["12ft 6in", 3.81], ["12'6\"", 3.81], ["6 in", 0.1524], [" 4 M ", 4]] as const) expect(readLength(t), t).toBeCloseTo(n, 6);
    for (const t of ["", "abc", "-3", "3.6.1", "3 cm"]) expect(readLength(t), t).toBeNull();
    expect(feet(3.6576)).toBe("12 ft"); expect(feet(0.1)).toBe("4 in"); expect(feet(0)).toBe("0 ft"); expect(feet(3.81)).toBe("12 ft 6 in");
  });
});

/** Three walls in a row on random plans: whatever is allowed must still pass every hard rule. */
describe("random plans", () => {
  for (const from of [600, 610, 620, 630]) it(`stay sound, briefs ${from} to ${from + 9}`, { timeout: 120_000 }, () => {
    let done = 0, refused = 0;
    for (let i = from; i < from + 10; i++) {
      const r = generate(randomBrief(i)); if (!r.ok) continue;
      for (const p of r.plans) {
        const s = mainBuilding(p).storeys[i % mainBuilding(p).storeys.length]!, spots = s.rooms.flatMap((q) => movable(mainBuilding(p), s.level, q.id).map((m) => ({ level: s.level, room: q.id, side: m.side })));
        let moves: Move[] = [], now = p;
        for (let k = 0; k < 6 && spots.length; k++) {
          const m = { ...spots[(i * 7 + k * 5) % spots.length]!, by: [10, -25, 40, 5, -10, 65][k]! }, o = moveWalls(now, [...moves, m]), tag = `brief ${i} ${p.id} ${encodeMoves([...moves, m])}`;
          if (!o.ok) { refused++; expect(o.why, tag).toMatch(/^(?!.*(undefined|NaN|null)).{12,}\.$/); continue; }
          done++; moves = o.plan.edits?.moves ?? []; now = o.plan;
          expect(validatePlan(now), tag).toEqual([]);
          expect(now.site.map((x) => x.kind).sort(), tag).toEqual(p.site.map((x) => x.kind).sort());
          for (const st of mainBuilding(now).stairs) for (const f of mainBuilding(now).storeys) expect(f.rooms.find((x) => x.type === "stair")!.shape, tag).toEqual(st.rect);
          expect(mainBuilding(now).storeys.map((x) => x.doors.map((d) => d.id).sort()), tag).toEqual(mainBuilding(p).storeys.map((x) => x.doors.map((d) => d.id).sort()));
          expect(checkPlan(now).filter((c) => c.status === "fail" && !checkPlan(p).some((x) => x.id === c.id && x.status === "fail")).map((c) => c.id).filter((c) => c !== "asked"), tag).toEqual([]);
        }
        expect(original(now), `brief ${i}`).toEqual(p);
        expect(PlanSchema.safeParse(JSON.parse(JSON.stringify(now))).success).toBe(true);
        expect(SIDES.length).toBe(4);
      }
    }
    expect(done).toBeGreaterThan(refused / 3);
    console.log(`moved ${done} walls, refused ${refused}`);
  });
});
