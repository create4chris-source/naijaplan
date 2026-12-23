import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DEFAULTS, estimate, range, round, type Choices } from "@/cost/estimate";
import { firstJobs, phases, reach, reachText, readMoney, typedNaira, type Phase } from "@/cost/phases";
import { PRICE_KEYS } from "@/cost/prices";
import { quantities, upstairsShare } from "@/cost/quantities";
import { planPdf } from "@/export/document";
import { generate } from "@/engine/generate";
import { brief } from "../briefs";
import { randomBrief } from "../random-briefs";

const plans = (o: Parameters<typeof brief>[0]) => { const r = generate(brief(o)); if (!r.ok) throw new Error(r.title); return r.plans; };
const bungalow = plans({})[0]!, big = plans({ w: 60, d: 120, houseType: "duplex", bedrooms: 4, ensuites: 3, extra: ["bq", "generator", "septic", "borehole", "overheadTank", "gatehouse", "outdoorKitchen"] })[0]!;
const of = (p: typeof big, c: Partial<Choices> = {}) => { const e = estimate(p, { ...DEFAULTS, ...c }); return { e, ps: phases(p, e) }; };
const keys = (ps: Phase[]) => ps.map((p) => p.key);
const SIDES = ["low", "high"] as const;

describe("stages in building order", () => {
  it("come in the order a house goes up", () => {
    expect(keys(of(bungalow).ps)).toEqual(["foundation", "walls", "roof", "close", "services", "finish", "compound"]);
    expect(keys(of(big).ps)).toEqual(["foundation", "walls", "upper", "roof", "close", "services", "finish", "compound"]);
    expect(of(big).ps[1]!.name).toBe("Walls up to decking"); expect(of(bungalow).ps[1]!.name).toBe("Walls");
  });
  it("add up to the same total, with nothing lost or counted twice", () => {
    for (const p of [bungalow, big]) for (const c of [{}, { firstJobs: true }, { run: "own" }, { fence: false }, { finish: "basic", ground: "wet", adjust: 25 }] as Partial<Choices>[]) {
      const { e, ps } = of(p, c), q = quantities(p, e.choices.fence);
      for (const k of SIDES) {
        expect(ps.reduce((t, x) => t + x[k], 0)).toBeCloseTo(e.total[k], 0); expect(ps.at(-1)!.soFar[k]).toBeCloseTo(e.total[k], 0);
        for (const x of ps) expect(x.lines.reduce((t, l) => t + l[k], 0) + x.extra[k]).toBeCloseTo(x[k], 0);
      }
      for (const key of PRICE_KEYS) { const got = ps.flatMap((x) => x.lines).filter((l) => l.key === key).reduce((t, l) => t + l.qty, 0); if (got) expect(got).toBeCloseTo(q[key], 6); }
    }
  });
  it("splits a duplex at the decking by what is really upstairs", () => {
    const s = upstairsShare(big); for (const v of Object.values(s)) { expect(v).toBeGreaterThan(0.2); expect(v).toBeLessThan(0.7); }
    expect(upstairsShare(bungalow)).toEqual({});
  });
  it("moves the fence, gate and borehole first when asked, and leaves the total alone", () => {
    const a = of(big), b = of(big, { firstJobs: true });
    expect(b.ps[0]!.key).toBe("first"); expect(b.ps[0]!.lines.map((l) => l.key).sort()).toEqual(["borehole", "fence", "gate"]); expect(b.ps[0]!.name).toBe("Fence and borehole");
    expect(b.e.total).toEqual(a.e.total);
    const bare = of(bungalow, { firstJobs: true, fence: false }); expect(firstJobs(bare.e)).toBe(""); expect(keys(bare.ps)[0]).toBe("foundation");
    expect(of(big, { firstJobs: true, fence: false }).ps[0]).toMatchObject({ name: "Borehole", ends: "There is water for the work" });
  });
  /** Published rule of thumb: foundation to roof is 40 to 50% of a house. Ours should be near that, or the order or prices are wrong. */
  it("puts a believable share of the house in foundation, walls and roof", () => {
    for (const p of [bungalow, big]) { const { ps } = of(p, { fence: false }), v = (x: Phase) => x.low + x.high, shell = ps.filter((x) => ["foundation", "walls", "upper", "roof"].includes(x.key)).reduce((t, x) => t + v(x), 0); const share = shell / ps.reduce((t, x) => t + v(x), 0); expect(share).toBeGreaterThan(0.38); expect(share).toBeLessThan(0.62); }
  });
  it("says when a stage rests on unverified prices", () => { expect(of(bungalow).ps.find((x) => x.key === "foundation")!.unsure).toBe(true); expect(of(bungalow).ps.find((x) => x.key === "roof")!.unsure).toBe(false); });
});

