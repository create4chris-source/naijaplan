/** Room sizes a family asks for. Always "at least": the engine may draw larger, never smaller. */
import { FT, isBed, type Brief, type Plan, type RoomType, type Storey } from "./model";
import { clearRect } from "./geometry";

export const SIZED_ROOMS = ["living", "kitchen", "master", "bedroom"] as const;
export type SizedRoom = (typeof SIZED_ROOMS)[number];
/** Short side by long side, in feet, the way rooms are talked about. Links store these pairs, so only add to the lists. */
export const SIZE_CHOICES: Record<SizedRoom, readonly (readonly [number, number])[]> = {
  living: [[14, 16], [16, 18], [16, 20], [18, 20], [20, 22]],
  kitchen: [[10, 12], [12, 12], [12, 14]],
  master: [[12, 14], [14, 14], [14, 16], [16, 18]],
  bedroom: [[12, 12], [12, 14], [14, 14], [14, 16]],
};
export const SIZED_NAMES: Record<SizedRoom, string> = { living: "Living room", kitchen: "Kitchen", master: "Master bedroom", bedroom: "Other bedrooms" };
export const feetText = ([a, b]: readonly [number, number]) => `${a} x ${b} ft`;
export const isChoice = (r: SizedRoom, a: number, b: number) => SIZE_CHOICES[r].some((c) => c[0] === a && c[1] === b);

export interface Want { short: number; long: number }
/** What was asked, in metres, for the rooms this house has. */
export function wanted(b: Brief): Partial<Record<SizedRoom, Want>> {
  const out: Partial<Record<SizedRoom, Want>> = {};
  for (const r of SIZED_ROOMS) { const v = b.roomSizes?.[r]; if (v && (r !== "bedroom" || b.bedrooms > 1)) out[r] = { short: v[0] * FT, long: v[1] * FT }; }
  return out;
}
/** "living room 16 x 18 ft, kitchen 12 x 12 ft", or null when nothing was asked. */
export function askedText(b: Brief): string | null {
  const w = wanted(b), t = SIZED_ROOMS.filter((r) => w[r]).map((r) => `${SIZED_NAMES[r].toLowerCase()} ${feetText(b.roomSizes![r]!)}`);
  return t.length ? t.join(", ") : null;
}

/** Every room that was given a size, and whether the finished drawing reaches it. */
export function askedRooms(p: Plan): { name: string; w: number; h: number; ok: boolean }[] {
  const w = wanted(p.brief), out: ReturnType<typeof askedRooms> = [];
  const of = (t: RoomType) => (t === "living" || t === "kitchen" || isBed(t) ? w[t as SizedRoom] : undefined);
  const each = (s: Storey) => { for (const r of s.rooms) { const n = of(r.type); if (!n) continue; const c = clearRect(s, r); out.push({ name: r.name, w: c.w, h: c.h, ok: Math.min(c.w, c.h) >= n.short - 0.011 && Math.max(c.w, c.h) >= n.long - 0.011 }); } };
  p.buildings.find((b) => b.kind === "main")!.storeys.forEach(each);
  return out;
}
