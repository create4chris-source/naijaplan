import { generate, type Trace } from "../src/engine/generate";
import { brief } from "../tests/briefs";
import { REVIEW } from "../tests/review-briefs";
for (const [n, o] of Object.entries(REVIEW)) { const t: Trace[] = []; const s = performance.now(); const r = generate(brief(o), t); console.log(n, (performance.now() - s | 0) + "ms", r.ok ? r.plans.map((p) => p.concept.key + ":" + p.score).join(" ") : r.reasons.slice(1).join(" ") + r.suggestions.map((x) => " > " + x.label), "\n   ", t.map((x) => `${x.concept}:${x.candidates}/${x.kept}${Object.keys(x.dropped).length ? JSON.stringify(x.dropped) : ""}`).join(" ")); }
