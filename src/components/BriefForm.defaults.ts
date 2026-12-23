import { FT, type Brief } from "@/engine/model";

/** What the form starts with: the most common plot and a typical family house. */
export const START: Brief = {
  plot: { kind: "rect", width: 50 * FT, depth: 100 * FT, unit: "ft" }, roadSide: "bottom", north: 0, northKnown: false, ruleSet: "lagos",
  houseType: "bungalow", bedrooms: 3, ensuites: 1, parking: 2, features: ["visitorsToilet", "store", "septic"],
};
