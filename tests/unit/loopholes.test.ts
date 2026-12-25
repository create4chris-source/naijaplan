/** Ways a plan could look better than it is. Each one was possible once. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generate } from "@/engine/generate";
import { checkPlan } from "@/engine/checks";
import { EXT, type Plan } from "@/engine/model";
import { clearRect, covered, gapBetween, grow } from "@/engine/geometry";
import { decodeBrief } from "@/lib/share";
import { listProjects, readProjectFile, removeProject, saveProject, toFile, unreadable } from "@/lib/projects";
import { belowPublished, effectiveRules } from "@/rules";
import { monthsOld, PRICES } from "@/cost/prices";
import { sources } from "@/export/document";
import { randomBrief } from "../random-briefs";

const first = (code: string): Plan => { const r = generate(decodeBrief(code)!.brief); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans[0]!; };
/** The same request with a septic tank, a soakaway, a borehole and a water tank. */
const withDrains = (code: string) => { const b = decodeBrief(code)!.brief; return { ...b, features: [...b.features, "borehole", "overheadTank", "septic"] as typeof b.features }; };
const check = (p: Plan, id: string) => checkPlan(p).find((c) => c.id === id)!;
const lagos = first("1_50x100ft_b_0_lagos_b3_1_2_5");

describe("figures typed in by hand", () => {
  it("fail when they allow less than a published rule, and name the rule", () => {
    const c = check(first("1_50x100ft_b_0_lagos_b3_1_2_5_1x3x3x3x60"), "setbackFront");
    expect(c.status).toBe("fail"); expect(c.line).toContain("The 2019 Lagos regulations ask for at least 6.00 m"); expect(c.rule!.status).toBe("edited");
  });
  it("never say minus zero", () => expect(checkPlan(first("1_50x100ft_b_0_lagos_b3_1_2_5_0x0x0x0x100")).map((c) => c.line).join()).not.toContain("-0.00"));
  it("stay a question when they are stricter, or when we have no published rule", () => {
    expect(check(first("1_50x100ft_b_0_lagos_b3_1_2_5_9x3x3x3x40"), "setbackFront").status).toBe("warning");
    expect(check(first("1_50x100ft_b_0_other-Ogun_b3_1_2_5_3x1x1x1x80"), "setbackFront").status).toBe("warning");
  });
  it("are listed for the form", () => {
    const below = (code: string) => { const b = decodeBrief(code)!.brief, r = effectiveRules(b); return belowPublished(r.set, r.setbacks, r.maxCoverage); };
    expect(below("1_50x100ft_b_0_lagos_b3_1_2_5_1x3x2x3x70")).toEqual(["6 m at the front", "3 m at each side", "60% coverage"]);
    expect(below("1_50x100ft_b_0_lagos_b3_1_2_5")).toEqual([]); expect(below("1_50x100ft_b_0_other-Ogun_b3_1_2_5_1x1x1x1x80")).toEqual([]);
    // Either side may be the wide one.
    expect(below("1_60x100ft_b_0_anambra_b3_2_2_5_4.5x3x3.6x3x45")).toEqual([]); expect(below("1_60x100ft_b_0_anambra_b3_2_2_5_4.5x3x3x3x45")).toEqual(["3 m on one side and 3.6 m on the other"]);
  });
});

describe("project files changed by hand", () => {
  const open = (change: (p: Plan) => void) => { const p = structuredClone(lagos); change(p); return readProjectFile(JSON.stringify(toFile("x", p))); };
  it("cannot loosen the rules without a word", async () => {
    const r = await open((p) => { p.setbacks = { front: 1, rear: 0.5, left: 0.5, right: 0.5 }; p.maxCoverage = 1; });
    if (r.ok) for (const id of ["setbackFront", "setbackSide", "setbackRear", "maxCoverage"]) expect(check(r.plan, id)).toMatchObject({ status: "warning", rule: { status: "edited" } });
  });
  it("cannot claim another plot, or carry a book of text", async () => {
    expect((await open((p) => { p.brief.plot.width *= 2; })).ok).toBe(false);
    expect((await open((p) => { p.concept.idea = "x".repeat(5000); })).ok).toBe(false);
    expect((await open(() => {})).ok).toBe(true);
  });
});

describe("the septic tank and soakaway", () => {
  /** Smallest gap from either one to any building or the fence. */
  const gap = (p: Plan) => Math.min(...p.site.filter((i) => i.kind === "septic" || i.kind === "soakaway").flatMap(({ shape: s }) => [s.x, s.y, p.plot.width - s.x - s.w, p.plot.depth - s.y - s.h, ...p.buildings.flatMap((b) => covered(b.storeys[0]!).map((r) => gapBetween(s, grow(r.shape, EXT / 2))))]));
  it("keep 1.5 m from every building and the fence on a usual plot", () => {
    let seen = 0;
    for (const code of ["1_50x100ft_b_0_lagos_b3_1_2_5", "1_60x120ft_b_0_lagos_d4_3_2_5", "1_60x100ft_b_n_anambra_b3_2_2_5"]) {
      const r = generate(withDrains(code)); if (!r.ok) throw new Error(r.reasons.join(" "));
      for (const p of r.plans) { seen++; expect(p.site.filter((i) => i.kind === "septic" || i.kind === "soakaway")).toHaveLength(2); expect(gap(p), `${code} ${p.concept.key}`).toBeGreaterThanOrEqual(1.5 - 0.001); }
    }
    expect(seen).toBeGreaterThan(5);
  });
  it("say so when they cannot", () => {
    let short = 0;
    for (let i = 0; i < 60; i++) { const r = generate(randomBrief(i)); if (r.ok) for (const p of r.plans) {
      const c = check(p, "drainGap");
      if (!p.brief.features.includes("septic")) { expect(c).toBeUndefined(); continue; }
      if (gap(p) < 1.49) { short++; expect(c.status, `${i}`).not.toBe("pass"); } else expect(c.status, `${i}`).toBe("pass");
    } }
    expect(short).toBeGreaterThan(0);
  });
});

