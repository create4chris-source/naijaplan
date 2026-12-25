/** Prices live in dated JSON files, like the planning rules, so a quantity surveyor can correct them without touching code. */
import type { z } from "zod";
import type * as S from "./schema";
import book from "./prices/2026-11.json";

export type PriceBook = Omit<z.infer<typeof S.PriceBookSchema>, "items"> & { items: Record<PriceKey, Price> };
export type Price = z.infer<typeof S.PriceSchema>;
export type Factor = z.infer<typeof S.FactorSchema>;
export type PriceKey = keyof typeof book.items;
export type StageKey = (typeof S.STAGES)[number];

/** Checked against the schema in tests, so the app does not pay for parsing at start-up. */
export const PRICES = book as unknown as PriceBook;
/** Building prices move fast. From this age on we say so beside every total. */
export const OLD_PRICES = 6;
export function monthsOld(now: Date): number {
  const [y, m, d] = PRICES.checked.split("-").map(Number) as [number, number, number];
  return Math.max(0, (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m - (now.getDate() < d ? 1 : 0));
}
export const PRICE_KEYS = Object.keys(book.items) as PriceKey[];

export const FINISHES = ["basic", "standard", "high"] as const;
export type Finish = (typeof FINISHES)[number];
export const FINISH_INFO: Record<Finish, { name: string; hint: string }> = {
  basic: { name: "Basic", hint: "Local tiles, PVC ceilings, simple windows, no built-in wardrobes" },
  standard: { name: "Standard", hint: "Porcelain tiles, POP ceilings, aluminium windows, fitted kitchen and wardrobes" },
  high: { name: "High", hint: "Marble-look tiles, stone-coated roof, hardwood doors, large fitted kitchen" },
};

export const STAGE_INFO: { key: StageKey; name: string }[] = [
  { key: "ground", name: "Groundwork" },
  { key: "walls", name: "Walls and upper floor" },
  { key: "roof", name: "Roof" },
  { key: "openings", name: "Doors and windows" },
  { key: "services", name: "Pipes and wiring" },
  { key: "finishes", name: "Plaster, tiles and paint" },
  { key: "fitted", name: "Kitchen and wardrobes" },
  { key: "site", name: "The compound" },
];

/** Which price area a brief falls in. The brief stores "lagos", "lagos-vi" or "other:Ogun". */
export function placeOf(ruleSet: string) {
  const id = ruleSet === "lagos" ? "lagos" : ruleSet === "lagos-vi" ? "island" : ruleSet === "other:FCT Abuja" || ruleSet === "other:Rivers" ? "abuja" : "other";
  return PRICES.places.find((p) => p.id === id)!;
}
