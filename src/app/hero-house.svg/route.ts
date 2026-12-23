/** The finished hero house as a still picture, written once when the site is built. For reduced motion, data saver, weak phones and pages without scripts. */
import { heroData } from "@/hero/data";
import { samplePlans } from "@/hero/sample";
import { draw, fitEnd, matrix, moment } from "@/hero/project";
import { dark } from "@/theme/colours";

export const dynamic = "force-static";
const W = 600, H = 560, n = (v: number) => String(v / 10);

export function GET() {
  const d = heroData(samplePlans()[0]!), v = fitEnd(d, { x: 16, y: 10, w: W - 32, h: H - 90 }), m = matrix(d, v), out: string[] = [];
  // Steps from point to point, in tenths, take less room than full positions.
  const path = (p: number[]) => { let s = "", x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { const a = Math.round(p[i]! * 10), b = Math.round(p[i + 1]! * 10); s += i ? `${i === 2 ? "l" : " "}${n(a - x)} ${n(b - y)}` : `M${n(a)} ${n(b)}`; x = a; y = b; } return `${s}z`; };
  const at = (x: number, y: number) => [m.xx * x + m.xy * y + m.x0, m.yx * x + m.yy * y + m.y0];
  out.push(`<path d="${path([...at(0, 0), ...at(d.plot.w, 0), ...at(d.plot.w, d.plot.d), ...at(0, d.plot.d)])}" fill="${dark.navy}"/>`);
  let colour = "", run = "";
  const flush = () => { if (run) out.push(`<path d="${run}" fill="${colour}" stroke="${colour}"/>`); run = ""; };
  draw(d, v, { rise: moment(1).rise }, (p, c, a) => { if (a < 1) { flush(); out.push(`<path d="${path(p)}" fill="${c}" opacity="${a}"/>`); return; } if (c !== colour) { flush(); colour = c; } run += path(p); });
  flush();
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" stroke-width=".5" stroke-linejoin="round">${out.join("")}</svg>`, { headers: { "Content-Type": "image/svg+xml" } });
}
