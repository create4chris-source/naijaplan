import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { fromCorner, placeable, placeDoor, resetDoors, slide, standing, stretches, toWall } from "@/engine/doors";
import { doorLabel, moveWalls, original } from "@/engine/edit";
import { mainBuilding } from "@/engine/geometry";
import { PlanSchema } from "@/engine/schema";
import { validatePlan } from "@/engine/validate";
import type { DoorMove, Plan } from "@/engine/model";
import { decodeDoors, encodeDoors, shareUrl } from "@/lib/share";
import { readProjectFile, toFile } from "@/lib/projects";
import { brief } from "../briefs";
import { randomBrief } from "../random-briefs";

const duplex = (): Plan => { const r = generate(brief({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, ensuites: 3 })); if (!r.ok) throw new Error(r.title); return r.plans[0]!; };
const at = (p: Plan, id: string, level = 0) => { const s = mainBuilding(p).storeys[level]!, d = s.doors.find((q) => q.id === id)!; return { s, d, now: standing(s, d) }; };
const ok = (r: { ok: true; plan: Plan } | { ok: false; why: string }) => { if (!r.ok) throw new Error(r.why); return r.plan; };
const STORE = "d-kitchen-store";

describe("placing doors", () => {
  it("puts the door exactly where asked, between the same rooms, and leaves the rooms alone", () => {
    const p = duplex(), { now, d, s } = at(p, STORE), to = stretches(s, d)[0]!.to, q = ok(placeDoor(p, { ...now, at: to })), then = at(q, STORE);
    expect(then.now).toEqual({ ...now, at: to });
    expect(then.d.between).toEqual(d.between);
    expect(fromCorner(then.s, then.d) - fromCorner(s, d)).toBeCloseTo((to - now.at) / 100, 5);
    expect(then.s.rooms).toEqual(s.rooms);
    expect(validatePlan(q)).toEqual([]);
    expect(q.notes.at(-1)).toBe("You placed this door after we drew this plan: Kitchen to Store.");
  });
  it("swaps the hinge and the way it opens", () => {
    const p = duplex(), { now } = at(p, STORE), hinge = now.hinge === "start" ? "end" as const : "start" as const, q = ok(placeDoor(p, { ...now, hinge }));
    expect(at(q, STORE).now.hinge).toBe(hinge);
    const r = ok(placeDoor(p, { ...now, into: now.into ? 0 : 1 }));
    expect(at(r, STORE).d.swing!.into).not.toBe(at(p, STORE).d.swing!.into);
  });
  it("is not a change once the door is back where we drew it", () => {
    const p = duplex(), { now } = at(p, STORE), q = slide(p, 0, STORE, now.at > 150 ? -1 : 1).plan!;
    expect(q.edits!.doors).toHaveLength(1);
    expect(ok(placeDoor(q, now))).toEqual(p);
    expect(original(q)).toEqual(p); expect(ok(resetDoors(q))).toEqual(p);
  });
  it("keeps its distance from the corner when a wall moves, and the walls keep their place when the doors go back", () => {
    const p = duplex(), { now } = at(p, STORE), q = ok(placeDoor(p, { ...now, at: now.at + 40 > stretches(at(p, STORE).s, at(p, STORE).d)[0]!.to ? now.at - 40 : now.at + 40 }));
    const moves = [{ level: 0, room: "kitchen", side: "back" as const, by: 20 }], r = ok(moveWalls(q, moves));
    expect(at(r, STORE).now.at).toBe(at(q, STORE).now.at);
    expect(r.edits!.doors).toEqual(q.edits!.doors);
    expect(ok(resetDoors(r))).toEqual(ok(moveWalls(p, moves)));
  });
  it("refuses doors that do not exist, sliding doors and places off the wall", () => {
    const p = duplex(), { now } = at(p, STORE);
    expect(placeDoor(p, { ...now, door: "d-nowhere-store" }).ok).toBe(false);
    expect(placeDoor(p, { ...now, at: 5000 }).ok).toBe(false);
    expect(placeDoor(p, { ...now, side: "left" }).ok).toBe(false);
  });
  it("travels in links and files, and refuses codes that are not doors", async () => {
    const p = duplex(), q = slide(p, 0, STORE, 1).plan ?? slide(p, 0, STORE, -1).plan!, url = shareUrl("https://x.ng", q.brief, q.concept.key, q.edits), code = url.split("&d=")[1]!;
    expect(url).not.toContain("&m=");
    expect(ok(moveWalls(duplex(), [], decodeDoors(code)!))).toEqual(q);
    const f = await readProjectFile(JSON.stringify(toFile("Mine", q)));
    expect(f.ok && f.plan).toEqual(q);
    for (const x of ["", "0.kitchen-store.b", "0.kitchen-store.x.100.sa", "9.kitchen-store.b.100.sa", "0.kitchen-store.b.-5.sa", "0.kitchen-store.b.9999.sa", "0.<b>-x.b.100.sa", `${code}_${code}`, Array(81).fill(code).join("_")]) expect(decodeDoors(x), x).toBeNull();
    const all: DoorMove[] = [{ level: 0, door: "d-out-foyer", side: "front", at: 120, hinge: null, into: 1 }, { level: 1, door: "d-hall-bed2", side: "right", at: 90, hinge: "end", into: 0 }, { level: 1, door: "d-a-b", side: "left", at: 9, hinge: null, into: null }];
    expect(decodeDoors(encodeDoors(all))).toEqual(all);
  });
});