it("Anambra is told when a main room has no cross breeze, because its regulations ask for one", () => {
  for (const code of ["1_60x100ft_b_n_anambra_b3_2_2_5", "1_60x120ft_b_n_anambra_d4_2_2_5"]) { const r = generate(decodeBrief(code)!.brief); if (r.ok) for (const p of r.plans) { const c = check(p, "air"); expect(c.status).toBe(/ of /.test(c.line) ? "warning" : "pass"); } }
});

describe("saved plans that cannot be read", () => {
  const KEY = "naijaplan.projects.v1", store = new Map<string, string>();
  beforeEach(() => { store.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } }); });
  const good = { id: "good", name: "Ours", savedAt: "2026-12-01T00:00:00.000Z", plan: lagos }, odd = [{ id: "x", name: "Half", savedAt: "nope", plan: { version: 1 } }, { id: "new", name: "From later", savedAt: good.savedAt, plan: { version: 2 } }, 7];
  it("do not hide the others, and are never thrown away by a save or a delete", () => {
    store.set(KEY, JSON.stringify([odd[0], good, odd[1], odd[2]]));
    expect(listProjects().map((p) => p.id)).toEqual(["good"]); expect(unreadable()).toBe(3);
    saveProject({ ...good, id: "second" }); removeProject("good");
    expect(listProjects().map((p) => p.id)).toEqual(["second"]);
    expect(JSON.parse(store.get(KEY)!)).toEqual(expect.arrayContaining(odd));
  });
  it("leaves a list it cannot read at all alone", () => { store.set(KEY, "{broken"); expect(listProjects()).toEqual([]); expect(saveProject(good)).toBe(false); expect(store.get(KEY)).toBe("{broken"); removeProject("good"); });
});

it("counts how old the prices are", () => {
  const [y, m, d] = PRICES.checked.split("-").map(Number);
  expect(monthsOld(new Date(y!, m! - 1, d! + 3))).toBe(0); expect(monthsOld(new Date(y!, m! + 6, d!))).toBe(7); expect(monthsOld(new Date(y! - 1, 0, 1))).toBe(0);
});

it("the PDF names every regulation it used, and no document for figures typed in", () => {
  const r = generate(withDrains("1_60x100ft_b_n_anambra_b3_2_2_5")); if (!r.ok) throw new Error();
  const law = sources(r.plans[0]!).find((x) => x.text.startsWith("Anambra State"))!.text;
  for (const n of ["10(a)", "11(1)", "4(4)", "4(14)"]) expect(law).toContain(n);
  expect(sources(first("1_50x100ft_b_0_lagos_b3_1_2_5_9x3x3x3x40")).map((x) => x.text).join()).not.toContain("Typed in");
});

describe("Ekiti regulation 35", () => {
  const draw = (code: string) => { const r = generate(decodeBrief(code)!.brief); if (!r.ok) throw new Error(r.reasons.join(" ")); return r.plans; };
  it("sizes bathrooms and stores", () => {
    let baths = 0, stores = 0;
    for (const code of ["3_50x100ft_b_n_ekiti_b3_1_2_5", "3_60x120ft_b_n_ekiti_d4_3_2_5", "3_60x120ft_b_n_ekiti-gra_b4_2_2_5"]) for (const p of draw(code)) for (const s of p.buildings[0]!.storeys) for (const r of s.rooms) {
      const c = clearRect(s, r), side = Math.min(c.w, c.h);
      if (r.type === "bath") { baths++; expect(side).toBeGreaterThan(1.489); expect(c.w * c.h).toBeGreaterThan(2.67); }
      if (r.type === "store") { stores++; expect(side).toBeGreaterThan(1.189); expect(c.w * c.h).toBeGreaterThan(2.57); }
    }
    expect(baths).toBeGreaterThan(8); expect(stores).toBeGreaterThan(3);
  });
  it("counts bathrooms against main rooms, and does not ask for a store", () => {
    const [few] = draw("3_70x120ft_b_n_ekiti_b3_0_2_2q"), [some] = draw("3_60x120ft_b_n_ekiti_b3_0_2_0"), [ok] = draw("3_60x120ft_b_n_ekiti_b3_1_2_5");
    expect([check(few!, "roomsPerBath").status, check(some!, "roomsPerBath").status, check(ok!, "roomsPerBath").status]).toEqual(["fail", "warning", "pass"]);
    expect(check(few!, "minStoreArea")).toBeUndefined(); expect(check(lagos, "roomsPerBath")).toBeUndefined();
  });
});
