/** Room schedule and headline areas, all measured from the plan object. */
import { type Plan } from "@/engine/model";
import { fitsLine } from "@/engine/furniture";
import { builtUpArea, clearRect, coverage, footprintArea, grossArea } from "@/engine/geometry";

export interface ScheduleRow { id: string; name: string; size: string; area: number; /** Furniture the room was drawn with. */ fits: string | null }
export interface ScheduleFloor { key: string; title: string; rows: ScheduleRow[]; gross: number }

export function schedule(p: Plan): ScheduleFloor[] {
  return p.buildings.flatMap((b) => b.storeys.map((s) => ({
    key: `${b.id}-${s.level}`, title: b.kind === "bq" ? "Boys' quarters" : s.name, gross: grossArea(s),
    rows: s.rooms.filter((r) => r.type !== "court").map((r) => { const c = clearRect(s, r); return { id: r.id, name: r.servesRoom ? `${r.name} (${s.rooms.find((q) => q.id === r.servesRoom)?.name ?? "bedroom"})` : r.name, size: `${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`, area: c.w * c.h, fits: fitsLine(s, r) }; }),
  })));
}
export const facts = (p: Plan) => ({ builtUp: builtUpArea(p), footprint: footprintArea(p), coverage: coverage(p), plot: p.plot.width * p.plot.depth });
