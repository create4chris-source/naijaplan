import { describe, expect, it } from "vitest";
import { cornersOf, gapsTo, groundOf, isSquare, landArea, landEdge, type Quad } from "@/engine/plot";
import { actualSetbacks, checkPlan } from "@/engine/checks";
import { movable, moveWalls } from "@/engine/edit";
import { generate } from "@/engine/generate";
import { covered, grow, mainBuilding, outerRects } from "@/engine/geometry";
import { EXT, FT, type Brief, type Plan } from "@/engine/model";
import { validatePlan } from "@/engine/validate";
import { quantities } from "@/cost/quantities";
import { planPdf } from "@/export/document";
import { readProjectFile, toFile } from "@/lib/projects";
import { decodeBrief, encodeBrief, normalise } from "@/lib/share";
import { facts } from "@/lib/schedule";
import { plotOther, plotText } from "@/lib/words";
import { brief } from "../briefs";
import { heights, landOf, oddBrief, sizeOf } from "../odd-briefs";

const quad = (width: number, depth: number, back: number, right: number, corner: Quad["sides"]["corner"], unit: "ft" | "m" = "m"): Quad => { const k = unit === "ft" ? FT : 1; return { kind: "quad", width: width * k, depth: depth * k, unit, sides: { back: back * k, right: right * k, corner: typeof corner === "number" ? corner * k : corner } }; };
const on = (plot: Quad, o: Parameters<typeof brief>[0] = {}): Brief => ({ ...brief(o), plot });
const first = (b: Brief): Plan => { const r = generate(b); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans[0]!; };
/** Wider at the back than at the road. */
const FAN = quad(45, 100, 75, 108, 121, "ft");

describe("the shape of uneven land", () => {
  it("has the four lengths that were typed, whichever way the shape was fixed", () => {
    for (let i = 0; i < 300; i++) {
      const p = oddBrief(i).plot as Quad, c = cornersOf(p)!, len = (a: number, b: number) => Math.hypot(c[a]!.x - c[b]!.x, c[a]!.y - c[b]!.y);
      expect(c, `odd ${i}`).toBeTruthy();
      for (const [got, want] of [[len(0, 1), p.width], [len(1, 2), p.sides.right], [len(2, 3), p.sides.back], [len(3, 0), p.depth], ...(typeof p.sides.corner === "number" ? [[len(0, 2), p.sides.corner]] : [])]) expect(Math.abs(got! - want!), `odd ${i}`).toBeLessThan(0.02);
      if (p.sides.corner === "left") expect(c[0]!.x).toBe(c[3]!.x);
      if (p.sides.corner === "right") expect(c[1]!.x).toBe(c[2]!.x);
      expect(Math.min(...c.map((q) => q.x))).toBe(0);
      expect([c[0]!.y, c[1]!.y]).toEqual([0, 0]);
    }
  });
  it("is nothing at all when the sides cannot meet, cross over, or fold in", () => {
    expect(cornersOf(quad(15, 30, 12, 18, "left"))).toBeNull(); // too short to reach
    expect(cornersOf(quad(15, 30, 10, 12, "right"))).toBeNull();
    expect(cornersOf(quad(15, 30, 15, 30, 60))).toBeNull();
    expect(cornersOf(quad(15, 30, 15, 30, 14))).toBeNull();
    expect(cornersOf(quad(20, 10, 10, 10.2, 10.2))).toBeNull(); // the back right corner folds into the land
    expect(cornersOf(quad(15, 30, 80, 60, "left"))).toBeNull();
  });
  it("has the area and the fence of its true shape", () => {
    const g = groundOf(on(quad(20, 30, 20, 30, "left")), { front: 6, rear: 3, left: 3, right: 3 })!;
    expect(landArea(g.plot)).toBeCloseTo(600, 1);
    expect(landEdge(g.plot)).toBeCloseTo(100, 1);
    expect(g.zones[0]).toEqual({ x: 3, y: 6, w: 14, h: 21 });
    const t = groundOf(on(quad(20, 20, Math.hypot(20, 10), 30, "left")), { front: 0, rear: 0, left: 0, right: 0 })!;
    expect(landArea(t.plot)).toBeCloseTo(500, 1);
  });
  it("offers no rectangle that crosses a setback, and none that could simply be larger", () => {
    const m = { front: 6, rear: 3, left: 3, right: 3 };
    for (let i = 0; i < 80; i++) {
      const b = oddBrief(i), g = groundOf(b, m)!;
      for (const z of g.zones) {
        if (!z.w) continue;
        const gap = gapsTo(z, g.plot);
        for (const k of ["front", "rear", "left", "right"] as const) expect(gap[k], `odd ${i} ${k}`).toBeGreaterThan(m[k] - 0.001);
        // Pushing the left or the right side out by 5 cm must break something.
        for (const q of [{ ...z, x: z.x - 0.05, w: z.w + 0.05 }, { ...z, w: z.w + 0.05 }]) { const h = gapsTo(q, g.plot); expect((["front", "rear", "left", "right"] as const).some((k) => h[k] < m[k]), `odd ${i}`).toBe(true); }
      }
    }
  });
});

