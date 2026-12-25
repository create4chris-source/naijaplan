import type { Brief } from "@/engine/model";
import { normalise } from "@/lib/share";
import { toRooms } from "@/lib/retype";
import { fuzz } from "../fuzz";

/** The same random briefs as houses, asked for as self-contain rooms. */
const rooms = (b: Brief, i: number): Brief => normalise(toRooms(b, 2 + (i % 7)));
fuzz(0, 70, undefined, rooms);
fuzz(70, 100, "anambra", rooms);
fuzz(100, 130, "ekiti", rooms);
fuzz(130, 145, "ekiti-gra", rooms);
