import { EPS, EXT, OPEN_AIR, isBed, type Building, type Door, type Plan, type Room, type Storey } from "@/engine/model";
import { bbox, clearArea, clearRect, covered, grow, guards, overlaps, wallAxis, wallLength } from "@/engine/geometry";
import { furnish, roomFloor, type Item } from "@/engine/furniture";
import { drawItem } from "./furniture";
import { INK, Pen, dimChain, northMark, scaleBar, textWidth, type Drawing } from "./list";

const thin = { stroke: INK.line, width: 0.022 };
const hair = { stroke: INK.soft, width: 0.014 };

/** What is being changed: a room and the walls that will move, or a door. */
export interface Mark { room?: string; walls?: string[]; door?: string }

function fills(pen: Pen, s: Storey, picked?: string) {
  for (const r of s.rooms) {
    const q = r.shape;
    const wet = r.type === "bath" || r.type === "wc";
    const fill = r.id === picked ? INK.picked : r.type === "court" ? INK.court : OPEN_AIR.has(r.type) ? INK.porch : wet ? INK.wet : r.type === "hall" || r.type === "foyer" ? INK.hall : INK.paper;
    pen.rect(q.x, q.y, q.w, q.h, { fill });
    if (wet) for (let g = Math.ceil(q.x / 0.3) * 0.3; g < q.x + q.w; g += 0.3) pen.line(g, q.y, g, q.y + q.h, { stroke: INK.grid, width: 0.01 });
    if (wet) for (let g = Math.ceil(q.y / 0.3) * 0.3; g < q.y + q.h; g += 0.3) pen.line(q.x, g, q.x + q.w, g, { stroke: INK.grid, width: 0.01 });
    if (r.type === "porch" || r.type === "balcony") pen.rect(q.x, q.y, q.w, q.h, { ...hair, dash: [0.18, 0.12] });
    if (r.type === "court") pen.rect(q.x, q.y, q.w, q.h, { stroke: INK.green, width: 0.02, dash: [0.1, 0.12] });
  }
}

/** Low walls are drawn as two thin lines, so they do not read as full walls. */
const lowWalls = (pen: Pen, s: Storey) => { for (const q of guards(s)) pen.rect(q.x, q.y, q.w, q.h, { ...thin, fill: INK.paper }); };

function doorMark(pen: Pen, d: Door, t: number, hot = false) {
  const ink = hot ? INK.red : INK.line, bold = hot ? 1.7 : 1;
  const along = d.axis === "x", h = d.width / 2;
  const P = (q: number, off: number): [number, number] => (along ? [d.at.x + q, d.at.y + off] : [d.at.x + off, d.at.y + q]);
  const hole = (fill: string) => pen.poly([P(-h, -t / 2 - 0.005), P(h, -t / 2 - 0.005), P(h, t / 2 + 0.005), P(-h, t / 2 + 0.005)], { fill });
  hole(hot ? INK.picked : INK.paper);
  if (d.kind === "opening") {
    for (const o of [-t / 2, t / 2]) pen.poly([P(-h, o), P(h, o)], { stroke: hot ? INK.red : hair.stroke, width: hair.width * (hot ? 4 : 1), dash: [0.12, 0.1] }, false);
    return;
  }
  if (d.kind === "sliding") {
    pen.poly([P(-h, -0.03), P(0.06, -0.03)], { stroke: INK.line, width: 0.04 }, false);
    pen.poly([P(-0.06, 0.03), P(h, 0.03)], { stroke: INK.line, width: 0.04 }, false);
    return;
  }
  if (d.kind === "shutter") {
    // A roller shutter: a solid line on the road side, and the box it rolls into.
    pen.poly([P(-h, -t / 2 + 0.03), P(h, -t / 2 + 0.03)], { stroke: ink, width: 0.05 }, false);
    pen.poly([P(-h, t / 2), P(h, t / 2), P(h, t / 2 + 0.25), P(-h, t / 2 + 0.25)], { stroke: hair.stroke, width: hair.width, dash: [0.12, 0.1] });
    return;
  }
  if (!d.swing) return;
  const dir = d.swing.dir;
  const leaf = (hinge: number, len: number) => {
    // Hinge at `hinge`, closed leaf points towards the middle of the opening.
    const [x, y] = P(hinge, (dir * t) / 2), sign = hinge < 0 ? 1 : -1;
    const tip = P(hinge, (dir * t) / 2 + dir * len);
    pen.line(x, y, tip[0], tip[1], { stroke: ink, width: 0.045 * bold });
    const closed = along ? (sign > 0 ? 0 : 180) : sign > 0 ? 90 : 270;
    const open = along ? (dir > 0 ? 90 : 270) : dir > 0 ? 0 : 180;
    const a0 = closed;
    let a1 = open;
    if (a1 - a0 > 180) a1 -= 360;
    if (a0 - a1 > 180) a1 += 360;
    pen.arc(x, y, len, Math.min(a0, a1), Math.max(a0, a1), hot ? { stroke: ink, width: 0.03 } : hair);
  };
  // A pair of leaves needs a wide opening. A narrow one has a single leaf, and that is the space we keep free for it.
  if (d.kind === "entrance" && d.width > 1) { leaf(-h, h); leaf(h, h); }
  else leaf(d.swing.hinge === "start" ? -h : h, d.width);
}

