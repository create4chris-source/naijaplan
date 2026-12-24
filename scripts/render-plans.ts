/** Renders contact sheets of generated plans, for looking at with human eyes. */
import { mkdirSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { generate } from "../src/engine/generate";
import { storeySheet } from "../src/draw/storey";
import { siteSheet } from "../src/draw/site";
import { toSvg } from "../src/draw/svg";
import { brief, type O } from "../tests/briefs";
import { REVIEW } from "../tests/review-briefs";

const only = process.argv[2];
mkdirSync("renders", { recursive: true });
for (const [name, o] of Object.entries(REVIEW) as [string, O][]) {
  if (only && !name.includes(only)) continue;
  const r = generate(brief(o));
  if (!r.ok) { console.log(name, "REJECTED", r.title, r.reasons.join(" | ")); continue; }
  const cells: { svg: string; w: number; h: number; row: number }[] = [];
  r.plans.forEach((p, row) => {
    for (const d of [...p.buildings[0]!.storeys.map((s) => storeySheet(p, p.buildings[0]!, s, false, true)), siteSheet(p)]) cells.push({ svg: toSvg(d, { font: "Liberation Sans, DejaVu Sans, Arial" }), w: d.x1 - d.x0, h: d.y1 - d.y0, row });
  });
  const H = 24;
  let x = 0;
  const parts: string[] = [];
  for (const c of cells) { const w = (c.w / c.h) * H; parts.push(c.svg.replace("<svg ", `<svg x="${x}" y="0" width="${w}" height="${H}" `)); x += w + 0.4; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} ${H}"><rect width="100%" height="100%" fill="#fff"/>${parts.join("")}</svg>`;
  writeFileSync(`renders/${name}.png`, new Resvg(svg, { fitTo: { mode: "width", value: Math.min(2600, Math.round(x * 42)) }, font: { loadSystemFonts: true } }).render().asPng());
  console.log(name, r.plans.map((p) => `${p.concept.key}:${p.score}`).join(" "), r.note ?? "");
}
