/** Repeatable random briefs. The same seed always gives the same list. */
import { FEATURES, FT, type Brief } from "../src/engine/model";
import { STATE_OPTIONS } from "../src/rules";

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function randomBrief(i: number): Brief {
  const r = rng(i * 7919 + 13);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
  const size = r();
  const [w, d] = size < 0.4 ? [50, 100] : size < 0.6 ? [60, 120] : size < 0.72 ? [100, 100] : [Math.round(28 + r() * 90), Math.round(55 + r() * 100)];
  const houseType = pick(["bungalow", "duplex"] as const);
  const bedrooms = houseType === "bungalow" ? 1 + Math.floor(r() * 4) : 3 + Math.floor(r() * 3);
  const p = r() * 0.8;
  const metric = r() < 0.2;
  return {
    plot: { kind: "rect", width: metric ? Math.round(w * FT * 10) / 10 : w * FT, depth: metric ? Math.round(d * FT * 10) / 10 : d * FT, unit: metric ? "m" : "ft" },
    roadSide: pick(["bottom", "top", "left", "right"] as const), north: pick([0, 0, 0, 45, 120, 200, 333]), northKnown: r() < 0.8,
    ruleSet: r() < 0.6 ? "lagos" : pick(STATE_OPTIONS).value, houseType, bedrooms, ensuites: Math.floor(r() * (bedrooms + 1)), parking: Math.floor(r() * 5),
    features: FEATURES.filter((f) => r() < (f === "visitorsToilet" ? 0.8 : f === "store" ? 0.6 : p)),
  };
}
