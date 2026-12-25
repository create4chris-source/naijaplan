/**
 * Furniture and fittings, worked out from the finished plan. Nothing here is saved: the same plan always
 * gives the same furniture, so old links and project files get it too.
 *
 * An item is only placed when it stays clear of doors and leaves a way through the room.
 */
import { grow, overlaps, sideOf, clearRect } from "./geometry";
import { swingRect } from "./realise";
import { SHOWER, isBed, type Rect, type Room, type Storey } from "./model";

export type Side = "front" | "back" | "left" | "right";
export type Kind =
  | "bed" | "bedside" | "wardrobe" | "dresser" | "desk" | "shelf" | "sofa" | "tv" | "table" | "rug" | "dining" | "sideboard"
  | "counter" | "sink" | "cooker" | "fridge" | "washer" | "shower" | "wc" | "basin" | "rail";

export interface Item {
  kind: Kind;
  room: string;
  rect: Rect;
  /** The wall its back is against, or faces when it stands free. */
  side: Side;
  /** Loose things are brought in by the owner, and can be hidden. The rest are fittings. */
  loose: boolean;
  /** Lies under or on top of other things, so it takes no floor of its own. */
  flat?: boolean;
  /** People a sofa or a dining table seats. */
  seats?: number;
  /** How people ask for it in a shop. */
  size?: string;
}

const SIDES: Side[] = ["back", "front", "left", "right"];
const OPPOSITE: Record<Side, Side> = { front: "back", back: "front", left: "right", right: "left" };
const across = (s: Side) => s === "front" || s === "back";

/** Part of an item: `u` runs along its back, `v` comes out from it. */
export function part(i: Pick<Item, "rect" | "side">, u: number, v: number, du: number, dv: number): Rect {
  const q = i.rect;
  if (i.side === "front") return { x: q.x + u, y: q.y + v, w: du, h: dv };
  if (i.side === "back") return { x: q.x + u, y: q.y + q.h - v - dv, w: du, h: dv };
  if (i.side === "left") return { x: q.x + v, y: q.y + u, w: dv, h: du };
  return { x: q.x + q.w - v - dv, y: q.y + u, w: dv, h: du };
}
/** Width along the back, and depth out from it. */
export const extent = (i: Pick<Item, "rect" | "side">) => (across(i.side) ? { w: i.rect.w, d: i.rect.h } : { w: i.rect.h, d: i.rect.w });

/** Half the width of a person walking through, so every way through is at least 55 cm. */
export const BODY = 0.275;
const STEP = 0.1;

interface Space {
  s: Storey; r: Room; c: Rect;
  /** Floor that must stay empty for doors. */
  busy: Rect[];
  /** Where each door lets people in. */
  doors: { x: number; y: number }[];
  windows: { side: Side; rect: Rect }[];
  items: Item[];
  /** Floor people must still reach, such as one side of a bed. Any one zone of a set will do. */
  goals: Rect[][];
}

