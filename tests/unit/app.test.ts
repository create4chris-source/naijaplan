import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { storeySheet } from "@/draw/storey";
import { siteSheet } from "@/draw/site";
import { toSvg } from "@/draw/svg";
import { generate } from "@/engine/generate";
import { builtUpArea } from "@/engine/geometry";
import type { Plan } from "@/engine/model";
import { planPdf } from "@/export/document";
import { readProjectFile, toFile } from "@/lib/projects";
import { schedule } from "@/lib/schedule";
import { decodeBrief, encodeBrief, ENGINE_VERSION, normalise } from "@/lib/share";
import { DISCLAIMER } from "@/lib/words";
import { buildModel } from "@/three/build";
import { brief } from "../briefs";
import { randomBrief } from "../random-briefs";

const ok = (o: Parameters<typeof brief>[0]) => { const r = generate(brief(o)); if (!r.ok) throw new Error(r.title); return r.plans; };
const duplex = ok({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, ensuites: 3, extra: ["bq", "generator", "septic", "borehole"] });
const bungalow = ok({});

describe("share links", () => {
  it("bring back the same brief for 300 random briefs", () => {
    for (let i = 0; i < 300; i++) { const b = normalise(randomBrief(i)), d = decodeBrief(encodeBrief(b)); expect(d?.brief, `brief ${i}`).toEqual(b); expect(d?.olderEngine).toBe(false); }
  });
  it("rebuild exactly the same plan", () => {
    const again = generate(decodeBrief(encodeBrief(duplex[0]!.brief))!.brief);
    if (!again.ok) throw new Error("rejected");
    expect(again.plans).toEqual(duplex.map((p) => ({ ...p, brief: normalise(p.brief) })));
  });
  it.each(["", "1", "1_50x100ft", "1_50x100ft_b_n_lagos_b9_1_2_5", "1_0x100ft_b_n_lagos_b3_1_2_5", "1_50x100ft_b_720_lagos_b3_1_2_5", "1_50x100ft_b_n_<script>_b3_1_2_5", "1_9999x9999m_b_n_lagos_b3_1_2_5", "1_50x100ft_b_n_lagos_b3_1_2_5_NaNx3x3x3x60"])("refuse the damaged code %j", (c) => expect(decodeBrief(c)).toBeNull());
  it("still open after a state gets its own rules, and say the plan may differ", () => {
    const old = decodeBrief("1_50x100ft_b_n_other-Ekiti_b3_1_2_5")!, typed = decodeBrief(`${ENGINE_VERSION}_50x100ft_b_n_other-Ekiti_b3_1_2_5_4x2x2x2x50`)!;
    expect([old.brief.ruleSet, old.olderEngine]).toEqual(["ekiti", true]);
    expect(decodeBrief("1_50x100ft_b_n_other-Anambra_b3_1_2_5")!.brief.ruleSet).toBe("anambra");
    expect([typed.brief.ruleSet, typed.brief.ruleOverrides?.setbacks.front, typed.olderEngine]).toEqual(["ekiti", 4, false]);
  });
  it("warn about an older link only when its plans did change", () => {
    const older = (code: string) => decodeBrief(code)!.olderEngine, septic = (5 + 2 ** 13).toString(36);
    expect([older("1_50x100ft_b_n_lagos_b3_1_2_5"), older("2_50x100ft_b_n_lagos_b3_1_2_5"), older("1_50x100ft_b_n_ekiti_b3_1_2_5"), older("2_50x100ft_b_n_ekiti_b3_1_2_5")]).toEqual([false, false, true, true]);
    expect([older(`1_50x100ft_b_n_lagos_b3_1_2_${septic}`), older(`2_50x100ft_b_n_lagos_b3_1_2_${septic}`), older("99_50x100ft_b_n_lagos_b3_1_2_5"), older("x_50x100ft_b_n_lagos_b3_1_2_5")]).toEqual([true, false, true, true]);
  });
  it("say when a link came from an older engine", () => expect(decodeBrief("0_50x100ft_b_n_lagos_b3_1_2_5")?.olderEngine).toBe(true));
});

describe("project files", () => {
  it("open again with the same plan", async () => {
    const r = await readProjectFile(JSON.stringify(toFile("Mama's house", duplex[1]!)));
    expect(r).toEqual({ ok: true, name: "Mama's house", plan: duplex[1] });
  });
  it("are refused with a reason when damaged", async () => {
    const f = JSON.parse(JSON.stringify(toFile("x", bungalow[0]!))) as { plan: Plan };
    f.plan.buildings[0]!.storeys[0]!.rooms[0]!.shape.x -= 40;
    for (const t of ["", "{", "[]", '{"app":"other"}', JSON.stringify(f)]) { const r = await readProjectFile(t); expect(r.ok, t.slice(0, 30)).toBe(false); if (!r.ok) expect(r.why.length).toBeGreaterThan(20); }
  });
});

describe("words", () => {
  it('"largest" and "smallest" are only said when true', () => {
    for (let i = 0; i < 40; i++) {
      const r = generate(randomBrief(i)); if (!r.ok) continue;
      const a = r.plans.map(builtUpArea);
      r.plans.forEach((p, n) => {
        if (p.compromise.startsWith("The largest of these")) expect(a[n], `brief ${i}`).toBe(Math.max(...a));
        if (p.bestFeature.startsWith("The smallest of these")) expect(a[n], `brief ${i}`).toBe(Math.min(...a));
      });
    }
  });
});

