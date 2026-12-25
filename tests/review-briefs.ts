import type { O } from "./briefs";
const full: O["extra"] = ["generator", "borehole", "septic", "overheadTank"];
/** Briefs whose plans are rendered and reviewed by eye. */
export const REVIEW: Record<string, O> = {
  "b1-50x100": { bedrooms: 1 }, "b2-50x100": { bedrooms: 2, extra: full }, "b3-50x100": { extra: full }, "b3e3-50x100": { ensuites: 3, roadSide: "left" },
  "b4-50x100": { bedrooms: 4, ensuites: 2, extra: ["generator"] }, "b3-60x120": { w: 60, d: 120, ensuites: 2, extra: [...full, "laundry", "familyLounge"] },
  "b4-100x100": { w: 100, d: 100, bedrooms: 4, ensuites: 4, extra: [...full, "laundry", "study", "bq", "gatehouse"], parking: 3 },
  "b2-40x80": { w: 40, d: 80, bedrooms: 2 }, "b3-60x120-bq": { w: 60, d: 120, extra: ["bq", ...full], roadSide: "top" },
  "d3-50x100": { houseType: "duplex", extra: full }, "d4-50x100-bq": { houseType: "duplex", bedrooms: 4, ensuites: 4, extra: ["bq", ...full] },
  "d4-50x100": { houseType: "duplex", bedrooms: 4, ensuites: 3, extra: ["familyLounge", "laundry"], roadSide: "right" }, "d5-60x120": { houseType: "duplex", bedrooms: 5, ensuites: 5, w: 60, d: 120, extra: [...full, "familyLounge", "study", "laundry", "gatehouse", "bq"], parking: 4 },
  "d4-50x100-study": { houseType: "duplex", bedrooms: 4, ensuites: 2, extra: ["study", "prayerRoom", "bq", "gatehouse", "overheadTank"] },
  "b3-half": { w: 45, d: 100, bedrooms: 3, ensuites: 2, extra: ["septic", "borehole"] }, "d3-50x100-side": { houseType: "duplex", bedrooms: 3, ensuites: 3, roadSide: "left", north: 30, extra: ["familyLounge", "generator"] },
  "d3-40x80": { houseType: "duplex", w: 40, d: 80, ensuites: 1 }, "d4-100x100": { houseType: "duplex", w: 100, d: 100, bedrooms: 4, ensuites: 4, extra: [...full, "familyLounge", "study", "prayerRoom", "inverter", "outdoorKitchen"] },
  "s4-50x100": { houseType: "selfcontain", bedrooms: 4, ensuites: 0, features: ["septic", "borehole", "overheadTank", "generator"] }, "s4-50x100-ekiti": { houseType: "selfcontain", bedrooms: 4, ensuites: 0, ruleSet: "ekiti", features: ["septic", "borehole", "overheadTank"] },
  "s6-60x120": { houseType: "selfcontain", bedrooms: 6, ensuites: 0, w: 60, d: 120, roadSide: "left", features: ["septic", "borehole", "overheadTank", "gatehouse"] }, "s8-100x100": { houseType: "selfcontain", bedrooms: 8, ensuites: 0, parking: 4, w: 100, d: 100, features: ["septic", "borehole", "overheadTank", "generator"] },
  "s3-60x60": { houseType: "selfcontain", bedrooms: 3, ensuites: 0, parking: 1, w: 60, d: 60, features: ["septic"] },
};
