import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cleanChoices, DEFAULTS, estimate, naira, notCounted, range, rateText, type Choices } from "@/cost/estimate";
import { FINISHES, placeOf, PRICE_KEYS, PRICES } from "@/cost/prices";
import { quantities } from "@/cost/quantities";
import { PriceBookSchema } from "@/cost/schema";
import { generate } from "@/engine/generate";
import { builtUpArea, clearArea, grossArea } from "@/engine/geometry";
import { planPdf } from "@/export/document";
import { STATE_OPTIONS } from "@/rules";
import { brief } from "../briefs";
import { randomBrief } from "../random-briefs";

const plans = (o: Parameters<typeof brief>[0]) => { const r = generate(brief(o)); if (!r.ok) throw new Error(r.title); return r.plans; };
const bungalow = plans({})[0]!, big = plans({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, ensuites: 3, extra: ["bq", "generator", "septic", "borehole", "overheadTank", "gatehouse", "outdoorKitchen"] })[0]!;
const with_ = (c: Partial<Choices>): Choices => ({ ...DEFAULTS, ...c });
const mid = (m: { low: number; high: number }) => (m.low + m.high) / 2;

describe("price file", () => {
  it("is valid, and every quote points at a listed source", () => {
    const r = PriceBookSchema.safeParse(PRICES);
    expect(r.success ? [] : r.error.issues).toEqual([]);
    const used = new Set<string>();
    for (const x of [...Object.values(PRICES.items), PRICES.wetGround, PRICES.builder, PRICES.own, PRICES.contingency, PRICES.fees, PRICES.placesNote]) for (const s of x.sources) { expect(PRICES.sources[s.id], s.id).toBeDefined(); used.add(s.id); }
    expect(Object.keys(PRICES.sources).filter((k) => !used.has(k)), "sources nobody quotes").toEqual([]);
  });
  it("never gets cheaper as the finish gets better", () => {
    for (const k of PRICE_KEYS) { const r = PRICES.items[k].rate; expect(r.basic[0] <= r.standard[0] && r.standard[0] <= r.high[0] && r.basic[1] <= r.standard[1] && r.standard[1] <= r.high[1], k).toBe(true); }
  });
  it("refuses a published price with no source", () => {
    const bad = structuredClone(PRICES); bad.items.wardrobes.status = "sourced";
    expect(PriceBookSchema.safeParse(bad).success).toBe(false);
  });
  it("covers every place in the state picker", () => {
    for (const s of STATE_OPTIONS) expect(placeOf(s.value)).toBeDefined();
    expect([placeOf("lagos").id, placeOf("lagos-vi").id, placeOf("other:FCT Abuja").id, placeOf("other:Rivers").id, placeOf("other:Ogun").id]).toEqual(["lagos", "island", "abuja", "abuja", "other"]);
  });
});

describe("quantities", () => {
  it("match the plan", () => {
    const q = quantities(big, true), [main, bq] = [big.buildings[0]!, big.buildings[1]!];
    expect(q.ground).toBeCloseTo(grossArea(main.storeys[0]!) + grossArea(bq.storeys[0]!), 6);
    expect(q.ground + q.upperFloor).toBeCloseTo(builtUpArea(big), 6);
    expect(q.frame1 + q.frame2).toBeCloseTo(builtUpArea(big), 6);
    expect([q.stair, q.kitchen, q.septic, q.borehole, q.tank, q.gate]).toEqual([1, 1, 1, 1, 1, 1]);
    expect(q.wardrobes).toBe(5);
    expect(q.floorTiles).toBeLessThan(builtUpArea(big));
    expect(q.roofTimber).toBeGreaterThan(q.ground);
  });
  it("count one bungalow by hand", () => {
    const s = bungalow.buildings[0]!.storeys[0]!, q = quantities(bungalow, true);
    expect(q.floorTiles).toBeCloseTo(s.rooms.filter((r) => r.type !== "court").reduce((t, r) => t + clearArea(s, r), 0), 6);
    expect(q.doorsInner + q.doorsOuter).toBe(s.doors.filter((d) => d.kind !== "opening" && d.kind !== "sliding").length);
    expect(q.plaster).toBeCloseTo(2 * (q.wallOuter + q.wallInner), 6);
    expect(q.upperFloor + q.stair + q.frame2 + q.septic + q.borehole).toBe(0);
    expect(q.fence).toBeCloseTo(2 * (bungalow.plot.width + bungalow.plot.depth) - 6.2, 0);
    expect(quantities(bungalow, false).fence + quantities(bungalow, false).gate).toBe(0);
  });
});