/** Can someone walk from the first door to every other door, and into every goal? */
export function walkable(c: Rect, solids: Rect[], doors: { x: number; y: number }[], goals: Rect[][]): boolean {
  if (!doors.length) return true;
  const x0 = c.x + BODY, y0 = c.y + BODY, nx = Math.floor((c.w - 2 * BODY) / STEP + 1e-6) + 1, ny = Math.floor((c.h - 2 * BODY) / STEP + 1e-6) + 1;
  if (nx < 1 || ny < 1) return true;
  const shut = new Uint8Array(nx * ny), e = BODY - 0.005;
  for (const q of solids) {
    const i0 = Math.max(0, Math.ceil((q.x - e - x0) / STEP)), i1 = Math.min(nx - 1, Math.floor((q.x + q.w + e - x0) / STEP));
    const j0 = Math.max(0, Math.ceil((q.y - e - y0) / STEP)), j1 = Math.min(ny - 1, Math.floor((q.y + q.h + e - y0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) shut[j * nx + i] = 1;
  }
  const at = (p: { x: number; y: number }) => Math.min(ny - 1, Math.max(0, Math.round((p.y - y0) / STEP))) * nx + Math.min(nx - 1, Math.max(0, Math.round((p.x - x0) / STEP)));
  const start = at(doors[0]!);
  if (shut[start]) return false;
  const seen = new Uint8Array(nx * ny), todo = [start];
  seen[start] = 1;
  while (todo.length) {
    const k = todo.pop()!, i = k % nx;
    for (const n of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (n >= 0 && n < shut.length && !shut[n] && !seen[n]) { seen[n] = 1; todo.push(n); }
  }
  if (!doors.every((d) => seen[at(d)])) return false;
  return goals.every((zones) => zones.some((z) => {
    for (let j = Math.max(0, Math.ceil((z.y - y0) / STEP - 1e-6)); j < ny && y0 + j * STEP <= z.y + z.h + 1e-6; j++)
      for (let i = Math.max(0, Math.ceil((z.x - x0) / STEP - 1e-6)); i < nx && x0 + i * STEP <= z.x + z.w + 1e-6; i++) if (seen[j * nx + i]) return true;
    return false;
  }));
}

function open(s: Storey, r: Room): Space {
  const c = clearRect(s, r), busy: Rect[] = [], doors: Space["doors"] = [];
  for (const d of s.doors) {
    if (!d.between.includes(r.id)) continue;
    const q = swingRect(d, s.walls.find((x) => x.id === d.wallId)!.thickness);
    if (q && d.swing?.into === r.id) busy.push(q);
    busy.push(d.axis === "x" ? { x: d.at.x - d.width / 2 - 0.05, y: d.at.y - 0.75, w: d.width + 0.1, h: 1.5 } : { x: d.at.x - 0.75, y: d.at.y - d.width / 2 - 0.05, w: 1.5, h: d.width + 0.1 });
    doors.push(d.at);
  }
  const windows = s.windows.filter((w) => w.roomId === r.id).map((w) => ({
    side: sideOf(r, s.walls.find((x) => x.id === w.wallId)!),
    rect: w.axis === "x" ? { x: w.at.x - w.width / 2, y: w.at.y - 0.5, w: w.width, h: 1 } : { x: w.at.x - 0.5, y: w.at.y - w.width / 2, w: 1, h: w.width },
  }));
  return { s, r, c, busy, doors, windows, items: [], goals: [] };
}

const solidsOf = (k: Space, more: Rect[] = []) => [...k.items.filter((i) => !i.flat).map((i) => i.rect), ...more];
const within = (q: Rect, c: Rect) => q.x >= c.x - 0.001 && q.y >= c.y - 0.001 && q.x + q.w <= c.x + c.w + 0.001 && q.y + q.h <= c.y + c.h + 0.001;
const free = (k: Space, q: Rect, more: Rect[] = []) => within(q, k.c) && !k.busy.some((b) => overlaps(b, q, 0.01)) && !solidsOf(k, more).some((b) => overlaps(b, q, 0.01));
const blocks = (k: Space, q: Rect, side: Side) => k.windows.some((w) => w.side === side && overlaps(w.rect, q, 0.05));
const ways = (k: Space, more: Rect[] = [], goals: Rect[][] = []) => walkable(k.c, solidsOf(k, more), k.doors, [...k.goals, ...goals]);

/** Every place along a wall, in small steps, with both ends and the middle always tried. */
function along(c: Rect, side: Side, w: number, d: number, step = 0.1): Rect[] {
  const h = across(side), lo = h ? c.x : c.y, hi = (h ? c.x + c.w : c.y + c.h) - w;
  if (hi < lo - 0.001 || d > (h ? c.h : c.w)) return [];
  const at = new Set([lo, hi, (lo + hi) / 2]);
  for (let p = lo + step; p < hi; p += step) at.add(p);
  return [...at].map((p) => (h ? { x: p, y: side === "front" ? c.y : c.y + c.h - d, w, h: d } : { x: side === "left" ? c.x : c.x + c.w - d, y: p, w: d, h: w }));
}
/** Floor directly in front of an item. */
const before = (rect: Rect, side: Side, depth: number): Rect => { const e = extent({ rect, side }); return part({ rect, side }, 0, e.d, e.w, depth); };
/** How far an item is from the nearest corner, along its wall. */
const fromCorner = (c: Rect, q: Rect, side: Side) => (across(side) ? Math.min(q.x - c.x, c.x + c.w - q.x - q.w) : Math.min(q.y - c.y, c.y + c.h - q.y - q.h));
const doorsOn = (k: Space, side: Side) => k.s.doors.filter((d) => d.between.includes(k.r.id) && sideOf(k.r, k.s.walls.find((w) => w.id === d.wallId)!) === side).length;

interface Against { kind: Kind; w: number; d: number; sides?: Side[]; tall?: boolean; front?: number; size?: string; score?: (q: Rect, side: Side) => number }
/** The best place for something that stands against a wall, or null. */
function against(k: Space, o: Against, more: Rect[] = [], goals: Rect[][] = []): Item | null {
  const list: { rect: Rect; side: Side; v: number }[] = [];
  for (const side of o.sides ?? SIDES) for (const rect of along(k.c, side, o.w, o.d)) {
    if (!free(k, rect, more) || (o.tall && blocks(k, rect, side))) continue;
    if (o.front) { const z = before(rect, side, o.front); if (!within(z, k.c) || solidsOf(k, more).some((b) => overlaps(b, z, 0.02))) continue; }
    list.push({ rect, side, v: o.score ? o.score(rect, side) : -fromCorner(k.c, rect, side) });
  }
  list.sort((a, b) => b.v - a.v);
  for (const { rect, side } of list.slice(0, 12)) if (ways(k, [...more, rect], [...goals, ...(o.front ? [[before(rect, side, o.front)]] : [])])) return { kind: o.kind, room: k.r.id, rect, side, loose: true, size: o.size };
  return null;
}
function add(k: Space, o: Against): Item | null {
  const i = against(k, o);
  if (i) { k.items.push(i); if (o.front) k.goals.push([before(i.rect, i.side, o.front)]); }
  return i;
}

/* Bedrooms. Beds are sold by mattress size in feet. The frame adds about 10 cm. */
const BEDS = [{ size: "6 x 6 ft", w: 1.93 }, { size: "4½ x 6 ft", w: 1.47 }, { size: "3½ x 6 ft", w: 1.16 }];
const BED_L = 2.05, BESIDE = 0.55;

function bedroom(k: Space) {
  const { c } = k, walkIn = k.s.rooms.some((r) => r.type === "wardrobe" && r.servesRoom === k.r.id);
  type Bed = { item: Item; goals: Rect[][]; robe: Item | null };
  const robes = [1.8, 1.5, 1.2, 0.9];
  let best: Bed | null = null, worth = -1;
  // A smaller bed is only used when it wins a proper wardrobe, or when the larger one does not fit.
  for (const b of BEDS.slice(k.r.type === "master" ? 0 : 1)) {
    const list: { rect: Rect; side: Side; v: number; zones: Rect[] }[] = [];
    for (const side of SIDES) for (const rect of along(c, side, b.w, BED_L)) {
      if (!free(k, rect)) continue;
      const it = { rect, side }, zones = [part(it, -BESIDE, 0.5, BESIDE, BED_L - 0.5), part(it, b.w, 0.5, BESIDE, BED_L - 0.5)].filter((z) => within(z, c));
      if (!zones.length) continue;
      const mid = across(side) ? Math.abs(rect.x + b.w / 2 - c.x - c.w / 2) : Math.abs(rect.y + b.w / 2 - c.y - c.h / 2);
      list.push({ rect, side, zones, v: (zones.length > 1 ? 3 : 0) - mid * 0.6 - (blocks(k, rect, side) ? 1.5 : 0) - (doorsOn(k, side) ? 1 : 0) });
    }
    list.sort((p, q) => q.v - p.v);
    let tried = 0;
    for (const { rect, side, zones } of list) {
      if (tried >= 14) break;
      if (!ways(k, [rect], [zones])) continue;
      tried++;
      let robe: Item | null = null;
      if (!walkIn) for (const w of robes) if ((robe = against(k, { kind: "wardrobe", w, d: 0.6, tall: true, front: 0.6 }, [rect], [zones]))) break;
      const got = walkIn ? 2 : robe ? (extent(robe).w >= 1.2 ? 2 : 1) : 0;
      if (got > worth) { worth = got; best = { item: { kind: "bed", room: k.r.id, rect, side, loose: true, size: b.size }, goals: [zones], robe }; }
      if (got === 2) break;
    }
    if (worth === 2) break;
  }
  if (!best) return;
  k.items.push(best.item); k.goals.push(...best.goals);
  if (best.robe) { k.items.push(best.robe); k.goals.push([before(best.robe.rect, best.robe.side, 0.6)]); }
  const w = extent(best.item).w;
  for (const u of [-0.47, w + 0.02]) {
    const rect = part(best.item, u, 0, 0.45, 0.4);
    if (free(k, rect) && ways(k, [rect])) k.items.push({ kind: "bedside", room: k.r.id, rect, side: best.item.side, loose: true });
  }
  if (c.w * c.h > 13) add(k, { kind: "dresser", w: 1, d: 0.42, front: 0.6, score: (q, side) => (side === OPPOSITE[best!.item.side] ? 1 : 0) - fromCorner(c, q, side) * 0.3 - (blocks(k, q, side) ? 0.4 : 0) });
}

/** Sofas facing a television, with a low table between. */
function seating(k: Space) {
  const { c } = k;
  for (const [sofaW, seats, tvW] of [[2.1, 3, 1.6], [2.1, 3, 1.2], [1.55, 2, 1.2]] as const) {
    const list: { tv: Rect; sofa: Rect; table: Rect | null; side: Side; v: number }[] = [];
    for (const side of SIDES) {
      const h = across(side), D = h ? c.h : c.w, lo = h ? c.x : c.y, len = h ? c.w : c.h, back = OPPOSITE[side];
      const gaps = [...new Set([D - 0.4 - 0.9, 2.2, 2.6, 3])].filter((g) => g >= 1.5 && g <= 4.2 && (Math.abs(g - (D - 1.3)) < 0.001 || D - g - 1.3 >= 0.7));
      for (const tv of along(c, side, tvW, 0.4, 0.2)) {
        if (!free(k, tv)) continue;
        const mid = (h ? tv.x : tv.y) + tvW / 2, glare = blocks(k, tv, side) ? 2.5 : 0;
        for (const g of gaps) for (const off of [0, -0.3, 0.3, -0.6, 0.6]) {
          const u = mid + off - sofaW / 2 - (h ? tv.x : tv.y);
          const sofa = part({ rect: tv, side }, u, 0.4 + g, sofaW, 0.9);
          if (!free(k, sofa)) continue;
          let table: Rect | null = g >= 1.9 ? part({ rect: tv, side }, u + sofaW / 2 - 0.5, g - 0.55, 1, 0.55) : null;
          if (table && !free(k, table)) table = null;
          const wall = Math.abs(g - (D - 1.3)) < 0.001;
          list.push({ tv, sofa, table, side: back, v: (wall ? 1 : 0) + (table ? 0.8 : 0) - Math.abs(g - 2.7) * 0.8 - Math.abs(off) - glare - Math.abs(mid - lo - len / 2) * 0.35 - doorsOn(k, side) * 0.2 });
        }
      }
    }
    list.sort((a, b) => b.v - a.v);
    for (const p of list.slice(0, 40)) {
      const put: Rect[] = [p.tv, p.sofa, ...(p.table ? [p.table] : [])];
      if (!ways(k, put)) continue;
      const base = { room: k.r.id, loose: true };
      k.items.push({ ...base, kind: "tv", rect: p.tv, side: OPPOSITE[p.side] }, { ...base, kind: "sofa", rect: p.sofa, side: p.side, seats });
      if (p.table) {
        k.items.push({ ...base, kind: "table", rect: p.table, side: p.side });
        const rug = grow(p.table, 0.55);
        if (within(rug, c)) k.items.unshift({ ...base, kind: "rug", rect: rug, side: p.side, flat: true });
        // One seat on each side of the table, the larger first.
        const ends: [number, Side][] = [[sofaW / 2 - 0.9 - 0.85, across(p.side) ? "left" : "front"], [sofaW / 2 + 0.9, across(p.side) ? "right" : "back"]];
        let pair = 2;
        for (const [u, side] of ends) for (const n of pair === 2 ? [2, 1] : [1]) {
          const rect = part({ rect: p.sofa, side: p.side }, u, 1, 0.85, n === 2 ? 1.5 : 0.85);
          if (!free(k, rect) || !ways(k, [rect])) continue;
          k.items.push({ ...base, kind: "sofa", rect, side, seats: n });
          if (n === 2) pair = 1;
          break;
        }
      }
      return;
    }
  }
  for (const [w, seats] of [[2.1, 3], [1.55, 2]] as const) { const s = add(k, { kind: "sofa", w, d: 0.9, front: 0.6 }); if (s) { s.seats = seats; return; } }
}

/** Table size, and the floor it takes with the chairs pushed in. */
export const TABLES = { 8: { w: 1.9, d: 1, ends: true }, 6: { w: 1.5, d: 0.9, ends: true }, 4: { w: 1.2, d: 0.8, ends: false } } as const;
export const CHAIR = { w: 0.45, d: 0.45, out: 0.35 };

/** Chairs of a dining table, in the item's own directions. */
export function chairs(seats: number): { u: number; v: number; du: number; dv: number; back: "near" | "far" | "start" | "end" }[] {
  const t = TABLES[seats as keyof typeof TABLES], o = CHAIR.out, u0 = t.ends ? o : 0, side = (seats - (t.ends ? 2 : 0)) / 2, out = [];
  for (let i = 0; i < side; i++) {
    const u = u0 + (t.w * (i + 0.5)) / side - CHAIR.w / 2;
    out.push({ u, v: 0, du: CHAIR.w, dv: CHAIR.d, back: "near" as const }, { u, v: 2 * o + t.d - CHAIR.d, du: CHAIR.w, dv: CHAIR.d, back: "far" as const });
  }
  if (t.ends) { const v = o + t.d / 2 - CHAIR.w / 2; out.push({ u: 0, v, du: CHAIR.d, dv: CHAIR.w, back: "start" as const }, { u: 2 * o + t.w - CHAIR.d, v, du: CHAIR.d, dv: CHAIR.w, back: "end" as const }); }
  return out;
}

function dining(k: Space) {
  const { c } = k, area = c.w * c.h;
  for (const seats of [8, 6, 4] as const) {
    if (seats === 8 && area < 15) continue;
    const t = TABLES[seats], W = t.w + (t.ends ? 2 * CHAIR.out : 0), D = t.d + 2 * CHAIR.out, list: { rect: Rect; side: Side; v: number }[] = [];
    for (const side of ["front", "left"] as const) {
      const [w, h] = side === "front" ? [W, D] : [D, W], sx = c.w - w, sy = c.h - h;
      if (sx < 0 || sy < 0) continue;
      for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
        const x = c.x + (sx / 2) * (1 + i / 10), y = c.y + (sy / 2) * (1 + j / 10);
        list.push({ rect: { x, y, w, h }, side, v: -Math.hypot((sx / 20) * i, (sy / 20) * j) - ((side === "front") === (c.w >= c.h) ? 0 : 0.4) });
      }
    }
    list.sort((a, b) => b.v - a.v);
    let tried = 0;
    for (const { rect, side } of list) {
      if (!free(k, rect)) continue;
      if (++tried > 40) break;
      if (!ways(k, [rect])) continue;
      k.items.push({ kind: "dining", room: k.r.id, rect, side, loose: true, seats });
      if (area > 13) add(k, { kind: "sideboard", w: 1.4, d: 0.42, front: 0.55, score: (q, s) => (blocks(k, q, s) ? -1 : 0) - doorsOn(k, s) * 0.3 });
      return;
    }
  }
}

/** Worktops under the window and along the quieter side wall. */
function kitchen(k: Space) {
  const { r, c } = k, w0 = k.windows[0], first: Side = w0?.side ?? "back";
  const other = (across(first) ? (["left", "right"] as Side[]) : (["back", "front"] as Side[])).sort((a, b) => doorsOn(k, a) - doorsOn(k, b))[0]!;
  const runs: Item[] = [];
  for (const side of [first, other]) {
    const h = across(side), strip = { side, rect: h ? { x: c.x, y: side === "front" ? c.y : c.y + c.h - 0.6, w: c.w, h: 0.6 } : { x: side === "left" ? c.x : c.x + c.w - 0.6, y: c.y, w: 0.6, h: c.h } };
    let bits = [h ? [c.x, c.x + c.w] : [c.y, c.y + c.h]];
    for (const b of [...k.busy, ...runs.map((i) => i.rect)]) if (overlaps(b, strip.rect, 0.02)) {
      const [a0, a1] = h ? [b.x, b.x + b.w] : [b.y, b.y + b.h];
      bits = bits.flatMap(([p, q]) => (a1! <= p! || a0! >= q! ? [[p!, q!]] : [[p!, a0!], [a1!, q!]]));
    }
    const made: Item[] = [];
    for (const [p, q] of bits) if (q! - p! > 0.55) made.push({ kind: "counter", room: r.id, side, loose: false, rect: h ? { x: p!, y: strip.rect.y, w: q! - p!, h: 0.6 } : { x: strip.rect.x, y: p!, w: 0.6, h: q! - p! } });
    runs.push(...made);
  }
  k.items.push(...runs);
  // The sink goes in every long worktop under the window side, as before. The cooker takes the longest one left.
  const long = runs.filter((i) => extent(i).w > 1), sinks = long.filter((i) => i.side === first);
  for (const i of sinks) k.items.push({ kind: "sink", room: r.id, side: i.side, loose: false, flat: true, rect: part(i, extent(i).w / 2 - 0.3, 0.12, 0.6, 0.36) });
  const spot = runs.filter((i) => i.side !== first && extent(i).w >= 0.7).sort((a, b) => extent(b).w - extent(a).w)[0];
  if (spot) k.items.push({ kind: "cooker", room: r.id, side: spot.side, loose: true, flat: true, rect: part(spot, extent(spot).w / 2 - 0.3, 0, 0.6, 0.6) });
  else { const i = sinks.find((x) => extent(x).w >= 2); if (i) k.items.push({ kind: "cooker", room: r.id, side: i.side, loose: true, flat: true, rect: part(i, 0.1, 0, 0.6, 0.6) }); }
const stand = add(k, { kind: "fridge", w: 0.7, d: 0.7, tall: true, front: 0.6, score: (q, side) => (runs.some((i) => overlaps(grow(i.rect, 0.15), q, 0.02)) ? 0.6 : 0) - fromCorner(c, q, side) });
  if (stand) return;
  // No free wall, so the fridge takes the end of a worktop, away from the sink, the cooker and the windows.
  const used = k.items.filter((i) => i.kind === "sink" || i.kind === "cooker").map((i) => grow(i.rect, 0.05));
  const ends = runs.filter((i) => extent(i).w >= 1.5).flatMap((i) => [0, extent(i).w - 0.6].map((u) => ({ side: i.side, rect: part(i, u, 0, 0.6, 0.6), corner: runs.some((o) => o !== i && overlaps(grow(o.rect, 0.05), part(i, u, 0, 0.6, 0.6), 0.02)) })))
    .filter((e) => !blocks(k, e.rect, e.side) && !used.some((b) => overlaps(b, e.rect, 0.01))).sort((a, b) => Number(a.corner) - Number(b.corner));
  if (ends[0]) k.items.push({ kind: "fridge", room: r.id, side: ends[0].side, loose: true, flat: true, rect: ends[0].rect });
}

/** Bathroom pieces go into corners. */
function wet(k: Space) {
  const { c, r } = k, taken = [...k.busy];
  const put = (kind: Kind, w: number, d: number) => {
    let best: Item | null = null, bs = -Infinity;
    for (const side of SIDES) {
      const h = across(side), lo = h ? c.x : c.y, hi = (h ? c.x + c.w : c.y + c.h) - w;
      for (let p = lo; p <= hi + 1e-6; p += Math.max(0.05, (hi - lo) / 12)) {
        const q: Rect = h ? { x: p, y: side === "front" ? c.y : c.y + c.h - d, w, h: d } : { x: side === "left" ? c.x : c.x + c.w - d, y: p, w: d, h: w };
        const v = -Math.min(q.x - c.x, c.x + c.w - q.x - q.w) - Math.min(q.y - c.y, c.y + c.h - q.y - q.h);
        if (v > bs && !taken.some((b) => overlaps(b, q, 0.01))) { bs = v; best = { kind, room: r.id, rect: q, side, loose: false }; }
        if (hi - lo < 0.01) break;
      }
    }
    if (best) { taken.push(grow(best.rect, 0.04)); k.items.push(best); }
  };
  if (r.type === "bath") put("shower", 0.9, 0.9);
  if (r.name !== SHOWER) put("wc", 0.4, 0.66);
  put("basin", 0.45, 0.36);
}

function dressing(k: Space) {
  const { c } = k, wide = c.w >= c.h, a: Side[] = wide ? ["front", "back"] : ["left", "right"], b: Side[] = wide ? ["left", "right"] : ["front", "back"];
  for (const [sides, w] of [[a, Math.max(c.w, c.h) - 0.02], [b, Math.min(c.w, c.h) - 0.02]] as const) for (const side of sides) {
    const rect = along(c, side, w, 0.55, 0.05).find((q) => free(k, q));
    if (rect) { k.items.push({ kind: "rail", room: k.r.id, rect, side, loose: false }); return; }
  }
}

function furnishRoom(s: Storey, r: Room): Item[] {
  const k = open(s, r), long = Math.max(k.c.w, k.c.h);
  if (isBed(r.type)) bedroom(k);
  else if (r.type === "living" || r.type === "lounge") seating(k);
  else if (r.type === "dining") dining(k);
  else if (r.type === "kitchen") kitchen(k);
  else if (r.type === "bath" || r.type === "wc") wet(k);
  else if (r.type === "wardrobe") dressing(k);
  else if (r.type === "study") {
    add(k, { kind: "desk", w: 1.4, d: 0.65, front: 0.75, score: (q, side) => (blocks(k, q, side) ? 0.5 : 0) - fromCorner(k.c, q, side) * 0.2 - doorsOn(k, side) * 0.4 });
    add(k, { kind: "shelf", w: 1.2, d: 0.35, tall: true, front: 0.55 });
  } else if (r.type === "prayer") add(k, { kind: "shelf", w: 1, d: 0.35, tall: true, front: 0.6 });
  else if (r.type === "store") { for (const w of [long - 0.02, 1.4, 1, 0.7]) if (add(k, { kind: "shelf", w, d: 0.35, tall: true, front: 0.55 })) break; }
  else if (r.type === "shop") {
    add(k, { kind: "shelf", w: k.c.h - 0.9, d: 0.4, tall: true, front: 0.7, sides: ["left", "right"] });
    add(k, { kind: "shelf", w: k.c.h - 0.9, d: 0.4, tall: true, front: 0.7, sides: ["left", "right"] });
    add(k, { kind: "desk", w: 1.2, d: 0.55, front: 0.7, sides: ["back"] });
  }
  else if (r.type === "laundry") add(k, { kind: "washer", w: 0.6, d: 0.6, front: 0.55 });
  return k.items;
}

const cache = new WeakMap<Storey, Item[]>();
export function furnish(s: Storey): Item[] {
  let all = cache.get(s);
  if (!all) cache.set(s, (all = s.rooms.flatMap((r) => furnishRoom(s, r))));
  return all;
}

/** Floor in this room that items must keep clear, for the tests and the labels. */
export const roomFloor = (s: Storey, r: Room) => { const k = open(s, r); return { clear: k.c, busy: k.busy, doors: k.doors, windows: k.windows }; };

/** What the room was drawn with, in shop words: "6 x 6 ft bed, 1.8 m wardrobe". Null when nothing large was placed. */
export function fitsLine(s: Storey, r: Room): string | null {
  if (r.type === "shop") return "Counter and shelves";
  const mine = furnish(s).filter((i) => i.room === r.id && i.loose), out: string[] = [];
  const bed = mine.find((i) => i.kind === "bed"), robe = mine.find((i) => i.kind === "wardrobe"), eat = mine.find((i) => i.kind === "dining"), seats = mine.filter((i) => i.kind === "sofa").reduce((t, i) => t + i.seats!, 0);
  if (bed) out.push(`${bed.size} bed`);
  if (robe) out.push(`${extent(robe).w.toFixed(1)} m wardrobe`);
  if (seats) out.push(`sofas for ${seats}`);
  if (eat) out.push(`table for ${eat.seats}`);
  if (mine.some((i) => i.kind === "desk")) out.push("1.4 m desk");
  if (mine.some((i) => i.kind === "cooker")) out.push("cooker");
  if (mine.some((i) => i.kind === "fridge")) out.push("fridge");
  if (mine.some((i) => i.kind === "washer")) out.push("washing machine");
  return out.length ? out.join(", ") : null;
}
