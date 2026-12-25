import type { Plan } from "@/engine/model";
import { drawing, light, status } from "@/theme/colours";
/** A small display list. Every drawing is built once as shapes in metres, then sent to SVG, PNG or PDF. */
export interface Style { fill?: string; stroke?: string; width?: number; dash?: number[] }
export type Prim =
  | { t: "poly"; pts: [number, number][]; close: boolean; s: Style }
  | { t: "circle"; x: number; y: number; r: number; s: Style }
  | { t: "arc"; x: number; y: number; r: number; a0: number; a1: number; s: Style }
  | { t: "text"; x: number; y: number; text: string; size: number; fill: string; anchor: "start" | "middle" | "end"; /** Degrees, anticlockwise. */ rot: number; bold: boolean };

/** World view: x to the right, y up the page, in metres. */
export interface Drawing { x0: number; y0: number; x1: number; y1: number; prims: Prim[]; label: string }

export const INK = {
  wall: light.ink, line: light.ink, soft: light.slate, faint: light.line, paper: light.white, hall: drawing.hall, wet: drawing.wet, porch: drawing.porch,
  court: drawing.court, grid: drawing.grid, red: light.copperDeep, green: status.pass, greenSoft: drawing.plot, site: drawing.zone, bay: drawing.bay, picked: drawing.picked,
};

export class Pen {
  prims: Prim[] = [];
  poly(pts: [number, number][], s: Style, close = true) { this.prims.push({ t: "poly", pts, close, s }); }
  rect(x: number, y: number, w: number, h: number, s: Style) { this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], s); }
  line(x0: number, y0: number, x1: number, y1: number, s: Style) { this.poly([[x0, y0], [x1, y1]], s, false); }
  circle(x: number, y: number, r: number, s: Style) { this.prims.push({ t: "circle", x, y, r, s }); }
  arc(x: number, y: number, r: number, a0: number, a1: number, s: Style) { this.prims.push({ t: "arc", x, y, r, a0, a1, s }); }
  text(x: number, y: number, text: string, size: number, o: { fill?: string; anchor?: "start" | "middle" | "end"; rot?: number; bold?: boolean } = {}) {
    this.prims.push({ t: "text", x, y, text, size, fill: o.fill ?? INK.line, anchor: o.anchor ?? "middle", rot: o.rot ?? 0, bold: o.bold ?? false });
  }
}

/** Rough text width in ems, good enough to fit labels into rooms. */
export const textWidth = (s: string, size: number, bold = false) => {
  let w = 0;
  for (const c of s) w += "iljt.,'|I :".includes(c) ? 0.3 : "mwMW".includes(c) ? 0.86 : c >= "A" && c <= "Z" ? 0.67 : 0.54;
  return w * size * (bold ? 1.06 : 1);
};

export function northArrow(pen: Pen, x: number, y: number, r: number, bearingUp: number) {
  // Angle of north, clockwise from the top of the page.
  const a = ((360 - bearingUp) * Math.PI) / 180;
  const p = (d: number, off: number): [number, number] => [x + Math.sin(a + off) * d, y + Math.cos(a + off) * d];
  pen.circle(x, y, r, { stroke: INK.line, width: 0.02, fill: INK.paper });
  pen.poly([p(r, 0), p(r * 0.62, 2.55), p(r * 0.28, Math.PI)], { fill: INK.wall });
  pen.poly([p(r, 0), p(r * 0.62, -2.55), p(r * 0.28, Math.PI)], { fill: INK.paper, stroke: INK.wall, width: 0.02 });
  const t = p(r * 1.42, 0);
  pen.text(t[0], t[1] - r * 0.24, "N", r * 0.68, { bold: true });
}

/** A north arrow, or an honest note when nobody has told us where north is. */
export function northMark(pen: Pen, p: Plan, x: number, y: number, r: number) {
  if (p.brief.northKnown) northArrow(pen, x, y, r, (p.frontBearing + 180) % 360);
  else pen.text(x + r, y, "North not set", r * 0.52, { fill: INK.soft, anchor: "end" });
}

export function scaleBar(pen: Pen, x: number, y: number, metres: number, size: number) {
  const n = 5, seg = metres / n;
  for (let i = 0; i < n; i++) pen.rect(x + i * seg, y, seg, size * 0.35, { fill: i % 2 ? INK.paper : INK.wall, stroke: INK.wall, width: 0.02 });
  pen.text(x, y + size * 0.6, "0", size, { fill: INK.soft });
  pen.text(x + metres, y + size * 0.6, `${metres} m`, size, { fill: INK.soft });
}

/** Dimension line with 45 degree ticks. `at` is the fixed coordinate. */
export function dimChain(pen: Pen, axis: "x" | "y", at: number, stops: number[], size: number) {
  const s = { stroke: INK.soft, width: 0.018 };
  const pt = (q: number, p: number): [number, number] => (axis === "x" ? [q, p] : [p, q]);
  pen.poly([pt(stops[0]!, at), pt(stops[stops.length - 1]!, at)], s, false);
  for (const q of stops) {
    const [x, y] = pt(q, at);
    pen.line(x - 0.09, y - 0.09, x + 0.09, y + 0.09, { stroke: INK.line, width: 0.035 });
  }
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i]!, b = stops[i + 1]!, label = (b - a).toFixed(2);
    const fit = Math.min(size, ((b - a) * 0.86) / textWidth(label, 1));
    if (fit < size * 0.55) continue;
    const [x, y] = pt((a + b) / 2, at);
    if (axis === "x") pen.text(x, y + 0.1, label, fit, { fill: INK.soft });
    else pen.text(x - 0.1, y, label, fit, { fill: INK.soft, rot: 90 });
  }
}

/** The same, along any line, on its right as you go from `a` to `b`, `gap` away. */
export function dimAlong(pen: Pen, a: { x: number; y: number }, b: { x: number; y: number }, gap: number, size: number) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, ox = uy * gap, oy = -ux * gap;
  const p: [number, number][] = [[a.x + ox, a.y + oy], [b.x + ox, b.y + oy]];
  pen.poly(p, { stroke: INK.soft, width: 0.018 }, false);
  for (const [x, y] of p) pen.line(x - (ux - uy) * 0.09, y - (uy + ux) * 0.09, x + (ux - uy) * 0.09, y + (uy + ux) * 0.09, { stroke: INK.line, width: 0.035 });
  // Never upside down.
  let rot = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (rot > 90.01) rot -= 180; else if (rot <= -89.99) rot += 180;
  const r = (rot * Math.PI) / 180;
  pen.text((p[0]![0] + p[1]![0]) / 2 - Math.sin(r) * 0.1, (p[0]![1] + p[1]![1]) / 2 + Math.cos(r) * 0.1, d.toFixed(2), size, { fill: INK.soft, rot });
}