/** Every door on random plans, pushed every way: whatever is allowed must pass every hard rule and come back the same from its link. */
describe("random plans", () => {
  for (const from of [700, 706, 712, 718]) it(`stay sound, briefs ${from} to ${from + 5}`, { timeout: 120_000 }, () => {
    let done = 0, refused = 0, walls = 0;
    for (let i = from; i < from + 6; i++) {
      const r = generate(randomBrief(i)); if (!r.ok) continue;
      for (const p of r.plans) {
        let q = p;
        for (const s of mainBuilding(p).storeys) {
          const names = placeable(s).map((d) => doorLabel(s, d)); expect(new Set(names).size, `${i} ${names.join()}`).toBe(names.length);
          for (const [k, { id }] of placeable(s).entries()) {
            const { s: t, d, now } = at(q, id, s.level), side = stretches(t, d).find((x) => x.side !== now.side)?.side;
            const go = [() => slide(q, s.level, id, 1, 20).plan, () => slide(q, s.level, id, -1, 30).plan, () => { const o = placeDoor(q, { ...now, hinge: now.hinge && (now.hinge === "start" ? "end" : "start") }); return o.ok ? o.plan : null; }, () => { const o = side ? toWall(q, s.level, id, side) : placeDoor(q, { ...now, into: d.between.includes(null) || !d.swing ? now.into : now.into ? 0 : 1 }); return o.ok ? o.plan : null; }][(i + k) % 4]!();
            if (!go) { refused++; continue; }
            done++; q = go;
            expect(validatePlan(q), `${i} ${p.id} ${encodeDoors(q.edits?.doors ?? [])}`).toEqual([]);
            expect(mainBuilding(q).storeys.map((x) => x.doors.map((y) => y.id).sort())).toEqual(mainBuilding(p).storeys.map((x) => x.doors.map((y) => y.id).sort()));
          }
        }
        if (q.edits?.doors?.length) expect(ok(moveWalls(p, [], decodeDoors(encodeDoors(q.edits.doors))!)), `${i} ${p.id}`).toEqual(q);
        const w = moveWalls(q, [{ level: 0, room: "kitchen", side: "back", by: -15 }]); if (w.ok) { walls++; expect(validatePlan(w.plan)).toEqual([]); }
        expect(original(q)).toEqual(p);
        expect(PlanSchema.safeParse(JSON.parse(JSON.stringify(q))).success).toBe(true);
      }
    }
    expect(done).toBeGreaterThan(refused); expect(walls).toBeGreaterThan(0);
    console.log(`placed ${done} doors, refused ${refused}`);
  });
});
