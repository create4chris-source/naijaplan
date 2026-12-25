/** Turning a house into self-contain rooms and back. The form and the typed requests do it the same way. */
import { isRooms, ROOMS_FEATURES, type Brief } from "@/engine/model";

/** The rooms we start with when nobody has said how many. */
export const ROOMS_FIRST = 4;

/** Rooms to let: no en-suites, sizes or extras that belong to a house for one family. The land and the cars stay. */
export function toRooms(b: Brief, rooms = ROOMS_FIRST): Brief {
  const next: Brief = { ...b, houseType: "selfcontain", bedrooms: rooms, ensuites: 0, features: b.features.filter((f) => ROOMS_FEATURES.has(f)) };
  delete next.attached; delete next.roomSizes;
  return next;
}
/** Back to a home for a family. What the rooms had no use for comes back from `before`, the house they started as. */
export function toHouse(b: Brief, houseType: Brief["houseType"], before?: Brief | null): Brief {
  if (!isRooms(b)) return { ...b, houseType };
  const own = before ? before.features.filter((f) => !ROOMS_FEATURES.has(f)) : [];
  return { ...b, houseType, bedrooms: before?.bedrooms ?? 3, ensuites: before?.ensuites ?? 1, features: [...b.features, ...own], ...(before?.roomSizes ? { roomSizes: before.roomSizes } : {}), ...(before?.attached && houseType !== "flats" && b.plot.kind === "rect" ? { attached: before.attached } : {}) };
}
