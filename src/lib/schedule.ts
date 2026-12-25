/** Room schedule and headline areas, all measured from the plan object. */
import { isRooms, type Plan } from "@/engine/model";
import { fitsLine } from "@/engine/furniture";
import { landArea } from "@/engine/plot";
import { builtUpArea, clearRect, coverage, footprintArea, grossArea } from "@/engine/geometry";

export interface ScheduleRow { id: string; name: string; size: string; area: number; /** Furniture the room was drawn with. */ fits: string | null }
export interface ScheduleFloor { key: string; title: string; rows: ScheduleRow[]; gross: number }

export function schedule(p: Plan): ScheduleFloor[] {
  return p.buildings.flatMap((b) => b.storeys.map((s) => ({
    key: `${b.id}-${s.level}`, title: b.kind === "main" ? s.name : b.name, gross: grossArea(s),
    rows: s.rooms.filter((r) => r.type !== "court").map((r) => { const c = clearRect(s, r); return { id: r.id, name: r.servesRoom ? `${r.name} (${s.rooms.find((q) => q.id === r.servesRoom)?.name ?? "bedroom"})` : r.name, size: `${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`, area: c.w * c.h, fits: fitsLine(s, r) }; }),
  })));
}
export const facts = (p: Plan) => ({ builtUp: builtUpArea(p), footprint: footprintArea(p), coverage: coverage(p), plot: landArea(p.plot) });

/** The rooms people judge a house by. The same list for every plan, so two plans can sit side by side. */
export function mainRooms(p: Plan): { label: string; size: string | null }[] {
  const all = p.buildings.find((b) => b.kind === "main")!.storeys.flatMap((s) => s.rooms.map((r) => { const c = clearRect(s, r); return { type: r.type, w: c.w, h: c.h }; }));
  const pick = (type: string) => all.filter((r) => r.type === type).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  return ([["Living room", "living"], ["Kitchen", "kitchen"], ["Master bedroom", "master"], [isRooms(p.brief) ? "Smallest room" : "Smallest other bedroom", "bedroom"]] as const)
    .map(([label, type]) => { const r = pick(type); return { label, size: r ? `${Math.min(r.w, r.h).toFixed(1)} x ${Math.max(r.w, r.h).toFixed(1)}` : null }; });
}
