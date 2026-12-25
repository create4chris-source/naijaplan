/** Validation for the plan object. Kept apart from model.ts so the app only downloads Zod when it opens a file or a link. */
import { z } from "zod";
import { FEATURES, PLAN_VERSION, ROOM_TYPES, SITE_KINDS } from "./model";

const num = z.number().finite();
/** Words in a file someone may have changed. Long enough for all of ours, too short to take over the page. */
const words = z.string().max(600), name = z.string().max(80);

/** `kind` leaves room for polygon rooms and irregular plots (v0.4) without breaking saved files. */
export const RectShape = z.object({ kind: z.literal("rect"), x: num, y: num, w: num.positive(), h: num.positive() });

export const RoomSchema = z.object({
  id: z.string(),
  type: z.enum(ROOM_TYPES),
  name,
  /** Wall centre lines, in plot coordinates. Clear sizes come from `clearRect`. */
  shape: RectShape,
  /** Bedroom this room belongs to, for en-suites and wardrobes. */
  servesRoom: z.string().optional(),
});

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

export const DoorSchema = z.object({
  id: z.string(),
  wallId: z.string(),
  kind: z.enum(["entrance", "door", "back", "sliding", "opening", "shutter"]),
  /** Centre of the door on the wall centre line. */
  at: Pt,
  width: num.positive(),
  height: num.positive(),
  axis: z.enum(["x", "y"]),
  between: z.tuple([z.string().nullable(), z.string().nullable()]),
  /** Swing of a hinged leaf: the room it opens into, and which end the hinge is on. */
  swing: z.object({ into: z.string(), hinge: z.enum(["start", "end"]), dir: z.union([z.literal(1), z.literal(-1)]) }).nullable(),
});

export const WindowSchema = z.object({
  id: z.string(), wallId: z.string(), roomId: z.string(), at: Pt,
  width: num.positive(), height: num.positive(), sill: num.nonnegative(), axis: z.enum(["x", "y"]),
  /** Compass bearing the window faces, in degrees. */
  facing: num,
});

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

export const StairSchema = z.object({
  id: z.string(), kind: z.literal("u"), fromLevel: z.number().int(), toLevel: z.number().int(),
  rect: RectShape, /** Side the stair is entered from. */ entry: z.enum(["left", "right"]),
  risers: z.number().int(), riser: num, going: num, flightWidth: num, landing: num,
});

export const BuildingSchema = z.object({
  id: z.string(), kind: z.enum(["main", "bq", "shop"]), name: z.string(),
  storeys: z.array(StoreySchema).min(1), stairs: z.array(StairSchema),
});

export const SiteItemSchema = z.object({ id: z.string(), kind: z.enum(SITE_KINDS), name: z.string(), shape: RectShape, note: z.string().optional() });

export const SetbacksSchema = z.object({ front: num.min(0).max(30), rear: num.min(0).max(30), left: num.min(0).max(30), right: num.min(0).max(30) });

const FeetPair = z.tuple([z.number().int().min(8).max(40), z.number().int().min(8).max(40)]);

