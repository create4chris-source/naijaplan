import { generate, type Trace } from "../src/engine/generate";
import { brief } from "../tests/briefs";
const cases: [string, Parameters<typeof brief>[0]][] = [
  ["50x100 3br", {}], ["50x100 2br", { bedrooms: 2 }], ["50x100 1br", { bedrooms: 1, ensuites: 1 }], ["50x100 4br", { bedrooms: 4, ensuites: 2 }],
  ["60x120 3br", { w: 60, d: 120 }], ["100x100 4br", { w: 100, d: 100, bedrooms: 4, ensuites: 3 }],
  ["50x100 4dup bq", { houseType: "duplex", bedrooms: 4, ensuites: 4, extra: ["bq", "generator", "borehole", "septic", "overheadTank"] }],
  ["50x100 3dup", { houseType: "duplex", bedrooms: 3, ensuites: 2 }], ["60x120 5dup", { houseType: "duplex", bedrooms: 5, ensuites: 5, w: 60, d: 120, extra: ["familyLounge", "study", "laundry", "gatehouse"] }],
  ["30x120", { w: 30, d: 120 }],
];
for (const [n, o] of cases) {
  const trace: Trace[] = [];
  const t = performance.now();
  const r = generate(brief(o), trace);
  console.log(`\n${n} ${(performance.now() - t).toFixed(0)}ms`, r.ok ? r.plans.map((p) => `${p.concept.key}:${p.score}`).join(" ") : [r.title, ...r.reasons, ...r.suggestions.map((s) => "> " + s.label)].join("\n   "));
  for (const x of trace) console.log("   ", x.concept, x.candidates, x.kept, JSON.stringify(x.dropped));
}
