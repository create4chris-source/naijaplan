/** Prints how many options random briefs get. Usage: tsx scripts/fuzz.ts from to */
import { generate } from "../src/engine/generate";
import { validatePlan } from "../src/engine/validate";
import { randomBrief } from "../tests/random-briefs";
const [a, b] = [Number(process.argv[2]), Number(process.argv[3])];
for (let i = a; i < b; i++) {
  const br = randomBrief(i), t = performance.now(), r = generate(br), ms = performance.now() - t;
  const bad = r.ok ? r.plans.flatMap(validatePlan).length : 0;
  console.log([i, br.houseType[0], br.bedrooms, br.ensuites, `${Math.round(br.plot.width / 0.3048)}x${Math.round(br.plot.depth / 0.3048)}`, r.ok ? r.plans.length : 0, Math.round(ms), bad, r.ok ? r.plans.map((p) => `${p.concept.key}:${p.score}`).join(",") : `REJ:${r.reasons.length}:${r.suggestions.length}`, br.features.filter((f) => !["visitorsToilet", "store"].includes(f)).join("+")].join(" "));
}
