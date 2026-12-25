/** How much of each thing a plan needs, measured from the plan object. No structure: the frame and floors are priced by floor area only. */
import { EXT, isBed, type Building, type Plan, type Room, type Storey } from "@/engine/model";
import { clearArea, clearRect, covered, grossArea, ROOF, wallLength } from "@/engine/geometry";
import { landEdge } from "@/engine/plot";
import { sharedOn } from "@/rules";
import type { PriceKey } from "./prices";

export type Quantities = Record<PriceKey, number>;

const TILE_HEIGHT = 2.1, KITCHEN_BAND = 0.6;
const WET: Partial<Record<Room["type"], number>> = { bath: 1, kitchen: 1, wc: 0.5, laundry: 0.5 };
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);

/** Length of outside wall on a shared boundary, for one floor. */
function sharedLength(p: Plan, s: Storey, side: "left" | "right"): number {
  if (!sharedOn(p.brief, side)) return 0;
  const line = side === "left" ? 0 : p.plot.width;
  return sum(s.walls.filter((w) => w.exterior && w.a.x === w.b.x && Math.abs(w.a.x - line) < 0.5), wallLength);
}

/** Sloping roof area over a building, eaves included. There are no eaves over a neighbour's land. */
function roofArea(p: Plan, b: Building): number {
  const plan = Math.max(...b.storeys.map((s) => {
    const edge = sum(s.walls.filter((w) => w.exterior), wallLength);
    const shut = b.kind === "main" ? (["left", "right"] as const).map((k) => sharedLength(p, s, k)).filter((l) => l > 0) : [];
    return grossArea(s) + (edge - sum(shut, (l) => l)) * ROOF.eaves + (4 - 2 * shut.length) * ROOF.eaves ** 2;
  }));
  return plan / Math.cos((ROOF.pitch * Math.PI) / 180);
}

function wallsOf(s: Storey) {
  let outer = 0, inner = 0;
  for (const w of s.walls) {
    const holes = sum(s.doors.filter((d) => d.wallId === w.id), (d) => d.width * d.height) + sum(s.windows.filter((q) => q.wallId === w.id), (q) => q.width * q.height);
    const area = Math.max(0, wallLength(w) * s.ceiling - holes);
    if (w.thickness >= EXT - 0.001) outer += area; else inner += area;
  }
  return { outer, inner };
}

function wallTiles(s: Storey): number {
  return sum(s.rooms, (r) => {
    const c = clearRect(s, r), round = 2 * (c.w + c.h);
    if (r.type === "bath" || r.type === "wc") return round * TILE_HEIGHT - sum(s.doors.filter((d) => d.between.includes(r.id)), (d) => d.width * TILE_HEIGHT);
    return r.type === "kitchen" ? round * KITCHEN_BAND : 0;
  });
}

export function quantities(p: Plan, fenced: boolean): Quantities {
  const q = Object.fromEntries([
    "ground", "wallOuter", "wallInner", "frame1", "frame2", "upperFloor", "stair", "roofTimber", "roofCover", "roofEdges", "windows", "windowBars", "doorsInner", "doorsOuter", "shutter",
    "plumbing", "electrical", "plaster", "screed", "floorTiles", "wallTiles", "ceilings", "paintInner", "paintOuter", "kitchen", "wardrobes",
    "septic", "borehole", "tank", "paving", "fence", "gate", "gatehouse", "outdoorKitchen",
  ].map((k) => [k, 0])) as Quantities;

  for (const b of p.buildings) {
    const floors = sum(b.storeys, grossArea), roof = roofArea(p, b), top = b.storeys.length - 1;
    q.ground += grossArea(b.storeys[0]!);
    q.upperFloor += sum(b.storeys.slice(1), grossArea);
    q[top > 0 ? "frame2" : "frame1"] += floors;
    q.electrical += floors;
    q.stair += b.stairs.length;
    q.roofTimber += roof; q.roofCover += roof; q.roofEdges += roof;
    b.storeys.forEach((s, i) => {
      const { outer, inner } = wallsOf(s), tiled = wallTiles(s), rooms = covered(s);
      q.wallOuter += outer; q.wallInner += inner;
      q.plaster += 2 * (outer + inner);
      q.paintOuter += outer; q.paintInner += outer + 2 * inner - tiled;
      q.wallTiles += tiled;
      // The stair has no floor of its own upstairs, and no ceiling below the top floor.
      const floor = sum(rooms.filter((r) => !(r.type === "stair" && i > 0)), (r) => clearArea(s, r));
      q.floorTiles += floor; q.screed += floor;
      q.ceilings += sum(rooms.filter((r) => !(r.type === "stair" && i < top)), (r) => clearArea(s, r));
      q.windows += sum(s.windows, (w) => w.width * w.height) + sum(s.doors.filter((d) => d.kind === "sliding"), (d) => d.width * d.height);
      q.windowBars += s.windows.length;
      q.doorsInner += s.doors.filter((d) => d.kind === "door").length;
      q.doorsOuter += s.doors.filter((d) => d.kind === "entrance" || d.kind === "back").length;
      q.shutter += s.doors.filter((d) => d.kind === "shutter").length;
      q.plumbing += sum(s.rooms, (r) => WET[r.type] ?? 0);
      q.kitchen += s.rooms.filter((r) => r.type === "kitchen").length;
      q.wardrobes += s.rooms.filter((r) => isBed(r.type)).length;
    });
  }

  let gates = 0, inner = 0;
  for (const i of p.site) {
    const area = i.shape.w * i.shape.h;
    if (i.kind === "parking" || i.kind === "path" || i.kind === "drive") q.paving += area;
    else if (i.kind === "sideFence") inner += i.shape.h;
    else if (i.kind === "septic" || i.kind === "borehole" || i.kind === "tank") q[i.kind] += 1;
    else if (i.kind === "gatehouse" || i.kind === "outdoorKitchen") q[i.kind] += area;
    else if (i.kind === "gate" || i.kind === "pedestrianGate") { gates += i.shape.w; if (fenced && i.kind === "gate") q.gate += 1; }
  }
  if (fenced) q.fence = landEdge(p.plot) - gates + inner;
  return q;
}

/** How much of the walling and frame is above the ground floor. A duplex is often paused at the decking, so those are two stages. */
export function upstairsShare(p: Plan): Partial<Record<PriceKey, number>> {
  const all = { wallOuter: 0, wallInner: 0, frame2: 0 }, up = { ...all };
  for (const b of p.buildings) b.storeys.forEach((s, i) => {
    const { outer, inner } = wallsOf(s), parts = { wallOuter: outer, wallInner: inner, frame2: b.storeys.length > 1 ? grossArea(s) : 0 };
    for (const k of ["wallOuter", "wallInner", "frame2"] as const) { all[k] += parts[k]; if (i > 0) up[k] += parts[k]; }
  });
  return Object.fromEntries((["wallOuter", "wallInner", "frame2"] as const).filter((k) => up[k] > 0).map((k) => [k, up[k] / all[k]]));
}
