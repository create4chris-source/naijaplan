import type { Brief } from "@/engine/model";
import { fuzz } from "../fuzz";

/** The same random briefs as houses, asked for as two flats. */
const flats = (b: Brief, i: number): Brief => { const bedrooms = 1 + (i % 4); const { attached: _, ...rest } = b; void _; return { ...rest, houseType: "flats", bedrooms, ensuites: Math.min(b.ensuites, bedrooms) }; };
fuzz(0, 60, undefined, flats);
fuzz(60, 90, "anambra", flats);
fuzz(90, 120, "ekiti", flats);