describe("estimate", () => {
  it("adds up", () => {
    for (const p of [bungalow, big]) for (const finish of FINISHES) for (const run of ["builder", "own"] as const) {
      const e = estimate(p, with_({ finish, run }));
      for (const k of ["low", "high"] as const) {
        expect(e.stages.flatMap((s) => s.lines).reduce((t, l) => t + l[k], 0)).toBeCloseTo(e.works[k], 0);
        expect(e.works[k] + e.running[k] + e.contingency[k]).toBeCloseTo(e.total[k], 0);
        expect(e.house[k] + e.compound[k]).toBeCloseTo(e.total[k], 0);
      }
      expect(e.total.low).toBeLessThan(e.total.high);
    }
  });
  it("moves the right way with every choice", () => {
    const t = (c: Partial<Choices>) => mid(estimate(big, with_(c)).total);
    expect(t({ finish: "basic" })).toBeLessThan(t({})); expect(t({ finish: "high" })).toBeGreaterThan(t({}));
    expect(t({ ground: "wet" })).toBeGreaterThan(t({})); expect(t({ run: "own" })).toBeLessThan(t({})); expect(t({ fence: false })).toBeLessThan(t({}));
    expect(t({ adjust: 10 })).toBeCloseTo(t({}) * 1.1, 0);
  });
  it("follows the place, and starts Island land as wet", () => {
    const at = (ruleSet: string) => estimate({ ...bungalow, brief: { ...bungalow.brief, ruleSet } }, DEFAULTS);
    expect(mid(at("other:Kano").total)).toBeLessThan(mid(at("other:FCT Abuja").total)); expect(mid(at("other:FCT Abuja").total)).toBeLessThan(mid(at("lagos").total));
    expect(at("lagos-vi").ground).toBe("wet"); expect(at("lagos").ground).toBe("firm");
  });
  /** A guard on the price file. Lagos mainland, standard finish, against the published spread of about ₦120,000 to ₦640,000. */
  it("stays inside what is published for a standard finish", () => {
    for (const p of [bungalow, big]) { const m = estimate(p, DEFAULTS).perM2; expect(m.low).toBeGreaterThan(120_000); expect(m.high).toBeLessThan(640_000); }
  });
  it("holds for 60 random briefs", () => {
    for (let i = 0; i < 60; i++) { const r = generate(randomBrief(i)); if (!r.ok) continue; for (const p of r.plans) {
      const e = estimate(p, DEFAULTS), q = quantities(p, true);
      for (const [k, v] of Object.entries(q)) expect(Number.isFinite(v) && v >= 0, `${i} ${k} ${v}`).toBe(true);
      expect(e.perM2.low, `${i}`).toBeGreaterThan(150_000); expect(e.perM2.high, `${i}`).toBeLessThan(1_000_000);
      for (const t of [range(e.total), ...notCounted(e)]) expect(t).not.toMatch(/NaN|undefined|Infinity/);
    } }
  });
});

describe("words and storage", () => {
  it.each([[0, "₦0"], [8437, "₦8,400"], [848_000, "₦850,000"], [999_999, "₦1m"], [1_349_000, "₦1.3m"], [85_400_000, "₦85m"], [123_800_000, "₦125m"], [146_000_000, "₦145m"], [1_260_000_000, "₦1.3bn"]])("write %d as %s", (n, t) => expect(naira(n)).toBe(t));
  it("shows one figure when both ends are the same", () => { expect(range({ low: 45_000, high: 45_100 })).toBe("₦45,000"); expect(range({ low: 5e6, high: 9e6 })).toBe("₦5m to ₦9m"); });
  it("shows rates as the Prices page does", () => { expect(rateText({ low: 12_500, high: 21_500 })).toBe("₦12,500 to ₦21,500"); expect(rateText({ low: 625_000, high: 1_100_000 })).toBe("₦625,000 to ₦1.1m"); });
  it.each([null, 4, "x", [], { finish: "gold", ground: 3, run: "me", adjust: "NaN" }, { adjust: Infinity }])("falls back safely on %j", (x) => expect(cleanChoices(x)).toEqual(DEFAULTS));
  it("keeps the price change within limits", () => { expect(cleanChoices({ adjust: 900 }).adjust).toBe(100); expect(cleanChoices({ adjust: -900 }).adjust).toBe(-30); expect(cleanChoices({ adjust: 13 }).adjust).toBe(15); });
});

it("prints on its own PDF sheet, with the choices made on screen", async () => {
  const raw = Buffer.from(await planPdf(big, { name: "Test", origin: "https://example.com", date: new Date("2026-01-02"), cost: with_({ finish: "high", ground: "wet" }) })).toString("latin1");
  let all = ""; for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { all += inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1"); } catch { all += m[1]!; } }
  for (const t of ["Rough building cost: N", "High finish", "Wet or sand-filled land", "Not counted", "Kept aside for surprises"]) expect(all).toContain(t);
});
