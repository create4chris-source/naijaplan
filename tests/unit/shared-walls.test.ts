/** Homes that stand against a neighbour's: semi-detached on one side, a terrace on both. */
import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { checkPlan } from "@/engine/checks";
import { validatePlan } from "@/engine/validate";
import { moveWalls } from "@/engine/edit";
import { outerRects, sideOf } from "@/engine/geometry";
import { EPS, type Plan } from "@/engine/model";
import { buildModel } from "@/three/build";
import { decodeBrief, encodeBrief } from "@/lib/share";
import { effectiveRules } from "@/rules";
import { quantities } from "@/cost/quantities";

const draw = (code: string) => { const r = generate(decodeBrief(code)!.brief); if (!r.ok) throw new Error(`${code}: ${r.reasons.join(" ")}`); return r.plans; };
const check = (p: Plan, id: string) => checkPlan(p).find((c) => c.id === id);
const CODES = [
  "4_30x60ft_b_n_lagos_d3_1_1_5_w-lr", "4_25x100ft_b_n_lagos_d3_0_1_5_w-lr", "4_25x100ft_b_n_lagos_d3_1_1_5_w-lr", "4_25x100ft_b_n_other-Ogun_d3_2_1_5_w-lr",
  "4_30x100ft_b_n_lagos_b2_0_1_5_w-l", "4_30x100ft_b_n_lagos_d3_1_1_5_w-r", "4_40x60ft_b_n_lagos_d3_1_1_5_w-l", "4_40x60ft_b_n_lagos_d3_1_1_5_w-r", "4_50x50ft_b_n_lagos_b1_0_1_0_w-lr",
];
const plans = new Map(CODES.map((c) => [c, draw(c)]));
const each = (f: (p: Plan, left: boolean, right: boolean) => void) => { for (const l of plans.values()) for (const p of l) f(p, p.brief.attached !== "right", p.brief.attached !== "left"); };

