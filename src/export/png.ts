/** A drawing as a PNG, with a title and the notice printed on it so it stays attached when forwarded. */
import { INK, type Drawing } from "@/draw/list";
import { DISCLAIMER } from "@/lib/words";

export function paintDrawing(c: CanvasRenderingContext2D, d: Drawing, x: number, y: number, k: number, font: string) {
  const X = (v: number) => x + (v - d.x0) * k, Y = (v: number) => y + (d.y1 - v) * k;
  const paint = (s: { fill?: string; stroke?: string; width?: number; dash?: number[] }) => {
    if (s.fill) { c.fillStyle = s.fill; c.fill(); }
    if (s.stroke) { c.strokeStyle = s.stroke; c.lineWidth = (s.width ?? 0.02) * k; c.setLineDash((s.dash ?? []).map((v) => v * k)); c.stroke(); }
  };
  for (const p of d.prims) {
    if (p.t === "text") {
      c.save();
      c.translate(X(p.x), Y(p.y));
      if (p.rot) c.rotate((-p.rot * Math.PI) / 180);
      c.font = `${p.bold ? 600 : 400} ${p.size * k}px ${font}`; c.fillStyle = p.fill; c.textAlign = p.anchor === "middle" ? "center" : p.anchor === "end" ? "right" : "left"; c.textBaseline = "alphabetic";
      c.fillText(p.text, 0, 0);
      c.restore();
      continue;
    }
    c.beginPath();
    if (p.t === "poly") { p.pts.forEach(([a, b], i) => (i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b)))); if (p.close) c.closePath(); }
    else if (p.t === "circle") c.arc(X(p.x), Y(p.y), p.r * k, 0, Math.PI * 2);
    else c.arc(X(p.x), Y(p.y), p.r * k, (-p.a0 * Math.PI) / 180, (-p.a1 * Math.PI) / 180, true);
    paint(p.s);
  }
}

export async function planPng(d: Drawing, o: { name: string; line: string }): Promise<Blob> {
  const W = 1600, pad = 48, head = 128, foot = 118, dw = d.x1 - d.x0, dh = d.y1 - d.y0;
  // Tall houses are held to a height that still opens on a cheap phone.
  const k = Math.min((W - 2 * pad) / dw, 2400 / dh), H = Math.round(head + dh * k + foot);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  if (!c) throw new Error("no canvas");
  // Labels in the drawing keep the typeface they were measured for. The words around it match the screens.
  const font = getComputedStyle(document.body).fontFamily || "Arial, sans-serif", own = getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim(), draw = own ? `${own}, Arial, sans-serif` : font;
  // Only the first name is a file of ours. A font that will not load must not stop the export.
  const file = draw.split(",")[0]!;
  await Promise.all([400, 600].map((w) => document.fonts?.load(`${w} 20px ${file}`).catch(() => [])));
  c.fillStyle = INK.paper; c.fillRect(0, 0, W, H);
  c.fillStyle = INK.wall; c.textAlign = "left"; c.textBaseline = "alphabetic";
  c.font = `600 40px ${font}`; c.fillText(o.name, pad, 66, W - 2 * pad);
  c.fillStyle = INK.soft; c.font = `400 26px ${font}`; c.fillText(o.line, pad, 104, W - 2 * pad);
  paintDrawing(c, d, (W - dw * k) / 2, head, k, draw);
  c.setLineDash([]);
  c.strokeStyle = INK.wall; c.lineWidth = 2; c.strokeRect(16, 16, W - 32, H - 32);
  c.beginPath(); c.moveTo(16, H - foot + 6); c.lineTo(W - 16, H - foot + 6); c.stroke();
  c.fillStyle = INK.red; c.textAlign = "left"; c.font = `600 24px ${font}`;
  const words = DISCLAIMER.split(" "); let line = "", y = H - foot + 44;
  for (const w of words) { if (c.measureText(`${line} ${w}`).width > W - 2 * pad - 240) { c.fillText(line, pad, y); y += 30; line = w; } else line = line ? `${line} ${w}` : w; }
  c.fillText(line, pad, y);
  c.fillStyle = INK.soft; c.textAlign = "right"; c.font = `400 24px ${font}`; c.fillText("Made with NaijaPlan", W - pad, H - foot + 44);
  return new Promise((ok, no) => cv.toBlob((x) => (x ? ok(x) : no(new Error("no image"))), "image/png"));
}
