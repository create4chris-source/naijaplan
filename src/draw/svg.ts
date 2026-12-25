import type { Drawing, Style } from "./list";

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** The drawing typeface on screen. Room labels are measured for Barlow. */
export const DRAW_FONT = "var(--font-barlow), Arial, sans-serif";

/** SVG markup for a drawing. Text comes only from our own room names, and is escaped anyway. */
export function toSvg(d: Drawing, o: { font?: string; title?: string; attrs?: string; recolour?: Record<string, string> } = {}): string {
  const W = d.x1 - d.x0, H = d.y1 - d.y0;
  const X = (x: number) => n(x - d.x0), Y = (y: number) => n(d.y1 - y);
  const out: string[] = [], paint = (c: string) => o.recolour?.[c] ?? c;
  const style = (s: Style) => `fill="${s.fill ? paint(s.fill) : "none"}"${s.stroke ? ` stroke="${paint(s.stroke)}" stroke-width="${n(s.width ?? 0.02)}"` : ""}${s.dash ? ` stroke-dasharray="${s.dash.map(n).join(" ")}"` : ""}`;
  for (const p of d.prims) {
    if (p.t === "poly") out.push(`<path d="${p.pts.map(([x, y], i) => `${i ? "L" : "M"}${X(x)} ${Y(y)}`).join("")}${p.close ? "Z" : ""}" ${style(p.s)}/>`);
    else if (p.t === "circle") out.push(`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${n(p.r)}" ${style(p.s)}/>`);
    else if (p.t === "arc") {
      const q = (a: number) => { const r = (a * Math.PI) / 180; return `${X(p.x + Math.cos(r) * p.r)} ${Y(p.y + Math.sin(r) * p.r)}`; };
      out.push(`<path d="M${q(p.a0)}A${n(p.r)} ${n(p.r)} 0 0 0 ${q(p.a1)}" ${style(p.s)}/>`);
    } else out.push(`<text x="${X(p.x)}" y="${Y(p.y)}" font-size="${n(p.size)}" fill="${paint(p.fill)}" text-anchor="${p.anchor}"${p.bold ? ' font-weight="600"' : ""}${p.rot ? ` transform="rotate(${n(-p.rot)} ${X(p.x)} ${Y(p.y)})"` : ""}>${esc(p.text)}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" role="img" aria-label="${esc(o.title ?? d.label)}" font-family="${o.font ?? "Barlow, Arial, Helvetica, sans-serif"}" ${o.attrs ?? ""}>${out.join("")}</svg>`;
}