export const BriefSchema = z.object({
  plot: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("rect"), width: num.min(4).max(200), depth: num.min(6).max(300), unit: z.enum(["ft", "m"]) }),
    /** Four sides that are not all square: `width` is along the road and `depth` is the left side. */
    z.object({
      kind: z.literal("quad"), width: num.min(4).max(200), depth: num.min(6).max(300), unit: z.enum(["ft", "m"]),
      /** `corner` fixes the shape: the front corner that is square, or the distance from front left to back right. */
      sides: z.object({ back: num.min(2).max(300), right: num.min(4).max(300), corner: z.union([z.literal("left"), z.literal("right"), num.min(4).max(500)]) }),
    }),
  ]),
  /** Where the road and north sit on the user's survey plan. Degrees clockwise from the top of the page. */
  roadSide: z.enum(["top", "right", "bottom", "left"]),
  north: num.min(0).max(359),
  northKnown: z.boolean(),
  ruleSet: z.string(),
  /** Set when the user edits an unverified assumption. */
  ruleOverrides: z.object({ setbacks: SetbacksSchema, maxCoverage: num.min(0.05).max(1) }).optional(),
  /** The side of the plot, seen from the road, where the house stands against a neighbour's: semi-detached, or a terrace for both. */
  attached: z.enum(["left", "right", "both"]).optional(),
  /** `flats` is one flat upstairs and one downstairs. Bedrooms, en-suites and rooms are then for each flat, and parking is for both. */
  houseType: z.enum(["bungalow", "duplex", "flats", "selfcontain"]),
  /** For `selfcontain`, the number of rooms to let. */
  bedrooms: z.number().int().min(1).max(8),
  ensuites: z.number().int().min(0).max(5),
  parking: z.number().int().min(0).max(4),
  features: z.array(z.enum(FEATURES)),
  /** Smallest sizes the family wants, short side by long side in feet. Missing means our usual sizes. */
  roomSizes: z.object({ living: FeetPair, kitchen: FeetPair, master: FeetPair, bedroom: FeetPair }).partial().optional(),
});

/** One wall moved by hand. `by` is in centimetres, and more than zero makes `room` larger. */
export const MoveSchema = z.object({ level: z.number().int().min(0).max(3), room: z.string(), side: z.enum(["left", "right", "front", "back"]), by: z.number().int().min(-2000).max(2000) });

/**
 * One door placed by hand. `side` is the side of the first of its two rooms that it stands on, and `at` is how far its middle is
 * from the start of that room's side, in centimetres, so the door keeps its place when a wall moves. `into` says which of the two rooms it opens into.
 */
export const DoorMoveSchema = z.object({ level: z.number().int().min(0).max(3), door: z.string(), side: z.enum(["left", "right", "front", "back"]), at: z.number().int().min(0).max(6000), hinge: z.enum(["start", "end"]).nullable(), into: z.union([z.literal(0), z.literal(1)]).nullable() });

export const PlanSchema = z.object({
  version: z.literal(PLAN_VERSION),
  id: z.string(),
  concept: z.object({ key: name, name, idea: words }),
  brief: BriefSchema,
  plot: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("rect"), width: num.positive(), depth: num.positive() }),
    /** Width and depth are the box around the land. `margins` are the setbacks from the true boundaries, and the plan's own `setbacks` mark the square-cornered part of the land the house was placed in. */
    z.object({ kind: z.literal("quad"), width: num.positive(), depth: num.positive(), corners: z.array(Pt).length(4), margins: SetbacksSchema }),
  ]),
  /** Compass bearing you face when you stand at the front door looking at the road. */
  frontBearing: num,
  setbacks: z.object({ front: num.min(0).max(300), rear: num.min(0).max(300), left: num.min(0).max(300), right: num.min(0).max(300) }),
  maxCoverage: num,
  buildings: z.array(BuildingSchema).min(1),
  site: z.array(SiteItemSchema),
  score: num,
  bestFeature: words,
  compromise: words,
  notes: z.array(words).max(40),
  /** Walls and doors the family moved, and the house as it was drawn before, so they can go back. */
  edits: z.object({
    moves: z.array(MoveSchema).max(200),
    doors: z.array(DoorMoveSchema).max(80).optional(),
    /** The stairs and the site are missing in files from before outside walls could move. They had not changed. */
    from: z.object({ storeys: z.array(StoreySchema).min(1), stairs: z.array(StairSchema).optional(), site: z.array(SiteItemSchema).optional(), score: num, bestFeature: z.string(), compromise: z.string(), notes: z.array(z.string()) }),
  }).optional(),
});

/** Read a plan from a project file. Throws with a readable message when it is not one of ours. */
export const parsePlan = (x: unknown) => PlanSchema.parse(x);