function stairs(pen: Pen, b: Building, s: Storey) {
  const st = b.stairs[0];
  const room = s.rooms.find((r) => r.type === "stair");
  if (!st || !room) return;
  const c = clearRect(s, room), up = s.level === st.fromLevel;
  const fromLeft = st.entry === "left", n = st.risers / 2 - 1;
  const x0 = fromLeft ? c.x + c.w - st.landing : c.x + st.landing, dir = fromLeft ? -1 : 1;
  const mid = c.y + c.h / 2;
  for (let i = 0; i <= n; i++) pen.line(x0 + dir * i * st.going, c.y, x0 + dir * i * st.going, c.y + c.h, hair);
  pen.rect(Math.min(x0, x0 + dir * n * st.going), mid - 0.05, n * st.going, 0.1, { ...thin, fill: INK.paper });
  const start = x0 + dir * (n * st.going - 0.12), y = c.y + c.h * 0.25;
  const far = x0 - dir * st.landing * 0.5;
  pen.poly([[start, y], [far, y], [far, c.y + c.h * 0.75], [start, c.y + c.h * 0.75]], { stroke: INK.line, width: 0.03 }, false);
  const ey = c.y + c.h * 0.75;
  pen.poly([[start + dir * 0.16, ey], [start - dir * 0.08, ey + 0.1], [start - dir * 0.08, ey - 0.1]], { fill: INK.line });
  pen.circle(start, y, 0.06, { fill: INK.line });
  pen.rect(far - 0.32, mid - 0.17, 0.64, 0.34, { fill: INK.paper });
  pen.text(far, mid - 0.1, up ? "UP" : "DOWN", 0.24, { bold: true });
}

const SHORT: Record<string, string> = { "Master bedroom": "Master", "Visitors' WC": "WC", "Guest bedroom": "Guest", "Family lounge": "Lounge", "Upstairs lounge": "Lounge", "Living room": "Living" };

/** The emptiest place for a name near the middle of the room, so it does not sit on the furniture. */
function quiet(s: Storey, r: Room, items: Item[], w: number, h: number): { x: number; y: number; hit: number } {
  const { clear: c, busy } = roomFloor(s, r), sx = Math.max(0, (c.w - w) / 2 - 0.08), sy = Math.max(0, (c.h - h) / 2 - 0.08), mx = c.x + c.w / 2, my = c.y + c.h / 2;
  const on = (q: { x: number; y: number; w: number; h: number }, b: typeof q) => Math.max(0, Math.min(q.x + q.w, b.x + b.w) - Math.max(q.x, b.x)) * Math.max(0, Math.min(q.y + q.h, b.y + b.h) - Math.max(q.y, b.y));
  let best = { x: mx, y: my, hit: 0 }, low = Infinity;
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const x = mx + (sx * i) / 8, y = my + (sy * j) / 8, q = { x: x - w / 2, y: y - h / 2, w, h };
    const hit = items.reduce((t, k) => t + (k.kind === "rug" ? 0 : on(q, k.rect)), 0);
    const v = hit * 4 + items.reduce((t, k) => t + (k.kind === "rug" ? on(q, k.rect) * 0.3 : 0), 0) + busy.reduce((t, b) => t + on(q, b) * 0.6, 0) + Math.hypot(x - mx, y - my) * 0.12;
    if (v < low - 1e-9) { low = v; best = { x, y, hit }; }
  }
  return best;
}