describe("links to uneven land", () => {
  it("keep every side, in feet and in metres", () => {
    for (const p of [FAN, quad(50, 100, 48, 92, "left", "ft"), quad(30.5, 21.35, 27.4, 28.95, "right")]) {
      const b = normalise(on(p)), code = encodeBrief(b);
      expect(decodeBrief(code)?.brief).toEqual(b);
      expect(encodeBrief(decodeBrief(code)!.brief)).toBe(code);
    }
    expect(encodeBrief(on(FAN))).toContain("_45x100x75x108x121ft_");
    expect(encodeBrief(on(quad(50, 100, 48, 92, "left", "ft")))).toContain("_50x100x48x92lft_");
  });
  it("say plain rectangle when that is what was typed", () => {
    const p = quad(50, 100, 50, 100, "right", "ft");
    expect(isSquare(p)).toBe(true);
    expect(encodeBrief(on(p))).toBe(encodeBrief(brief()));
  });
  it("are refused when the land is impossible or half there", () => {
    const ok = "4_50x100x48x92lft_b_0_lagos_b3_1_2_5";
    expect(decodeBrief(ok)).toBeTruthy();
    for (const plot of ["50x100x48lft", "50x100x48x92ft", "50x100lft", "50x100x48x92x110lft", "50x100x48x92x1x2ft", "50x100x10x20lft", "50x100x48x92x500ft", "50x100x..x92lft", "50x100x48x9e9lft", "x50x100x48x92lft"]) expect(decodeBrief(ok.replace("50x100x48x92lft", plot)), plot).toBeNull();
    expect(decodeBrief(`${ok}_w-l`), "a shared wall").toBeNull();
  });
  it("are described going round from the road", () => {
    expect(plotText(on(FAN))).toBe("45 x 108 x 75 x 100 ft");
    expect(plotOther(on(FAN))).toBe("13.72 x 32.92 x 22.86 x 30.48 m");
  });
});

describe("a plan on uneven land", () => {
  const p = first(on(FAN));
  it("counts true areas, true distances and the true fence", () => {
    const land = landOf(p), size = sizeOf(land), have = actualSetbacks(p);
    expect(facts(p).plot).toBeCloseTo(size, 6);
    expect(size).toBeLessThan(p.plot.width * p.plot.depth - 50);
    const all = covered(mainBuilding(p).storeys[0]!).map((r) => heights(land, r.type === "porch" ? r.shape : grow(r.shape, EXT / 2)));
    expect(have.left).toBeCloseTo(Math.min(...all.map((h) => h[3]!)), 6);
    expect(have.right).toBeCloseTo(Math.min(...all.map((h) => h[1]!)), 6);
    const gates = p.site.filter((i) => i.kind === "gate" || i.kind === "pedestrianGate").reduce((t, i) => t + i.shape.w, 0);
    expect(quantities(p, true).fence).toBeCloseTo((45 + 100 + 75 + 108) * FT - gates, 1);
  });
  it("fails when the house or a car is pushed over a slanted boundary", () => {
    const slide = (dx: number): Plan => { const q = structuredClone(p); for (const s of q.buildings[0]!.storeys) { for (const r of s.rooms) r.shape.x += dx; for (const w of s.walls) { w.a.x += dx; w.b.x += dx; } for (const o of [...s.doors, ...s.windows]) o.at.x += dx; } return q; };
    expect(validatePlan(slide(-1.5)).some((v) => v.rule === "setback")).toBe(true);
    expect(checkPlan(slide(-1.5)).find((c) => c.id === "setbackSide")!.status).toBe("fail");
    const q = structuredClone(p), car = q.site.find((i) => i.kind === "parking")!;
    car.shape.x = 0.4; // inside the box around the land, but on the neighbour's side of the fence
    expect(validatePlan(q).some((v) => v.rule === "site")).toBe(true);
  });
  it("lets outside walls move up to the true setback and no further", () => {
    const b = mainBuilding(p), outside = b.storeys[0]!.rooms.flatMap((r) => movable(b, 0, r.id).filter((m) => m.outside).map((m) => ({ room: r.id, side: m.side })));
    let moved = 0, stopped = 0;
    for (const { room, side } of outside) for (const by of [30, 150, 600, 1500]) {
      const r = moveWalls(p, [{ level: 0, room, side, by }]);
      if (r.ok) { moved++; expect(validatePlan(r.plan)).toEqual([]); for (const q of outerRects(mainBuilding(r.plan).storeys[0]!)) expect(Math.min(...heights(landOf(p), q).slice(1))).toBeGreaterThan(2.97); }
      else if (/all along the boundary/.test(r.why)) stopped++;
    }
    expect(moved).toBeGreaterThan(0);
    expect(stopped).toBeGreaterThan(0);
  });
  it("opens again from a file, and not when the land in it was changed", async () => {
    const text = JSON.stringify(toFile("Fan", p)), ok = await readProjectFile(text);
    expect(ok).toMatchObject({ ok: true, plan: p });
    const f = JSON.parse(text); f.plan.plot.corners[2].x += 1;
    expect((await readProjectFile(JSON.stringify(f))).ok).toBe(false);
    const g = JSON.parse(text); g.plan.plot = { kind: "rect", width: g.plan.plot.width, depth: g.plan.plot.depth };
    expect((await readProjectFile(JSON.stringify(g))).ok).toBe(false);
  });
  it("makes a PDF", async () => {
    const pdf = await planPdf(p, { name: "Fan", origin: "https://example.com", date: new Date(0) });
    expect(new TextDecoder("latin1").decode(pdf.slice(0, 5))).toBe("%PDF-");
    expect(new TextDecoder("latin1").decode(pdf)).not.toMatch(/NaN|undefined/);
  });
  it("says so when four typed sides make no plot", () => { expect(generate(on(quad(15, 30, 12, 18, "left"))).ok).toBe(false); });
});
