/**
 * The plan object. Everything the app shows (2D sheet, 3D model, areas, checks, PDF)
 * is derived from this one structure. All lengths are metres.
 *
 * Plot coordinates: origin at the front-left corner of the plot, standing on the road
 * and looking in. x runs along the road, y runs away from it.
 */
import { z } from "zod";

export const PLAN_VERSION = 1;

const num = z.number().finite();

/** `kind` leaves room for polygon rooms and irregular plots (v0.4) without breaking saved files. */
export const RectShape = z.object({ kind: z.literal("rect"), x: num, y: num, w: num.positive(), h: num.positive() });
export type Rect = { x: number; y: number; w: number; h: number };

export const ROOM_TYPES = [
  "living", "dining", "kitchen", "master", "bedroom", "bath", "wc", "wardrobe", "store", "laundry",
  "inverter", "study", "prayer", "lounge", "foyer", "hall", "stair", "porch", "balcony", "court",
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const RoomSchema = z.object({
  id: z.string(),
  type: z.enum(ROOM_TYPES),
  name: z.string(),
  /** Wall centre lines, in plot coordinates. Clear sizes come from `clearRect`. */
  shape: RectShape,
  /** Bedroom this room belongs to, for en-suites and wardrobes. */
  servesRoom: z.string().optional(),
});
export type Room = z.infer<typeof RoomSchema>;

const Pt = z.object({ x: num, y: num });
export const WallSchema = z.object({
  id: z.string(),
  a: Pt,
  b: Pt,
  thickness: num.positive(),
  exterior: z.boolean(),
  /** Rooms on each side; null means open air. */
  rooms: z.tuple([z.string().nullable(), z.string().nullable()]),
});
export type Wall = z.infer<typeof WallSchema>;

export const DoorSchema = z.object({
  id: z.string(),
  wallId: z.string(),
  kind: z.enum(["entrance", "door", "back", "sliding", "opening"]),
  /** Centre of the door on the wall centre line. */
  at: Pt,
  width: num.positive(),
  height: num.positive(),
  axis: z.enum(["x", "y"]),
  between: z.tuple([z.string().nullable(), z.string().nullable()]),
  /** Swing of a hinged leaf: the room it opens into, and which end the hinge is on. */
  swing: z.object({ into: z.string(), hinge: z.enum(["start", "end"]), dir: z.union([z.literal(1), z.literal(-1)]) }).nullable(),
});
export type Door = z.infer<typeof DoorSchema>;

export const WindowSchema = z.object({
  id: z.string(), wallId: z.string(), roomId: z.string(), at: Pt,
  width: num.positive(), height: num.positive(), sill: num.nonnegative(), axis: z.enum(["x", "y"]),
  /** Compass bearing the window faces, in degrees. */
  facing: num,
});
export type PlanWindow = z.infer<typeof WindowSchema>;

export const StoreySchema = z.object({
  level: z.number().int().nonnegative(),
  name: z.string(),
  elevation: num,
  ceiling: num.positive(),
  rooms: z.array(RoomSchema),
  walls: z.array(WallSchema),
  doors: z.array(DoorSchema),
  windows: z.array(WindowSchema),
});
export type Storey = z.infer<typeof StoreySchema>;

export const StairSchema = z.object({
  id: z.string(), kind: z.literal("u"), fromLevel: z.number().int(), toLevel: z.number().int(),
  rect: RectShape, /** Side the stair is entered from. */ entry: z.enum(["left", "right"]),
  risers: z.number().int(), riser: num, going: num, flightWidth: num, landing: num,
});
export type Stair = z.infer<typeof StairSchema>;

export const BuildingSchema = z.object({
  id: z.string(), kind: z.enum(["main", "bq"]), name: z.string(),
  storeys: z.array(StoreySchema).min(1), stairs: z.array(StairSchema),
});
export type Building = z.infer<typeof BuildingSchema>;

export const SITE_KINDS = [
  "parking", "gate", "pedestrianGate", "path", "drive", "gatehouse", "generator", "borehole", "tank",
  "septic", "soakaway", "outdoorKitchen",
] as const;
export const SiteItemSchema = z.object({ id: z.string(), kind: z.enum(SITE_KINDS), name: z.string(), shape: RectShape, note: z.string().optional() });
export type SiteItem = z.infer<typeof SiteItemSchema>;

export const FEATURES = [
  "visitorsToilet", "familyLounge", "store", "laundry", "outdoorKitchen", "study", "prayerRoom", "bq",
  "gatehouse", "generator", "inverter", "borehole", "overheadTank", "septic",
] as const;
export type Feature = (typeof FEATURES)[number];

export const SetbacksSchema = z.object({ front: num.min(0).max(30), rear: num.min(0).max(30), left: num.min(0).max(30), right: num.min(0).max(30) });
export type Setbacks = z.infer<typeof SetbacksSchema>;

export const BriefSchema = z.object({
  plot: z.object({ kind: z.literal("rect"), width: num.min(4).max(200), depth: num.min(6).max(300), unit: z.enum(["ft", "m"]) }),
  /** Where the road and north sit on the user's survey plan. Degrees clockwise from the top of the page. */
  roadSide: z.enum(["top", "right", "bottom", "left"]),
  north: num.min(0).max(359),
  northKnown: z.boolean(),
  ruleSet: z.string(),
  /** Set when the user edits an unverified assumption. */
  ruleOverrides: z.object({ setbacks: SetbacksSchema, maxCoverage: num.min(0.05).max(1) }).optional(),
  houseType: z.enum(["bungalow", "duplex"]),
  bedrooms: z.number().int().min(1).max(5),
  ensuites: z.number().int().min(0).max(5),
  parking: z.number().int().min(0).max(4),
  features: z.array(z.enum(FEATURES)),
});
export type Brief = z.infer<typeof BriefSchema>;

export const PlanSchema = z.object({
  version: z.literal(PLAN_VERSION),
  id: z.string(),
  concept: z.object({ key: z.string(), name: z.string(), idea: z.string() }),
  brief: BriefSchema,
  plot: z.object({ kind: z.literal("rect"), width: num.positive(), depth: num.positive() }),
  /** Compass bearing you face when you stand at the front door looking at the road. */
  frontBearing: num,
  setbacks: SetbacksSchema,
  maxCoverage: num,
  buildings: z.array(BuildingSchema).min(1),
  site: z.array(SiteItemSchema),
  score: num,
  bestFeature: z.string(),
  compromise: z.string(),
  notes: z.array(z.string()),
});
export type Plan = z.infer<typeof PlanSchema>;

export const FT = 0.3048;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const EPS = 0.011;
/** Sandcrete block walls: 9-inch (225 mm) outside, 6-inch (150 mm) inside. */
export const EXT = 0.225;
export const INT = 0.15;

export const HABITABLE: ReadonlySet<RoomType> = new Set<RoomType>(["living", "dining", "kitchen", "master", "bedroom", "study", "lounge", "prayer"]);
export const OPEN_AIR: ReadonlySet<RoomType> = new Set<RoomType>(["porch", "balcony", "court"]);
export const CIRCULATION: ReadonlySet<RoomType> = new Set<RoomType>(["foyer", "hall", "stair"]);
export const isBed = (t: RoomType) => t === "bedroom" || t === "master";
