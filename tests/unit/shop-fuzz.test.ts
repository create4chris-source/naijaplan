import type { Brief } from "@/engine/model";
import { fuzz } from "../fuzz";

/** The same random briefs, every one with a shop in front, and every fifth against a neighbour's wall. */
const shop = (b: Brief, i: number): Brief => ({ ...b, features: b.features.includes("shop") ? b.features : [...b.features, "shop"], ...(i % 5 === 0 && b.plot.kind === "rect" ? { attached: "left" as const } : {}) });
fuzz(200, 260, undefined, shop);
fuzz(260, 290, "anambra", shop);
fuzz(290, 320, "ekiti", shop);