describe("drawings", () => {
  it("name every room and never contain a broken number", () => {
    for (const p of [...duplex, ...bungalow]) for (const b of p.buildings) for (const s of b.storeys) {
      const svg = toSvg(storeySheet(p, b, s), { font: "Arial" });
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      for (const r of s.rooms.filter((q) => ["living", "kitchen", "master", "bedroom", "dining"].includes(q.type))) expect(svg).toContain(r.name.split(" ")[0]!);
    }
    expect(toSvg(siteSheet(duplex[0]!), { font: "Arial" })).toMatch(/Borehole/);
  });
  it("say so when north is not set", () => {
    const p = ok({}).map((x) => ({ ...x, brief: { ...x.brief, northKnown: false } }))[0]!;
    expect(toSvg(siteSheet(p), { font: "Arial" })).toContain("North not set");
  });
});

describe("PDF", () => {
  it("never runs the words at the top of the first page into each other", async () => {
    // The longest descriptions belong to the shapes for tight land.
    for (const link of ["1_100x50ft_b_n_lagos_b2_1_2_5", "1_45x90ft_b_n_lagos_b3_1_2_5", "1_60x60ft_b_n_lagos_d4_3_2_5", "1_60x60ft_b_n_lagos_b2_0_2_5", "1_50x100ft_b_n_lagos_d4_3_2_5"]) {
      const r = generate(decodeBrief(link)!.brief); if (!r.ok) throw new Error(link);
      for (const p of r.plans) {
        const text = Buffer.from(await planPdf(p, { name: "Home", origin: "https://example.com", date: new Date("2026-01-02") })).toString("latin1");
        const page = [...text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map((m) => { try { return inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1"); } catch { return m[1]!; } }).find((s) => s.includes("(Best feature)"))!;
        const lines = [...page.matchAll(/([\d.]+) Tf [^\n]*? 1 0 0 1 ([\d.]+) ([\d.]+) Tm \((.*?)\) Tj/g)].map((m) => ({ size: Number(m[1]), x: Number(m[2]), y: Number(m[3]), t: m[4]! }));
        const from = lines.findIndex((l) => l.t === "Best feature"), left = lines[from]!.x, name = lines.find((l) => l.x === left && l.size === 11)!;
        const head = lines.filter((l) => (l.x === left || l.x === left + 62) && l.size > 7 && l.y <= name.y && l.y > 200 && lines.indexOf(l) < from + 8);
        const ys = [...new Set(head.map((l) => l.y))].sort((a, b) => b - a);
        expect(ys.length).toBeGreaterThan(3);
        for (let i = 1; i < ys.length; i++) expect(ys[i - 1]! - ys[i]!, `${link} ${p.concept.key}: ${head.filter((l) => l.y === ys[i]).map((l) => l.t).join(" ")}`).toBeGreaterThanOrEqual(8);
      }
    }
  });
  it("has a sheet for the site and every floor, with the warning on each page", async () => {
    const p = duplex[0]!, raw = Buffer.from(await planPdf(p, { name: "Adébọ́lá (house) \\ ₦", origin: "https://example.com", date: new Date("2026-01-02") }));
    expect(raw.subarray(0, 5).toString()).toBe("%PDF-");
    const text = raw.toString("latin1"), pages = text.match(/\/Type\s*\/Page\b/g)!.length;
    expect(pages).toBeGreaterThanOrEqual(6);
    let all = "", warned = 0;
    for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { let s = m[1]!; try { s = inflateSync(Buffer.from(s, "latin1")).toString("latin1"); } catch { /* plain stream */ } all += s; if (s.includes("Concept design only")) warned++; }
    expect(warned).toBe(pages);
    expect(all).toMatch(/Ad.{1,4}bol.{1,4} \\\(house\\\)/);
    expect(all).not.toMatch(/NaN|undefined|Infinity/);
    // The drawings must never suggest structural work.
    expect(all.replace(/structural engineer/g, "")).not.toMatch(/foundation|reinforce|rebar|beam|column|slab/i);
    expect(DISCLAIMER).toBe("Concept design only. Not for construction or approval. Must be reviewed and prepared by a registered architect and structural engineer.");
  });
});

describe("3D model", () => {
  it("comes from the same plan object", () => {
    for (const p of [...duplex, ...bungalow]) {
      const m = buildModel(p);
      expect(m.layers.filter((l) => l.kind === "roof").length).toBeGreaterThan(0);
      for (const l of m.layers) {
        for (const b of l.boxes) { for (const v of [b.x, b.y, b.z, b.w, b.h, b.d]) expect(Number.isFinite(v)).toBe(true); expect(Math.min(b.w, b.h, b.d), l.key).toBeGreaterThan(0); }
        for (const q of l.meshes) { expect(q.positions.length % 9).toBe(0); expect(q.positions.every(Number.isFinite)).toBe(true); }
      }
      const named = m.layers.filter((l) => l.kind === "storey").flatMap((l) => l.labels.map((x) => x.text));
      for (const r of p.buildings.flatMap((b) => b.storeys.flatMap((s) => s.rooms)).filter((r) => r.type === "master" || r.type === "living")) expect(named).toContain(r.name);
    }
  });
});

it("the room schedule lists every room once", () => {
  const p = duplex[0]!;
  expect(schedule(p).flatMap((f) => f.rows)).toHaveLength(p.buildings.flatMap((b) => b.storeys.flatMap((s) => s.rooms.filter((r) => r.type !== "court"))).length);
});