function label(pen: Pen, s: Storey, r: Room, items: Item[]) {
  if (r.type === "stair") return;
  const c = OPEN_AIR.has(r.type) ? r.shape : clearRect(s, r);
  const tall = c.h > c.w * 1.9 && c.w < 1.9;
  const [W, H] = tall ? [c.h, c.w] : [c.w, c.h];
  const big = isBed(r.type) || ["living", "dining", "kitchen", "study", "lounge", "prayer", "court"].includes(r.type);
  const max = big ? 0.42 : 0.27;
  const room = (t: string, limit: number) => Math.min(limit, (W - 0.24) / textWidth(t, 1, true));
  let lines = [r.name];
  let size = room(r.name, max);
  if (size < max * 0.8) {
    const words = r.name.split(" ");
    if (words.length > 1 && H > 1.3) { const two = [words.slice(0, -1).join(" "), words[words.length - 1]!]; const z = Math.min(...two.map((t) => room(t, max))); if (z > size) { lines = two; size = z; } }
  }
  if (size < 0.2 && SHORT[r.name]) { lines = [SHORT[r.name]!]; size = room(lines[0]!, max); }
  const sub: string[] = [];
  if (big && r.type !== "court" && H > 1.9) sub.push(`${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`, `${clearArea(s, r).toFixed(1)} m²`);
  else if (!OPEN_AIR.has(r.type) && r.type !== "hall" && r.type !== "foyer" && H > 1.35 && W > 1.5) sub.push(`${c.w.toFixed(2)} x ${c.h.toFixed(2)}`);
  let subSize = Math.min(big ? 0.27 : 0.2, ...sub.map((t) => (W - 0.24) / textWidth(t, 1)));
  const lead = 1.22, tallness = () => lines.length * size * lead + sub.length * subSize * lead;
  let spot = { x: c.x + c.w / 2, y: c.y + c.h / 2, hit: 0 };
  if (big && items.length) {
    // Shrink the name a little when that lets it sit on empty floor.
    const [z, y] = [size, subSize];
    let least = Infinity, keep = 1;
    for (const k of [1, 0.88, 0.76, 0.66]) {
      size = z * k; subSize = y * k;
      const t = quiet(s, r, items, Math.max(...lines.map((l) => textWidth(l, size, true)), ...sub.map((l) => textWidth(l, subSize))), tallness());
      if (t.hit < least - 0.02) { least = t.hit; spot = t; keep = k; }
      if (least < 0.02) break;
    }
    size = z * keep; subSize = y * keep;
  }
  const { x: cx, y: cy } = spot, total = tallness();
  let off = total / 2;
  const put = (t: string, z: number, bold: boolean, fill: string) => {
    off -= z * lead;
    const base = off + z * 0.3;
    // A white halo keeps names readable over fixtures.
    const w = textWidth(t, z, bold);
    if (big && spot.hit > 0.02) pen.rect(cx - w / 2 - 0.04, cy + base - z * 0.22, w + 0.08, z * 1.02, { fill: INK.paper });
    if (!big) { if (tall) pen.rect(cx - base - z * 0.8, cy - w / 2 - 0.03, z, w + 0.06, { fill: INK.paper }); else pen.rect(cx - w / 2 - 0.03, cy + base - z * 0.2, w + 0.06, z, { fill: r.type === "hall" || r.type === "foyer" ? INK.hall : OPEN_AIR.has(r.type) ? INK.porch : INK.paper }); }
    if (tall) pen.text(cx - base, cy, t, z, { rot: 90, bold, fill }); else pen.text(cx, cy + base, t, z, { bold, fill });
  };
  for (const l of lines) put(l, size, true, r.type === "court" ? INK.green : INK.line);
  for (const l of sub) put(l, subSize, false, INK.soft);
}

/** Draw one floor's building without the sheet around it. `loose` adds furniture to the fittings. */
export function drawFloor(pen: Pen, b: Building, s: Storey, detail: boolean, loose = false, mark?: Mark) {
  fills(pen, s, mark?.room);
  lowWalls(pen, s);
  // Under the walls, so the drawing stays whole.
  const door = s.doors.find((d) => d.id === mark?.door);
  if (door) pen.circle(door.at.x, door.at.y, Math.max(1, door.width / 2 + 0.35), { fill: INK.picked });
  const hot = (w: Storey["walls"][number]) => !!mark?.walls?.includes(w.id);
  const items = detail ? furnish(s).filter((i) => loose || !i.loose) : [];
  for (const i of items) drawItem(pen, i);
  for (const w of mark ? [...s.walls].sort((a, b) => Number(hot(a)) - Number(hot(b))) : s.walls) {
    const t = w.thickness / 2, x = wallAxis(w) === "x", e = t - 0.001;
    // Run each wall past its ends by half its thickness so corners close.
    pen.rect(x ? w.a.x - e : w.a.x - t, x ? w.a.y - t : w.a.y - e, x ? wallLength(w) + 2 * e : 2 * t, x ? 2 * t : wallLength(w) + 2 * e, { fill: hot(w) ? INK.red : INK.wall });
  }
  for (const w of s.windows) {
    const t = EXT / 2 + 0.005, h = w.width / 2, x = w.axis === "x";
    pen.rect(x ? w.at.x - h : w.at.x - t, x ? w.at.y - t : w.at.y - h, x ? w.width : 2 * t, x ? 2 * t : w.width, { fill: INK.paper, ...thin });
    if (x) pen.line(w.at.x - h, w.at.y, w.at.x + h, w.at.y, thin); else pen.line(w.at.x, w.at.y - h, w.at.x, w.at.y + h, thin);
  }
  for (const d of mark?.door ? [...s.doors].sort((a, b) => Number(a.id === mark.door) - Number(b.id === mark.door)) : s.doors) doorMark(pen, d, s.walls.find((w) => w.id === d.wallId)!.thickness, d.id === mark?.door);
  if (detail) { stairs(pen, b, s); for (const r of s.rooms) label(pen, s, r, loose ? items.filter((i) => i.room === r.id) : []); }
}

