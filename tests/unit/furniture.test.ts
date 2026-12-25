import { describe, expect, it } from "vitest";
import { storeySheet } from "@/draw/storey";
import { toSvg } from "@/draw/svg";
import { extent, fitsLine, furnish, roomFloor, walkable } from "@/engine/furniture";
import { generate } from "@/engine/generate";
import { inside, overlaps } from "@/engine/geometry";
import type { Plan, Room, Storey } from "@/engine/model";
import { furnitureLayers } from "@/three/furniture";
import { decodeBrief } from "@/lib/share";
import { randomBrief } from "../random-briefs";

const plans: { tag: string; plan: Plan }[] = [];
for (let i = 0; i < 40; i++) { const r = generate(randomBrief(i)); if (r.ok) for (const plan of r.plans) plans.push({ tag: `brief ${i} ${plan.concept.key}`, plan }); }
// The shapes for shallow and narrow land are rare in random briefs.
for (const c of ["50x60ft_b_n_lagos_d3_1", "60x60ft_b_n_lagos_d5_4", "120x60ft_b_n_lagos_b3_1", "45x90ft_b_n_lagos_b3_1", "100x50ft_b_n_lagos_b2_1", "120x50ft_b_n_lagos_b3_2"]) { const r = generate(decodeBrief(`1_${c}_1_5`)!.brief); if (!r.ok) throw new Error(c); for (const plan of r.plans) plans.push({ tag: c, plan }); }
const each = (f: (s: Storey, r: Room, tag: string) => void) => { for (const { tag, plan } of plans) for (const b of plan.buildings) for (const s of b.storeys) for (const r of s.rooms) f(s, r, `${tag} ${b.id} ${s.name} ${r.name}`); };
const items = (s: Storey, r: Room) => furnish(s).filter((i) => i.room === r.id);
// Things the owner brings in. Fittings such as the shower keep their own rules.
const standing = (s: Storey, r: Room) => items(s, r).filter((i) => !i.flat);

describe("furniture", () => {
  it("has enough plans to mean something", () => expect(plans.length).toBeGreaterThan(60));

  it("stays inside its room, off other furniture and clear of every door", () => {
    each((s, r, tag) => {
      const { clear, busy } = roomFloor(s, r), all = standing(s, r);
      for (const i of items(s, r)) expect(inside(i.rect, clear, 0.012), `${tag}: ${i.kind} inside`).toBe(true);
      all.forEach((a, n) => {
        for (const b of busy) expect(overlaps(a.rect, b, 0.015), `${tag}: ${a.kind} blocks a door`).toBe(false);
        for (const b of all.slice(n + 1)) expect(overlaps(a.rect, b.rect, 0.015), `${tag}: ${a.kind} on ${b.kind}`).toBe(false);
      });
    });
  });

  it("never stops anyone walking from one door to another", () => {
    each((s, r, tag) => {
      if (r.type === "bath" || r.type === "wc" || r.type === "wardrobe") return;
      const { clear, doors } = roomFloor(s, r), solids = standing(s, r);
      if (solids.some((i) => i.loose)) expect(walkable(clear, solids.map((i) => i.rect), doors, []), tag).toBe(true);
    });
  });

  it("keeps wardrobes, shelves and fridges away from windows", () => {
    each((s, r, tag) => {
      const { windows } = roomFloor(s, r);
      for (const i of items(s, r)) if (["wardrobe", "shelf", "fridge"].includes(i.kind)) for (const w of windows) if (w.side === i.side) expect(overlaps(w.rect, i.rect, 0.06), `${tag}: ${i.kind}`).toBe(false);
    });
  });

  it("puts a bed in every bedroom, seats in every living room and a table in every dining room", () => {
    each((s, r, tag) => {
      const has = (k: string) => items(s, r).some((i) => i.kind === k);
      if (r.type === "bedroom" || r.type === "master") { expect(has("bed"), tag).toBe(true); expect(fitsLine(s, r), tag).toMatch(/ft bed/); }
      if (r.type === "living") expect(has("sofa"), tag).toBe(true);
      if (r.type === "dining") expect(has("dining"), tag).toBe(true);
    });
  });

  it("draws the same way every time, and hides without leaving a trace", () => {
    const { plan } = plans[0]!, b = plan.buildings[0]!, s = b.storeys[0]!, copy = structuredClone(s);
    expect(furnish(copy)).toEqual(furnish(s));
    const bare = toSvg(storeySheet(plan, b, s)), full = toSvg(storeySheet(plan, b, s, false, true));
    expect(full.length).toBeGreaterThan(bare.length);
    for (const { plan: p } of plans.slice(0, 20)) for (const x of p.buildings) for (const y of x.storeys) expect(toSvg(storeySheet(p, x, y, false, true))).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("has solid boxes in 3D that stay under the ceiling", () => {
    for (const { tag, plan } of plans) for (const l of furnitureLayers(plan, true)) {
      const s = plan.buildings.find((b) => b.kind === l.building)!.storeys.find((q) => q.level === l.level)!;
      for (const b of l.boxes) { expect(Math.min(b.w, b.h, b.d), tag).toBeGreaterThan(0); expect(b.y - b.h / 2, tag).toBeGreaterThanOrEqual(s.elevation - 0.001); expect(b.y + b.h / 2, tag).toBeLessThan(s.elevation + s.ceiling); }
    }
  });

  it("measures items along their own back", () => {
    each((s, r) => { for (const i of items(s, r)) if (i.kind === "wardrobe") expect(extent(i).d).toBeCloseTo(0.6, 5); });
  });
});

describe("walkable", () => {
  const room = { x: 0, y: 0, w: 3, h: 3 }, doors = [{ x: 0.5, y: 0 }, { x: 0.5, y: 3 }];
  it("finds a way past, and says no when there is none", () => {
    expect(walkable(room, [{ x: 0, y: 1, w: 2.2, h: 1 }], doors, [])).toBe(true);
    expect(walkable(room, [{ x: 0, y: 1, w: 2.6, h: 1 }], doors, [])).toBe(false);
  });
  it("asks for each goal", () => {
    const shut = [{ x: 1.5, y: 0, w: 0.1, h: 3 }];
    expect(walkable(room, shut, doors, [[{ x: 0.3, y: 1, w: 0.6, h: 0.6 }]])).toBe(true);
    expect(walkable(room, shut, doors, [[{ x: 2, y: 1, w: 0.6, h: 0.6 }]])).toBe(false);
  });
});
