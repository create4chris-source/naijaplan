/** The landing page's flat drawings in one file. The page points to them with <use>, so each is downloaded once and still gets the page's typeface. */
import { siteSheet } from "@/draw/site";
import { storeySheet } from "@/draw/storey";
import { toSvg } from "@/draw/svg";
import { samplePlans } from "@/hero/sample";
import { NIGHT } from "@/theme/colours";

export const dynamic = "force-static";
const part = (id: string, svg: string) => `<g id="${id}">${svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</g>`;

export function GET() {
  const plans = samplePlans(), parts = plans.map((p) => part(p.concept.key, toSvg(storeySheet(p, p.buildings[0]!, p.buildings[0]!.storeys[0]!, true))));
  parts.push(part("site", toSvg(siteSheet(plans[0]!), { recolour: NIGHT })));
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`, { headers: { "Content-Type": "image/svg+xml" } });
}
