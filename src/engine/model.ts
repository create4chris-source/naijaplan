/**
 * The plan object. Everything the app shows (2D sheet, 3D model, areas, checks, PDF)
 * is derived from this one structure. All lengths are metres.
 *
 * Plot coordinates: origin at the front-left corner of the plot, standing on the road
 * and looking in. x runs along the road, y runs away from it.
 */
import type { z } from "zod";
import type * as S from "./schema";

export const PLAN_VERSION = 1;

export type Rect = { x: number; y: number; w: number; h: number };

export const ROOM_TYPES = [
  "living", "dining", "kitchen", "master", "bedroom", "bath", "wc", "wardrobe", "store", "laundry",
  "inverter", "study", "prayer", "lounge", "foyer", "hall", "stair", "porch", "balcony", "court", "shop",
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const SITE_KINDS = [
  "parking", "gate", "pedestrianGate", "path", "drive", "gatehouse", "generator", "borehole", "tank",
  "septic", "soakaway", "outdoorKitchen", "sideFence",
] as const;

export const FEATURES = [
  "visitorsToilet", "familyLounge", "store", "laundry", "outdoorKitchen", "study", "prayerRoom", "bq",
  "gatehouse", "generator", "inverter", "borehole", "overheadTank", "septic", "shop",
] as const;
export type Feature = (typeof FEATURES)[number];

export type Room = z.infer<typeof S.RoomSchema>;
export type Wall = z.infer<typeof S.WallSchema>;
export type Door = z.infer<typeof S.DoorSchema>;
export type PlanWindow = z.infer<typeof S.WindowSchema>;
export type Storey = z.infer<typeof S.StoreySchema>;
export type Stair = z.infer<typeof S.StairSchema>;
export type Building = z.infer<typeof S.BuildingSchema>;
export type SiteItem = z.infer<typeof S.SiteItemSchema>;
export type Setbacks = z.infer<typeof S.SetbacksSchema>;
export type Brief = z.infer<typeof S.BriefSchema>;
export type Plan = z.infer<typeof S.PlanSchema>;
export type Move = z.infer<typeof S.MoveSchema>;
export type DoorMove = z.infer<typeof S.DoorMoveSchema>;

export const FT = 0.3048;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const EPS = 0.011;
/** Sandcrete block walls: 9-inch (225 mm) outside, 6-inch (150 mm) inside. */
export const EXT = 0.225;
/** Septic tanks and soakaways keep this far from any building and the fence. The one Nigerian figure we found: Anambra regulations 2015, 4(14). */
export const DRAIN_GAP = 1.5;
export const INT = 0.15;

export const HABITABLE: ReadonlySet<RoomType> = new Set<RoomType>(["living", "dining", "kitchen", "master", "bedroom", "study", "lounge", "prayer"]);
export const OPEN_AIR: ReadonlySet<RoomType> = new Set<RoomType>(["porch", "balcony", "court"]);
export const CIRCULATION: ReadonlySet<RoomType> = new Set<RoomType>(["foyer", "hall", "stair"]);
/** How many families the building is for. Two flats share one brief: every flat gets the bedrooms and rooms it asks for. In a row of self-contain rooms every room is a home. */
export const homes = (b: Pick<Brief, "houseType" | "bedrooms">) => (b.houseType === "flats" ? 2 : isRooms(b) ? b.bedrooms : 1);
/** Self-contain rooms to let. `bedrooms` is then the number of rooms. */
export const isRooms = (b: Pick<Brief, "houseType">) => b.houseType === "selfcontain";
/** A bathroom with this name has no toilet in it, because the toilet is in a room of its own. */
export const SHOWER = "Shower";
/** What can stand beside self-contain rooms. The rest belongs to a house for one family. */
export const ROOMS_FEATURES: ReadonlySet<Feature> = new Set<Feature>(["gatehouse", "generator", "borehole", "overheadTank", "septic", "shop"]);
/** The fewest and the most bedrooms we draw, for each home. Above 8 homes Anambra asks for a town planner's report, 7(c). */
export const BEDS: Record<Brief["houseType"], readonly [number, number]> = { bungalow: [1, 4], duplex: [3, 5], flats: [1, 4], selfcontain: [2, 8] };
/** A shop at the front of the plot, on wall centre lines: about 13 x 11 ft inside. The house stands `gap` behind it. */
export const SHOP = { W: 4.2, D: 3.6, gap: 3 };
/** How far a shop pushes the house back. */
export const shopDepth = (b: { features: readonly Feature[] }) => (b.features.includes("shop") ? SHOP.D + EXT + SHOP.gap : 0);
export const isBed = (t: RoomType) => t === "bedroom" || t === "master";
