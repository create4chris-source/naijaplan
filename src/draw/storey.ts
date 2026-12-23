import { EPS, EXT, OPEN_AIR, isBed, type Building, type Door, type Plan, type Rect, type Room, type Storey } from "@/engine/model";
import { bbox, clearArea, clearRect, covered, grow, overlaps, sideOf, wallAxis, wallLength } from "@/engine/geometry";
import { swingRect } from "@/engine/realise";
import { INK, Pen, dimChain, northMark, scaleBar, textWidth, type Drawing } from "./list";

const thin = { stroke: INK.line, width: 0.022 };
const hair = { stroke: INK.soft, width: 0.014 };

function fills(pen: Pen, s: Storey) {
  for (const r of s.rooms) {
    const q = r.shape;
    const wet = r.type === "bath" || r.type === "wc";
    const fill = r.type === "court" ? INK.court : OPEN_AIR.has(r.type) ? INK.porch : wet ? INK.wet : r.type === "hall" || r.type === "foyer" ? INK.hall : INK.paper;
    pen.rect(q.x, q.y, q.w, q.h, { fill });
    if (wet) for (let g = Math.ceil(q.x / 0.3) * 0.3; g < q.x + q.w; g += 0.3) pen.line(g, q.y, g, q.y + q.h, { stroke: INK.grid, width: 0.01 });
    if (wet) for (let g = Math.ceil(q.y / 0.3) * 0.3; g < q.y + q.h; g += 0.3) pen.line(q.x, g, q.x + q.w, g, { stroke: INK.grid, width: 0.01 });
    if (r.type === "porch" || r.type === "balcony") pen.rect(q.x, q.y, q.w, q.h, { ...hair, dash: [0.18, 0.12] });
    if (r.type === "court") pen.rect(q.x, q.y, q.w, q.h, { stroke: INK.green, width: 0.02, dash: [0.1, 0.12] });
  }
}

function doorMark(pen: Pen, d: Door, t: number) {
  const along = d.axis === "x", h = d.width / 2;
  const P = (q: number, off: number): [number, number] => (along ? [d.at.x + q, d.at.y + off] : [d.at.x + off, d.at.y + q]);
  const hole = (fill: string) => pen.poly([P(-h, -t / 2 - 0.005), P(h, -t / 2 - 0.005), P(h, t / 2 + 0.005), P(-h, t / 2 + 0.005)], { fill });
  hole(INK.paper);
  if (d.kind === "opening") {
    for (const o of [-t / 2, t / 2]) pen.poly([P(-h, o), P(h, o)], { ...hair, dash: [0.12, 0.1] }, false);
    return;
  }
  if (d.kind === "sliding") {
    pen.poly([P(-h, -0.03), P(0.06, -0.03)], { stroke: INK.line, width: 0.04 }, false);
    pen.poly([P(-0.06, 0.03), P(h, 0.03)], { stroke: INK.line, width: 0.04 }, false);
    return;
  }
  if (!d.swing) return;
  const dir = d.swing.dir;
  const leaf = (hinge: number, len: number) => {
    // Hinge at `hinge`, closed leaf points towards the middle of the opening.
    const [x, y] = P(hinge, (dir * t) / 2), sign = hinge < 0 ? 1 : -1;
    const tip = P(hinge, (dir * t) / 2 + dir * len);
    pen.line(x, y, tip[0], tip[1], { stroke: INK.line, width: 0.045 });
    const closed = along ? (sign > 0 ? 0 : 180) : sign > 0 ? 90 : 270;
    const open = along ? (dir > 0 ? 90 : 270) : dir > 0 ? 0 : 180;
    const a0 = closed;
    let a1 = open;
    if (a1 - a0 > 180) a1 -= 360;
    if (a0 - a1 > 180) a1 += 360;
    pen.arc(x, y, len, Math.min(a0, a1), Math.max(a0, a1), hair);
  };
  if (d.kind === "entrance") { leaf(-h, h); leaf(h, h); }
  else leaf(d.swing.hinge === "start" ? -h : h, d.width);
}

