/**
 * A very small PDF writer: vector shapes and the built-in Helvetica fonts, nothing else.
 * A general PDF library would add several hundred kilobytes to the download for features we do not use.
 * Page units are points, with the origin at the bottom left.
 */
import { light } from "@/theme/colours";
import type { Drawing, Style } from "@/draw/list";

const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
/** Characters outside ASCII that we use, with their WinAnsi code and width. */
const EXTRA: Record<string, [number, number]> = { "²": [0xb2, 333], "×": [0xd7, 584], "°": [0xb0, 400], "–": [0x96, 556], "’": [0x92, 250], "·": [0xb7, 278] };

/** The built-in font has no dotted letters, so "ọ" is written as "o" rather than "?". */
const plain = (s: string) => [...s.normalize("NFC")].map((c) => (EXTRA[c] || c.charCodeAt(0) < 256 ? c : c === "₦" ? "N" : c.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))).join("");

export const helveticaWidth = (s: string, size: number, bold = false) => {
  let w = 0;
  for (const c of plain(s)) { const k = c.charCodeAt(0); w += EXTRA[c]?.[1] ?? (bold ? W_BOLD : W_REG)[k - 32] ?? 556; }
  return (w * size) / 1000;
};
const f = (n: number) => { const r = Math.round(n * 1000) / 1000; return Object.is(r, -0) ? "0" : String(r); };
const rgb = (hex: string) => [1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
const str = (s: string) => { let o = ""; for (const c of plain(s)) { const k = EXTRA[c]?.[0] ?? c.charCodeAt(0); o += c === "(" || c === ")" || c === "\\" ? `\\${c}` : k > 126 ? (k < 256 ? `\\${k.toString(8).padStart(3, "0")}` : "?") : k < 32 ? " " : c; } return o; };

export class Page {
  ops: string[] = [];
  links: { x: number; y: number; w: number; h: number; url: string }[] = [];
  constructor(readonly width: number, readonly height: number) {}
  private paint(s: Style, close: boolean) { return s.fill && s.stroke ? (close ? "b" : "B") : s.fill ? "f" : close ? "s" : "S"; }
  private style(s: Style, k = 1) {
    if (s.fill) this.ops.push(`${rgb(s.fill)} rg`);
    if (s.stroke) this.ops.push(`${rgb(s.stroke)} RG ${f((s.width ?? 0.02) * k)} w [${(s.dash ?? []).map((d) => f(d * k)).join(" ")}] 0 d`);
  }
  poly(pts: [number, number][], s: Style, close = true, k = 1) {
    this.style(s, k);
    this.ops.push(pts.map(([x, y], i) => `${f(x)} ${f(y)} ${i ? "l" : "m"}`).join(" "), this.paint(s, close));
  }
  rect(x: number, y: number, w: number, h: number, s: Style) { this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], s); }
  line(x0: number, y0: number, x1: number, y1: number, stroke = light.ink, width = 0.6) { this.poly([[x0, y0], [x1, y1]], { stroke, width }, false); }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, s: Style, k = 1) {
    this.style(s, k);
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90)), step = ((a1 - a0) / n) * (Math.PI / 180), h = (4 / 3) * Math.tan(step / 4);
    let a = (a0 * Math.PI) / 180;
    const out = [`${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))} m`];
    for (let i = 0; i < n; i++) {
      const b = a + step, [c, d, e, g] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      out.push(`${f(cx + r * (c - h * d))} ${f(cy + r * (d + h * c))} ${f(cx + r * (e + h * g))} ${f(cy + r * (g - h * e))} ${f(cx + r * e)} ${f(cy + r * g)} c`);
      a = b;
    }
    this.ops.push(out.join(" "), this.paint(s, Math.abs(a1 - a0) >= 360));
  }
  text(x: number, y: number, t: string, size: number, o: { bold?: boolean; fill?: string; anchor?: "start" | "middle" | "end"; rot?: number } = {}) {
    const w = helveticaWidth(t, size, o.bold), off = o.anchor === "middle" ? w / 2 : o.anchor === "end" ? w : 0;
    const turn = ((o.rot ?? 0) * Math.PI) / 180, [cos, sin] = !o.rot ? [1, 0] : o.rot === 90 ? [0, 1] : [Math.cos(turn), Math.sin(turn)], [px, py] = [x - off * cos, y - off * sin];
    const at = !o.rot ? "1 0 0 1" : o.rot === 90 ? "0 1 -1 0" : [cos, sin, -sin, cos].map((v) => v.toFixed(4)).join(" ");
    this.ops.push(`BT /${o.bold ? "B" : "R"} ${f(size)} Tf ${rgb(o.fill ?? light.ink)} rg ${at} ${f(px)} ${f(py)} Tm (${str(t)}) Tj ET`);
    return w;
  }
  /** Text wrapped to a width. Returns the baseline below the last line. */
  para(x: number, y: number, width: number, t: string, size: number, o: { bold?: boolean; fill?: string; lead?: number } = {}) {
    const lead = o.lead ?? size * 1.35;
    for (const l of wrap(t, width, size, o.bold)) { this.text(x, y, l, size, o); y -= lead; }
    return y;
  }
  /** Draw a display list with 1 m = `k` points and its lower-left corner at (x, y). */
  drawing(d: Drawing, x: number, y: number, k: number) {
    const X = (v: number) => x + (v - d.x0) * k, Y = (v: number) => y + (v - d.y0) * k;
    for (const p of d.prims) {
      if (p.t === "poly") this.poly(p.pts.map(([a, b]) => [X(a), Y(b)]), p.s, p.close, k);
      else if (p.t === "circle") this.arc(X(p.x), Y(p.y), p.r * k, 0, 360, p.s, k);
      else if (p.t === "arc") this.arc(X(p.x), Y(p.y), p.r * k, p.a0, p.a1, p.s, k);
      else this.text(X(p.x), Y(p.y), p.text, p.size * k, { bold: p.bold, fill: p.fill, anchor: p.anchor, rot: p.rot });
    }
  }
  circleBullet(x: number, y: number) { this.arc(x, y, 1.6, 0, 360, { fill: light.copperDeep }); }
  link(x: number, y: number, w: number, h: number, url: string) { this.links.push({ x, y, w, h, url }); }
}

