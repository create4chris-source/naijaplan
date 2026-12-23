/** Writes one PDF pack to renders/, for looking at. Usage: tsx scripts/sample-pdf.ts [review brief] */
import { mkdirSync, writeFileSync } from "node:fs";
import { generate } from "../src/engine/generate";
import { planPdf } from "../src/export/document";
import { brief } from "../tests/briefs";
import { REVIEW } from "../tests/review-briefs";
const key = process.argv[2] ?? "d5-60x120", r = generate(brief(REVIEW[key]!));
if (!r.ok) throw new Error(r.title);
mkdirSync("renders", { recursive: true });
void planPdf(r.plans[0]!, { name: "Family house, Ikorodu", origin: "https://example.com", date: new Date("2026-12-23") }).then((b) => { writeFileSync(`renders/${key}.pdf`, b); console.log(key, b.length, "bytes"); });
