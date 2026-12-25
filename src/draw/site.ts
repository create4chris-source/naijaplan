import type { Plan, SiteItem } from "@/engine/model";
import { buildable, clearRect, covered, bbox, grow } from "@/engine/geometry";
import { insideLine, landCorners, type Pt } from "@/engine/plot";
import { drawFloor } from "./storey";
import { isRooms, EXT, OPEN_AIR } from "@/engine/model";
import { drawing } from "@/theme/colours";
import { sharedOn } from "@/rules";
import { INK, Pen, dimAlong, dimChain, northMark, scaleBar, textWidth, type Drawing } from "./list";

const FILL: Partial<Record<SiteItem["kind"], string>> = { parking: INK.bay, path: drawing.path, drive: drawing.path, gatehouse: drawing.gatehouse, generator: drawing.generator, borehole: drawing.water, tank: drawing.water, septic: drawing.septic, soakaway: drawing.septic, outdoorKitchen: drawing.outdoorKitchen };

export function siteSheet(p: Plan): Drawing {
  const pen = new Pen(), { width: W, depth: D } = p.plot;
  const ts = Math.max(0.42, Math.min(0.62, D / 58));
  pen.rect(-0.6, -2.2, W + 1.2, 1.9, { fill: drawing.road });
  pen.text(W / 2, -1.45, "ROAD", ts * 1.05, { bold: true, fill: INK.soft });
  const land = p.plot.kind === "quad" ? p.plot : null, xy = (pts: Pt[]) => pts.map((q): [number, number] => [q.x, q.y]);
  const limit = { fill: INK.site, stroke: INK.red, width: 0.05, dash: [0.4, 0.22] };
  if (land) { pen.poly(xy(land.corners), { fill: INK.greenSoft }); pen.poly(xy(insideLine(land)), limit); }
  else { pen.rect(0, 0, W, D, { fill: INK.greenSoft }); const z = buildable(p); pen.rect(z.x, z.y, z.w, z.h, limit); }
  const drawItems = (ground: boolean) => p.site.forEach((i) => {
    if ((i.kind === "path" || i.kind === "drive" || i.kind === "parking") !== ground) return;
    const q = i.shape;
    if (i.kind === "gate" || i.kind === "pedestrianGate" || i.kind === "sideFence") return;
    if (i.kind === "soakaway") pen.circle(q.x + q.w / 2, q.y + q.h / 2, q.w / 2, { fill: FILL.soakaway!, stroke: INK.line, width: 0.03 });
    else pen.rect(q.x, q.y, q.w, q.h, { fill: FILL[i.kind], ...(i.kind === "path" || i.kind === "drive" ? {} : { stroke: INK.line, width: 0.03, ...(i.kind === "parking" ? { dash: [0.25, 0.15] } : {}) }) });
  });
  drawItems(true);
  for (const i of p.site) if (i.kind === "sideFence") pen.rect(i.shape.x, i.shape.y, i.shape.w, i.shape.h, { fill: INK.wall });
  // Fence, with gaps at the gates.
  const f = { stroke: INK.wall, width: 0.16 };
  const [fl, fr, br, bl] = landCorners(p.plot) as [Pt, Pt, Pt, Pt];
  pen.poly(xy([fl, bl, br, fr]), f, false);
  const gates = p.site.filter((i) => i.kind === "gate" || i.kind === "pedestrianGate").map((i) => i.shape).sort((a, b) => a.x - b.x);
  let at = fl.x;
  for (const g of gates) { if (g.x > at) pen.line(at, 0, g.x, 0, f); pen.line(g.x, 0, g.x + g.w, 0, { stroke: INK.red, width: 0.07 }); at = Math.max(at, g.x + g.w); }
  if (at < fr.x) pen.line(at, 0, fr.x, 0, f);

  for (const b of p.buildings) drawFloor(pen, b, b.storeys[0]!, false);
  drawItems(false);
  for (const b of p.buildings) {
    const s = b.storeys[0]!;
    const t = { main: isRooms(p.brief) ? "ROOMS" : "HOUSE", bq: "BQ", shop: "SHOP" }[b.kind];
    // Sit the label inside the largest room, so it never hides a wall.
    const big = s.rooms.filter((r) => !OPEN_AIR.has(r.type)).map((r) => clearRect(s, r)).sort((a, c) => Math.min(c.w, c.h) - Math.min(a.w, a.h))[0]!;
    const w = textWidth(t, 1, true), size = Math.min(ts * (b.kind === "main" ? 1.5 : 1), (big.w * 0.86) / w), cx = big.x + big.w / 2, cy = big.y + big.h / 2;
    pen.text(cx, cy - size * 0.3, t, size, { bold: true });
  }
  for (const i of p.site) {
    const q = i.shape;
    if (i.kind === "path" || i.kind === "drive" || i.kind === "gate" || i.kind === "pedestrianGate" || i.kind === "sideFence") continue;
    const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
    const tall = q.h > q.w * 1.4, room = Math.max(q.w, q.h) - 0.15;
    let words = [i.name];
    if (textWidth(i.name, ts * 0.8) > room && i.name.includes(" ")) words = i.name.split(" ");
    const size = Math.min(ts * 0.8, ...words.map((w) => room / textWidth(w, 1)));
    if (size < ts * 0.55) {
      // Too small to hold its name: put it beside the item, on the side with more space.
      const right = cx < W / 2;
      pen.text(right ? q.x + q.w + 0.15 : q.x - 0.15, cy - ts * 0.25, i.name, ts * 0.72, { anchor: right ? "start" : "end" });
      continue;
    }
    words.forEach((w, k) => { const o = ((words.length - 1) / 2 - k) * size * 1.15 - size * 0.32; if (tall) pen.text(cx - o, cy, w, size, { rot: 90 }); else pen.text(cx, cy + o, w, size); });
  }
  const house = grow(bbox(covered(p.buildings[0]!.storeys[0]!).map((r) => r.shape)), EXT / 2);
  const front = p.buildings.find((b) => b.kind === "shop"), shop = front && grow(front.storeys[0]!.rooms[0]!.shape, EXT / 2);
  if (land) {
    // Each side has its own length. Then the shortest way from the house to each boundary, square to it.
    [[fl, fr, 3], [fr, br, 0.7], [br, bl, 0.7], [bl, fl, 0.7]].forEach(([a, b, gap]) => dimAlong(pen, a as Pt, b as Pt, gap as number, ts * 0.9));
    const outer = covered(p.buildings[0]!.storeys[0]!).map((r) => (r.type === "porch" ? r.shape : grow(r.shape, EXT / 2)));
    const spots = outer.flatMap((r) => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }]);
    for (const [a, b] of [[fr, br], [br, bl], [bl, fl]] as [Pt, Pt][]) {
      const d = Math.hypot(b.x - a.x, b.y - a.y), nx = (a.y - b.y) / d, ny = (b.x - a.x) / d, far = (q: Pt) => (q.x - a.x) * nx + (q.y - a.y) * ny;
      const q = spots.reduce((s, t) => (far(t) < far(s) - 1e-6 ? t : s)), foot = { x: q.x - nx * far(q), y: q.y - ny * far(q) };
      dimAlong(pen, q, foot, 0, ts * 0.8);
    }
    // The front, where no car or path is in the way of the figure.
    const y = Math.min(...outer.map((r) => r.y)), taken = p.site.filter((i) => i.shape.y < y && i.kind !== "gate" && i.kind !== "pedestrianGate").map((i) => i.shape);
    const free = outer.filter((r) => r.y < y + 1e-6).flatMap((r) => Array.from({ length: Math.floor(r.w / 0.5) + 1 }, (_, i) => r.x + i * 0.5)).filter((x) => x > fl.x && x < fr.x);
    const x = free.find((v) => !taken.some((t) => v > t.x - 0.2 && v < t.x + t.w + 0.8)) ?? free[0] ?? outer[0]!.x;
    dimAlong(pen, { x, y }, { x, y: 0 }, 0, ts * 0.8);
    scaleBar(pen, fl.x, -4.6, W < 14 ? 5 : 10, ts * 0.85);
    northMark(pen, p, W - 0.9, -4.7, 0.8);
    return { x0: -1.6, y0: -6.55, x1: W + 1.6, y1: D + 1.7, prims: pen.prims, label: `Site plan: ${p.concept.name}` };
  }
  dimChain(pen, "x", D + 0.7, [0, house.x, house.x + house.w, W], ts * 0.85);
  dimChain(pen, "x", D + 1.6, [0, W], ts * 0.9);
  dimChain(pen, "y", -0.7, [0, ...(shop ? [shop.y, shop.y + shop.h] : []), house.y, house.y + house.h, D], ts * 0.85);
  dimChain(pen, "y", -1.6, [0, D], ts * 0.9);
  const [nl, nr] = [sharedOn(p.brief, "left"), sharedOn(p.brief, "right")];
  for (const x of [...(nl ? [-2.35] : []), ...(nr ? [W + 0.65] : [])]) pen.text(x, house.y + house.h / 2, "Neighbour's house", ts * 0.85, { rot: 90, fill: INK.soft });
  scaleBar(pen, 0, -3.4, W < 14 ? 5 : 10, ts * 0.85);
  northMark(pen, p, W - 0.9, -3.3, 0.8);
  return { x0: nl ? -3 : -2.5, y0: -5.15, x1: W + (nr ? 1.3 : 0.9), y1: D + 2.5, prims: pen.prims, label: `Site plan: ${p.concept.name}` };
}