const stopsOn = (rooms: Room[], axis: "x" | "y", edge: number, lo: number, hi: number) => {
  const out = [lo, hi];
  for (const r of rooms) {
    const q = r.shape, [p0, p1, a, b] = axis === "x" ? [q.y, q.y + q.h, q.x, q.x + q.w] : [q.x, q.x + q.w, q.y, q.y + q.h];
    if (Math.abs(p0 - edge) < EPS || Math.abs(p1 - edge) < EPS) out.push(a, b);
  }
  const sorted = [...new Set(out.map((n) => Math.round(n * 100) / 100))].sort((x, y) => x - y);
  return sorted.filter((v, i) => i === 0 || v - sorted[i - 1]! > 0.2);
};

/** `thumb` leaves out dimensions, scale and north, so the rooms fill a small picture. `loose` draws the furniture. */
export function storeySheet(p: Plan, building: Building, s: Storey, thumb = false, loose = false, mark?: Mark): Drawing {
  const pen = new Pen();
  const rooms = covered(s);
  const all = bbox(building.storeys.flatMap((x) => covered(x).map((r) => r.shape)));
  const box = grow(all, EXT / 2);
  // Lower roof seen from the floor above.
  if (s.level > 0) for (const r of covered(building.storeys[s.level - 1]!)) {
    if (!rooms.some((q) => overlaps(q.shape, r.shape, 0.05))) { pen.rect(r.shape.x, r.shape.y, r.shape.w, r.shape.h, { ...hair, fill: INK.site, dash: [0.2, 0.12] }); pen.text(r.shape.x + r.shape.w / 2, r.shape.y + r.shape.h / 2 - 0.07, "Roof", 0.22, { fill: INK.soft }); }
  }
  drawFloor(pen, building, s, true, loose, mark);
  const label = `${building.kind === "main" ? s.name : building.name}: ${p.concept.name}`;
  if (thumb) return { x0: box.x - 0.15, y0: box.y - 0.15, x1: box.x + box.w + 0.15, y1: box.y + box.h + 0.15, prims: pen.prims, label };
  const x0 = all.x, x1 = all.x + all.w, y0 = all.y, y1 = all.y + all.h, dz = 0.27;
  dimChain(pen, "x", box.y - 0.75, stopsOn(rooms, "x", y0, x0, x1), dz);
  dimChain(pen, "x", box.y - 1.4, [box.x, box.x + box.w], dz * 1.1);
  dimChain(pen, "x", box.y + box.h + 0.55, stopsOn(rooms, "x", y1, x0, x1), dz);
  dimChain(pen, "y", box.x - 0.55, stopsOn(rooms, "y", x0, y0, y1), dz);
  dimChain(pen, "y", box.x - 1.2, [box.y, box.y + box.h], dz * 1.1);
  dimChain(pen, "y", box.x + box.w + 0.8, stopsOn(rooms, "y", x1, y0, y1), dz);
  const foot = box.y - 2.95;
  scaleBar(pen, box.x, foot, box.w > 7 ? 5 : 3, 0.27);
  northMark(pen, p, box.x + box.w - 0.55, foot + 0.2, 0.5);
  pen.text(box.x + box.w / 2, box.y - 1.95, "ROAD SIDE", 0.25, { fill: INK.red, bold: true });
  return { x0: box.x - 1.75, y0: foot - 0.85, x1: box.x + box.w + 1.15, y1: box.y + box.h + 1.15, prims: pen.prims, label };
}
