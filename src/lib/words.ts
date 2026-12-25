/** Shared wording, so the screen, the PDF and the image always say the same thing. */
import type { Brief, Feature } from "@/engine/model";
import { getRuleSet } from "@/rules";
import { toUnit } from "./share";

export const DISCLAIMER = "Concept design only. Not for construction or approval. Must be reviewed and prepared by a registered architect and structural engineer.";

export const FEATURE_INFO: Record<Feature, { name: string; hint: string }> = {
  visitorsToilet: { name: "Visitors' toilet", hint: "Off the entrance, away from the bedrooms" },
  store: { name: "Kitchen store", hint: "For foodstuff and gas bottles kept inside" },
  familyLounge: { name: "Family lounge", hint: "A second sitting room for the household" },
  laundry: { name: "Laundry", hint: "Washing machine and ironing" },
  study: { name: "Study", hint: "Home office or reading room" },
  prayerRoom: { name: "Prayer room", hint: "A quiet room of its own" },
  outdoorKitchen: { name: "Outdoor kitchen", hint: "For frying, smoking and big pots" },
  bq: { name: "Boys' quarters (BQ)", hint: "One room with its own bathroom, behind or beside the house" },
  gatehouse: { name: "Gatehouse", hint: "A small post beside the gate" },
  generator: { name: "Generator space", hint: "Placed as far from bedroom windows as we can" },
  inverter: { name: "Inverter room", hint: "Batteries and inverter, opening outside" },
  borehole: { name: "Borehole", hint: "Placed far from the soakaway" },
  overheadTank: { name: "Overhead tank", hint: "Water tank on a stand" },
  shop: { name: "Shop in front", hint: "One shop that opens to the road, about 13 x 11 ft, with the house 3 m behind it" },
  septic: { name: "Septic tank and soakaway", hint: "Needed where there is no public sewer" },
};
export const FEATURE_GROUPS: { title: string; items: Feature[] }[] = [
  { title: "Rooms in the house", items: ["visitorsToilet", "store", "familyLounge", "laundry", "study", "prayerRoom", "inverter"] },
  { title: "In the compound", items: ["bq", "shop", "gatehouse", "generator", "borehole", "overheadTank", "septic", "outdoorKitchen"] },
];

const trim = (n: number) => String(Math.round(n * 100) / 100);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The sides of the plot: two for a rectangle. Four when they differ, going round from the road: road, right, back, left. */
const plotSides = ({ plot: p }: Brief) => (p.kind === "quad" ? [p.width, p.sides.right, p.sides.back, p.depth] : [p.width, p.depth]);
export const plotText = (b: Brief) => `${plotSides(b).map((v) => trim(toUnit(v, b.plot.unit))).join(" x ")} ${b.plot.unit}`;
export const plotOther = (b: Brief) => { const u = b.plot.unit === "ft" ? "m" : "ft", d = u === "ft" ? 1 : 2; return `${plotSides(b).map((v) => toUnit(v, u).toFixed(d)).join(" x ")} ${u}`; };
/** One flat upstairs and one downstairs read as two homes. */
const homeText = (b: Brief) => b.houseType === "selfcontain" ? `${b.bedrooms} self-contain rooms` : b.houseType === "flats" ? `Two ${b.bedrooms}-bedroom flats` : `${b.bedrooms}-bedroom ${b.attached ? (b.attached === "both" ? "terraced " : "semi-detached ") : ""}${b.houseType}`;
export const houseText = (b: Brief) => `${homeText(b)}${b.features.includes("shop") ? " and a shop" : ""}`;
export const stateText = (b: Brief) => getRuleSet(b.ruleSet).label;
export const sqm = (n: number) => `${n.toFixed(n < 100 ? 1 : 0)} m²`;
export const sqft = (n: number) => `${Math.round(n / 0.09290304).toLocaleString("en-GB")} sq ft`;
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8]!;

/** Keep a number and its unit on one line. */
export const nb = (t: string) => t.replace(/(\d) (m²|m|sq ft|ft|cars?)(?=[\s.,)]|$)/g, "$1\u00a0$2");

/** "13 ft 2 in" */
export const feet = (metres: number) => { const i = Math.round(metres / 0.0254); return i > 0 && i < 12 ? `${i} in` : `${Math.floor(i / 12)} ft${i % 12 ? ` ${i % 12} in` : ""}`; };
/** A length someone typed, in metres: "3.6", "3,60 m", "12 ft", "12ft 6in" or 12'6" or "6 in". Null when it is not a length. */
export function readLength(text: string): number | null {
  const t = text.trim().toLowerCase().replace(",", ".");
  const m = /^(\d+(?:\.\d+)?)\s*(?:m|metres?)?$/.exec(t);
  if (m) return Number(m[1]);
  const n = /^(\d+(?:\.\d+)?)\s*(?:in|inch|inches|"|\u201d)$/.exec(t);
  if (n) return Number(n[1]) * 0.0254;
  const f = /^(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|'|\u2019)\s*(?:(\d+(?:\.\d+)?)\s*(?:in|inch|inches|"|\u201d)?)?$/.exec(t);
  return f ? (Number(f[1]) * 12 + Number(f[2] ?? 0)) * 0.0254 : null;
}