export function wrap(t: string, width: number, size: number, bold = false): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of t.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && helveticaWidth(next, size, bold) > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

async function deflate(s: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try { return new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); } catch { return null; }
}

export async function writePdf(pages: Page[], meta: { title: string; subject: string }): Promise<Uint8Array<ArrayBuffer>> {
  const enc = (s: string) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
  const parts: Uint8Array[] = [], offsets: number[] = [];
  let size = 0;
  const push = (b: Uint8Array | string) => { const x = typeof b === "string" ? enc(b) : b; parts.push(x); size += x.length; };
  const obj = (id: number, body: () => void) => { offsets[id] = size; push(`${id} 0 obj\n`); body(); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const first = 6, kids: number[] = [];
  let next = first;
  for (const p of pages) {
    const raw = enc(p.ops.join("\n")), z = await deflate(raw), body = z ?? raw, pageId = next++, contentId = next++, linkIds = p.links.map(() => next++);
    kids.push(pageId);
    obj(pageId, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(p.width)} ${f(p.height)}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${contentId} 0 R${linkIds.length ? ` /Annots [${linkIds.map((i) => `${i} 0 R`).join(" ")}]` : ""} >>`));
    obj(contentId, () => { push(`<< /Length ${body.length}${z ? " /Filter /FlateDecode" : ""} >>\nstream\n`); push(body); push("\nendstream"); });
    p.links.forEach((l, i) => obj(linkIds[i]!, () => push(`<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${f(l.x)} ${f(l.y)} ${f(l.x + l.w)} ${f(l.y + l.h)}] /A << /S /URI /URI (${str(l.url)}) >> >>`)));
  }
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R /Lang (en-NG) /ViewerPreferences << /DisplayDocTitle true >> >>"));
  obj(2, () => push(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`));
  obj(3, () => push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  obj(4, () => push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  obj(5, () => push(`<< /Title (${str(meta.title)}) /Subject (${str(meta.subject)}) /Creator (NaijaPlan) /Producer (NaijaPlan) >>`));
  const xref = size;
  push(`xref\n0 ${next}\n0000000000 65535 f \n${Array.from({ length: next - 1 }, (_, i) => `${String(offsets[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${next} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