describe("a house that shares a wall", () => {
  it("fits small plots that get nothing on their own", () => {
    for (const c of CODES) expect(generate(decodeBrief(c.replace(/_w-\w+$/, ""))!.brief).ok, c).toBe(false);
    each((p) => expect(validatePlan(p)).toEqual([]));
  });

  it("stands on the shared boundary, and keeps the open side free", () => each((p, left, right) => {
    for (const s of p.buildings[0]!.storeys) {
      const all = outerRects(s).filter((_, i) => s.rooms.filter((r) => r.type !== "court")[i]!.type !== "porch"), l = Math.min(...all.map((r) => r.x)), r = p.plot.width - Math.max(...all.map((q) => q.x + q.w));
      if (left) expect(l).toBeLessThan(0.02); else expect(l).toBeGreaterThan(2.98);
      if (right) expect(r).toBeLessThan(0.1); else expect(r).toBeGreaterThan(2.98);
      expect(Math.min(l, r)).toBeGreaterThan(-0.02);
    }
  }));

  it("has no window or door that looks at the neighbour", () => {
    let seen = 0;
    each((p, left, right) => { for (const s of p.buildings[0]!.storeys) for (const o of [...s.windows, ...s.doors]) {
      const w = s.walls.find((q) => q.id === o.wallId)!;
      if (!w.exterior || !w.rooms.includes(null)) continue;
      const side = sideOf(s.rooms.find((r) => w.rooms.includes(r.id))!, w); seen++;
      if (left) expect(side === "left" && w.a.x < 1.5, `${o.id} of ${p.id}`).toBe(false);
      if (right) expect(side === "right" && p.plot.width - w.a.x < 1.5, `${o.id} of ${p.id}`).toBe(false);
    } });
    expect(seen).toBeGreaterThan(80);
  });

  it("asks about the shared wall instead of failing the side setback", () => each((p, left, right) => {
    expect(check(p, "sharedWall")!.status).toBe("warning");
    expect(check(p, "setbackSide")?.status).toBe(left && right ? undefined : p.brief.ruleSet === "lagos" ? "pass" : "warning");
    expect(!!check(p, "wayRound")).toBe(left && right);
  }));

  it("keeps the wider side open where a state asks for one", () => {
    const plain = effectiveRules({ ruleSet: "anambra" }).setbacks, wide = Math.max(plain.left, plain.right);
    expect(wide).toBeGreaterThan(Math.min(plain.left, plain.right));
    expect(effectiveRules({ ruleSet: "anambra", attached: "right" }).setbacks).toMatchObject({ left: wide, right: 0, front: plain.front });
    expect(effectiveRules({ ruleSet: "anambra", attached: "both" }).setbacks).toMatchObject({ left: 0, right: 0 });
  });

  it("sends rain to the front and the back, never over the neighbour's land", () => each((p, left, right) => {
    const xs = buildModel(p).layers.filter((l) => l.kind === "roof" && l.building === "main").flatMap((l) => [...l.meshes.flatMap((q) => q.positions.filter((_, i) => i % 3 === 0))]);
    expect(xs.length).toBeGreaterThan(10);
    if (left) expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.001);
    if (right) expect(Math.max(...xs)).toBeLessThanOrEqual(p.plot.width + 0.001);
    // A slope that falls to the side has two low corners on that side and rises inwards. A gable stands upright.
    for (const l of buildModel(p).layers) if (l.kind === "roof" && l.building === "main") for (const q of l.meshes) for (let i = 0; i < q.positions.length; i += 9) {
      const c = [0, 3, 6].map((k) => q.positions.slice(i + k, i + k + 3)), low = Math.min(...c.map((v) => v[1]!)), edge = left ? 0 : p.plot.width;
      const foot = c.filter((v) => Math.abs(v[1]! - low) < 0.001 && Math.abs(v[0]! - edge) < 0.12);
      if (foot.length === 2) for (const v of c) expect(Math.abs(v[0]! - edge)).toBeLessThan(0.12);
    }
  }));

  it("does not charge for eaves over the neighbour's land", () => {
    for (const c of ["4_40x60ft_b_n_lagos_d3_1_1_5_w-l", "4_30x60ft_b_n_lagos_d3_1_1_5_w-lr"]) {
      const p = plans.get(c)![0]!, alone = { ...p, brief: { ...p.brief, attached: undefined } }, a = quantities(p, true), b = quantities(alone, true);
      const depth = Math.max(...p.buildings[0]!.storeys.map((s) => { const q = outerRects(s); return Math.max(...q.map((r) => r.y + r.h)) - Math.min(...q.map((r) => r.y)); }));
      const less = (b.roofCover - a.roofCover) * Math.cos((20 * Math.PI) / 180), sides = c.endsWith("lr") ? 2 : 1;
      expect(less).toBeGreaterThan(3 * sides);
      expect(less).toBeLessThan(sides * (depth * 0.6 + 2 * 0.36) + 0.01);
      expect(a.wallOuter).toBe(b.wallOuter);
    }
  });

  it("does not let anyone move the shared wall", () => {
    const p = plans.get("4_40x60ft_b_n_lagos_d3_1_1_5_w-l")![0]!, s = p.buildings[0]!.storeys[0]!, least = Math.min(...s.rooms.map((r) => r.shape.x));
    const room = s.rooms.find((r) => Math.abs(r.shape.x - least) < EPS)!;
    for (const by of [-10, 10]) expect(moveWalls(p, [{ level: 0, room: room.id, side: "left", by }])).toEqual({ ok: false, why: "That wall stands against your neighbour's, so it cannot move." });
  });

  it("travels in the link", () => {
    for (const c of [...CODES, "4_50x100ft_b_n_lagos_b3_1_2_5_6x3x3x3x60_w-r", "4_50x100ft_b_n_lagos_b3_1_2_5_w-l_r-l16x18"]) { const d = decodeBrief(c)!; expect(encodeBrief(d.brief)).toBe(c); expect(d.olderEngine).toBe(false); }
    expect(decodeBrief("4_50x100ft_b_n_lagos_b3_1_2_5")!.brief).not.toHaveProperty("attached");
    for (const bad of ["_w-x", "_w-rl", "_w-", "_w-l_w-r"]) expect(decodeBrief(`4_50x100ft_b_n_lagos_b3_1_2_5${bad}`)).toBeNull();
  });
});

describe("advice for a small plot", () => {
  it("offers to share a wall, and every offer works", () => {
    for (const c of ["4_30x60ft_b_n_lagos_b3_1_1_5", "4_25x100ft_b_n_lagos_b2_1_1_5", "4_40x60ft_b_n_lagos_b3_1_1_5"]) {
      const r = generate(decodeBrief(c)!.brief);
      if (r.ok) throw new Error(c);
      expect(r.suggestions.some((s) => s.brief.attached), c).toBe(true);
      for (const s of r.suggestions) expect(generate(s.brief).ok, `${c}: ${s.label}`).toBe(true);
    }
  });
  it("puts no window in a wall that a typed figure sets on the boundary", () => {
    const [p] = draw("4_50x100ft_b_n_lagos_b3_1_2_5_6x3x0x3x60");
    expect(p!.setbacks.left).toBe(0);
    for (const s of p!.buildings[0]!.storeys) for (const w of s.windows) { const q = s.walls.find((x) => x.id === w.wallId)!; expect(sideOf(s.rooms.find((r) => r.id === w.roomId)!, q) === "left" && q.a.x < 1.6).toBe(false); }
    expect(decodeBrief("3_50x100ft_b_n_lagos_b3_1_2_5_6x3x0x3x60")!.olderEngine).toBe(true);
    expect(decodeBrief("3_50x100ft_b_n_lagos_b3_1_2_5")!.olderEngine).toBe(false);
  });
});