describe("how far the money goes", () => {
  const { ps } = of(bungalow), [f, w] = [ps[0]!, ps[1]!];
  it("calls a stage covered only at the higher prices", () => {
    const top = round(f.soFar.high), low = round(f.soFar.low);
    expect(reach(ps, top).stages[0]).toEqual({ reach: "yes", filled: 1 }); expect(reach(ps, top - 1).stages[0]!.reach).toBe("maybe"); expect(reach(ps, low).stages[0]!.reach).toBe("maybe"); expect(reach(ps, low - 1).stages[0]!.reach).toBe("no");
    expect(reach(ps, round(w.soFar.high) - 1e6).short).toBeCloseTo(1e6, 0);
  });
  it("never skips a stage, and never goes backwards with more money", () => {
    for (let i = 0; i < 40; i++) { const r = generate(randomBrief(i)); if (!r.ok) continue; const list = of(r.plans[0]!, { firstJobs: i % 2 === 0 }).ps; let before = -1;
      for (let m = 1e6; m < 3e8; m *= 1.3) { const x = reach(list, m), order = x.stages.map((s) => ["yes", "maybe", "no"].indexOf(s.reach)); expect(order).toEqual([...order].sort()); expect(x.sure).toBeGreaterThanOrEqual(before); before = x.sure; const t = reachText(list, m); for (const s of [t.main, ...t.rest]) expect(s).not.toMatch(/NaN|undefined|Infinity|₦0\b/); } }
  });
  it("says it in words", () => {
    expect(reachText(ps, 1e6).main).toBe("₦1m will not finish the first stage, the groundwork.");
    expect(reachText(ps, round(f.soFar.high)).main).toMatch(/^₦[\d.]+m should finish the groundwork\.$/);
    expect(reachText(ps, 1e9).main).toBe("₦1bn should finish every stage.");
  });
  it("rounds the missing money up", () => { const m = round(f.soFar.high) - 1_234_000; expect(reachText(ps, m).rest.at(-1)).toContain("have ₦1.3m more"); });
});

describe("the money box", () => {
  it.each([["20", 20e6], ["12.5", 12.5e6], ["20,000,000", 20e6], ["₦20 000 000", 20e6], ["N20m", 20e6], ["20 million", 20e6], ["1.2bn", 1.2e9], ["750k", 750e3], ["500000", 5e5], [".5", 5e5]])("reads %s", (t, n) => expect(readMoney(t)).toBe(n));
  it.each(["", "  ", "abc", "0", "-5", "2,5", "1.2.3", "5 to 6", "999999999999999"])("does not guess at %j", (t) => expect(readMoney(t)).toBeNull());
  it("shows the sum as typed", () => { expect(typedNaira(12_500_000)).toBe("₦12.5m"); expect(typedNaira(750_000)).toBe("₦750,000"); });
});

it("prints the stages in the PDF, in order", async () => {
  const cost = { ...DEFAULTS, firstJobs: true }, raw = Buffer.from(await planPdf(big, { name: "Test", origin: "https://example.com", date: new Date("2026-01-02"), cost })).toString("latin1");
  let all = ""; for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { all += inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1"); } catch { all += m[1]!; } }
  const at = of(big, cost).ps.map((p, i) => all.indexOf(`${i + 1}. ${p.name}`));
  expect(at.every((x) => x > 0)).toBe(true); expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(all).toContain("so far"); expect(all).toContain(range(of(big, cost).e.total).replaceAll("₦", "N"));
});