/** Simple sanitary and kitchen outlines, so people can see that the room works. */
function fixtures(pen: Pen, s: Storey, r: Room) {
  const c = clearRect(s, r);
  const busy: Rect[] = [];
  for (const d of s.doors) {
    if (!d.between.includes(r.id)) continue;
    const w = s.walls.find((x) => x.id === d.wallId)!;
    const q = swingRect(d, w.thickness);
    if (q && d.swing?.into === r.id) busy.push(q);
    busy.push(d.axis === "x" ? { x: d.at.x - d.width / 2 - 0.05, y: d.at.y - 0.75, w: d.width + 0.1, h: 1.5 } : { x: d.at.x - 0.75, y: d.at.y - d.width / 2 - 0.05, w: 1.5, h: d.width + 0.1 });
  }
  const put = (w: number, d: number, sides: string[], score?: (q: Rect) => number): { q: Rect; side: string } | null => {
    let best: { q: Rect; side: string } | null = null, bs = -Infinity;
    for (const side of sides) {
      const horiz = side === "front" || side === "back";
      const [rw, rh] = horiz ? [w, d] : [d, w];
      const lo = horiz ? c.x : c.y, hi = (horiz ? c.x + c.w : c.y + c.h) - w;
      for (let p = lo; p <= hi + 1e-6; p += Math.max(0.05, (hi - lo) / 12)) {
        const q = horiz ? { x: p, y: side === "front" ? c.y : c.y + c.h - rh, w: rw, h: rh } : { x: side === "left" ? c.x : c.x + c.w - rw, y: p, w: rw, h: rh };
        if (busy.some((b) => overlaps(b, q, 0.01))) continue;
        const v = score ? score(q) : 0;
        if (v > bs) { bs = v; best = { q, side }; }
        if (hi - lo < 0.01) break;
      }
    }
    if (best) busy.push(grow(best.q, 0.04));
    return best;
  };
  const all = ["back", "front", "left", "right"];
  const corner = (q: Rect) => -Math.min(q.x - c.x, c.x + c.w - q.x - q.w) - Math.min(q.y - c.y, c.y + c.h - q.y - q.h);
  if (r.type === "bath" || r.type === "wc") {
    if (r.type === "bath") {
      const sh = put(0.9, 0.9, all, corner);
      if (sh) { pen.rect(sh.q.x, sh.q.y, sh.q.w, sh.q.h, { ...hair, fill: INK.paper }); pen.line(sh.q.x, sh.q.y, sh.q.x + sh.q.w, sh.q.y + sh.q.h, hair); pen.line(sh.q.x + sh.q.w, sh.q.y, sh.q.x, sh.q.y + sh.q.h, hair); }
    }
    const wc = put(0.4, 0.66, all, corner);
    if (wc) {
      const { q, side } = wc, horiz = side === "front" || side === "back";
      const cis = horiz ? { x: q.x, y: side === "front" ? q.y : q.y + q.h - 0.18, w: q.w, h: 0.18 } : { x: side === "left" ? q.x : q.x + q.w - 0.18, y: q.y, w: 0.18, h: q.h };
      pen.rect(cis.x, cis.y, cis.w, cis.h, { ...thin, fill: INK.paper });
      const bx = horiz ? q.x + q.w / 2 : side === "left" ? q.x + 0.42 : q.x + q.w - 0.42, by = horiz ? (side === "front" ? q.y + 0.42 : q.y + q.h - 0.42) : q.y + q.h / 2;
      pen.circle(bx, by, 0.2, { ...thin, fill: INK.paper });
    }
    const b = put(0.45, 0.36, all, corner);
    if (b) { pen.rect(b.q.x, b.q.y, b.q.w, b.q.h, { ...thin, fill: INK.paper }); pen.circle(b.q.x + b.q.w / 2, b.q.y + b.q.h / 2, 0.1, hair); }
  }
  if (r.type === "kitchen") {
    const mouths = s.doors.filter((d) => d.between.includes(r.id));
    const window = s.windows.find((w) => w.roomId === r.id);
    const winSide = window ? sideOf(r, s.walls.find((w) => w.id === window.wallId)!) : "back";
    const horiz = winSide === "front" || winSide === "back";
    const others = (horiz ? ["left", "right"] : ["back", "front"]).sort((a, b) => count(a) - count(b));
    function count(side: string) { return mouths.filter((d) => sideOf(r, s.walls.find((w) => w.id === d.wallId)!) === side).length; }
    for (const side of [winSide, others[0]!]) {
      const h = side === "front" || side === "back";
      const strip = h ? { x: c.x, y: side === "front" ? c.y : c.y + c.h - 0.6, w: c.w, h: 0.6 } : { x: side === "left" ? c.x : c.x + c.w - 0.6, y: c.y, w: 0.6, h: c.h };
      let parts = [h ? [strip.x, strip.x + strip.w] : [strip.y, strip.y + strip.h]];
      for (const b of busy) if (overlaps(b, strip, 0.02)) {
        const [a0, a1] = h ? [b.x, b.x + b.w] : [b.y, b.y + b.h];
        parts = parts.flatMap(([p, q]) => (a1! <= p! || a0! >= q! ? [[p!, q!]] : [[p!, a0!], [a1!, q!]]));
      }
      for (const [p, q] of parts) if (q! - p! > 0.55) {
        const u = h ? { x: p!, y: strip.y, w: q! - p!, h: 0.6 } : { x: strip.x, y: p!, w: 0.6, h: q! - p! };
        pen.rect(u.x, u.y, u.w, u.h, { ...hair, fill: INK.hall });
        if (side === winSide && q! - p! > 1) { const m = (p! + q!) / 2; if (h) pen.rect(m - 0.3, u.y + 0.12, 0.6, 0.36, hair); else pen.rect(u.x + 0.12, m - 0.3, 0.36, 0.6, hair); }
      }
    }
  }
  if (r.type === "wardrobe") {
    const w = put(Math.max(c.w, c.h) - 0.02, 0.55, c.w >= c.h ? ["front", "back"] : ["left", "right"]) ?? put(Math.min(c.w, c.h) - 0.02, 0.55, c.w >= c.h ? ["left", "right"] : ["front", "back"]);
    if (w) { pen.rect(w.q.x, w.q.y, w.q.w, w.q.h, { ...hair, fill: INK.hall }); if (w.q.w > w.q.h) pen.line(w.q.x, w.q.y + 0.27, w.q.x + w.q.w, w.q.y + 0.27, hair); else pen.line(w.q.x + 0.27, w.q.y, w.q.x + 0.27, w.q.y + w.q.h, hair); }
  }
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

function label(pen: Pen, s: Storey, r: Room) {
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
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  const sub: string[] = [];
  if (big && r.type !== "court" && H > 1.9) sub.push(`${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`, `${clearArea(s, r).toFixed(1)} m²`);
  else if (!OPEN_AIR.has(r.type) && r.type !== "hall" && r.type !== "foyer" && H > 1.35 && W > 1.5) sub.push(`${c.w.toFixed(2)} x ${c.h.toFixed(2)}`);
  const subSize = Math.min(big ? 0.27 : 0.2, ...sub.map((t) => (W - 0.24) / textWidth(t, 1)));
  const lead = 1.22, total = lines.length * size * lead + sub.length * subSize * lead;
  let off = total / 2;
  const put = (t: string, z: number, bold: boolean, fill: string) => {
    off -= z * lead;
    const base = off + z * 0.3;
    // A white halo keeps names readable over fixtures.
    const w = textWidth(t, z, bold);
    if (!big) { if (tall) pen.rect(cx - base - z * 0.8, cy - w / 2 - 0.03, z, w + 0.06, { fill: INK.paper }); else pen.rect(cx - w / 2 - 0.03, cy + base - z * 0.2, w + 0.06, z, { fill: r.type === "hall" || r.type === "foyer" ? INK.hall : OPEN_AIR.has(r.type) ? INK.porch : INK.paper }); }
    if (tall) pen.text(cx - base, cy, t, z, { rot: 90, bold, fill }); else pen.text(cx, cy + base, t, z, { bold, fill });
  };
  for (const l of lines) put(l, size, true, r.type === "court" ? INK.green : INK.line);
  for (const l of sub) put(l, subSize, false, INK.soft);
}

/** Draw one floor's building without sheet furniture. */
export function drawFloor(pen: Pen, b: Building, s: Storey, detail: boolean) {
  fills(pen, s);
  if (detail) for (const r of s.rooms) fixtures(pen, s, r);
  for (const w of s.walls) {
    const t = w.thickness / 2, x = wallAxis(w) === "x", e = t - 0.001;
    // Run each wall past its ends by half its thickness so corners close.
    pen.rect(x ? w.a.x - e : w.a.x - t, x ? w.a.y - t : w.a.y - e, x ? wallLength(w) + 2 * e : 2 * t, x ? 2 * t : wallLength(w) + 2 * e, { fill: INK.wall });
  }
  for (const w of s.windows) {
    const t = EXT / 2 + 0.005, h = w.width / 2, x = w.axis === "x";
    pen.rect(x ? w.at.x - h : w.at.x - t, x ? w.at.y - t : w.at.y - h, x ? w.width : 2 * t, x ? 2 * t : w.width, { fill: INK.paper, ...thin });
    if (x) pen.line(w.at.x - h, w.at.y, w.at.x + h, w.at.y, thin); else pen.line(w.at.x, w.at.y - h, w.at.x, w.at.y + h, thin);
  }
  for (const d of s.doors) doorMark(pen, d, s.walls.find((w) => w.id === d.wallId)!.thickness);
  if (detail) { stairs(pen, b, s); for (const r of s.rooms) label(pen, s, r); }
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

/** `thumb` leaves out dimensions, scale and north, so the rooms fill a small picture. */
export function storeySheet(p: Plan, building: Building, s: Storey, thumb = false): Drawing {
  const pen = new Pen();
  const rooms = covered(s);
  const all = bbox(building.storeys.flatMap((x) => covered(x).map((r) => r.shape)));
  const box = grow(all, EXT / 2);
  // Lower roof seen from the floor above.
  if (s.level > 0) for (const r of covered(building.storeys[s.level - 1]!)) {
    if (!rooms.some((q) => overlaps(q.shape, r.shape, 0.05))) { pen.rect(r.shape.x, r.shape.y, r.shape.w, r.shape.h, { ...hair, fill: INK.site, dash: [0.2, 0.12] }); pen.text(r.shape.x + r.shape.w / 2, r.shape.y + r.shape.h / 2 - 0.07, "Roof", 0.22, { fill: INK.soft }); }
  }
  drawFloor(pen, building, s, true);
  const label = `${building.kind === "bq" ? building.name : s.name}: ${p.concept.name}`;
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
