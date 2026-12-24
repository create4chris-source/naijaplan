import { FT, type Brief, type Feature } from "../src/engine/model";
export interface O { w?: number; d?: number; unit?: "ft" | "m"; houseType?: Brief["houseType"]; bedrooms?: number; ensuites?: number; parking?: number; extra?: Feature[]; features?: Feature[]; roadSide?: Brief["roadSide"]; north?: number; ruleSet?: string; roomSizes?: Brief["roomSizes"] }
export const brief = (o: O = {}): Brief => {
  const k = o.unit === "m" ? 1 : FT;
  return {
    plot: { kind: "rect", width: (o.w ?? 50) * k, depth: (o.d ?? 100) * k, unit: o.unit ?? "ft" }, roadSide: o.roadSide ?? "bottom", north: o.north ?? 0, northKnown: true,
    ruleSet: o.ruleSet ?? "lagos", houseType: o.houseType ?? "bungalow", bedrooms: o.bedrooms ?? 3, ensuites: o.ensuites ?? 1, parking: o.parking ?? 2,
    features: o.features ?? ["visitorsToilet", "store", ...(o.extra ?? [])], ...(o.roomSizes ? { roomSizes: o.roomSizes } : {}),
  };
};
