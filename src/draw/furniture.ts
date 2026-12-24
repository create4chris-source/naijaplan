/** Furniture and fittings as thin plan lines, lighter than the walls. */
import { CHAIR, chairs, extent, part, TABLES, type Item } from "@/engine/furniture";
import type { Rect } from "@/engine/model";
import { INK, type Pen, type Style } from "./list";

const thin = { stroke: INK.line, width: 0.022 };
const hair = { stroke: INK.soft, width: 0.014 };

/** A rectangle with softened corners. */
function soft(pen: Pen, q: Rect, r: number, s: Style) {
  const k = r * 0.3, { x, y } = q, X = x + q.w, Y = y + q.h;
  pen.poly([[x + r, y], [X - r, y], [X - k, y + k], [X, y + r], [X, Y - r], [X - k, Y - k], [X - r, Y], [x + r, Y], [x + k, Y - k], [x, Y - r], [x, y + r], [x + k, y + k]], s);
}
const plain = (pen: Pen, q: Rect, s: Style) => pen.rect(q.x, q.y, q.w, q.h, s);
const mid = (q: Rect): [number, number] => [q.x + q.w / 2, q.y + q.h / 2];

export function drawItem(pen: Pen, i: Item) {
  const { w, d } = extent(i), p = (u: number, v: number, du: number, dv: number) => part(i, u, v, du, dv), q = i.rect;
  const paper = { ...hair, fill: INK.paper }, tone = { ...hair, fill: INK.hall };
  switch (i.kind) {
    case "rug": return plain(pen, q, { ...hair, dash: [0.06, 0.06] });
    case "bed": {
      soft(pen, q, 0.05, paper); plain(pen, p(0, 0, w, 0.07), tone);
      const two = w > 1.3, pw = two ? (w - 0.3) / 2 : w - 0.3;
      for (const u of two ? [0.1, 0.2 + pw] : [0.15]) soft(pen, p(u, 0.14, pw, 0.36), 0.07, paper);
      return plain(pen, p(0.03, 0.66, w - 0.06, d - 0.7), tone);
    }
    case "wardrobe": case "rail": {
      plain(pen, q, tone);
      return plain(pen, p(0, d / 2 - 0.007, w, 0.014), { fill: INK.soft });
    }
    case "shelf": { plain(pen, q, tone); const [a, b] = [p(0, 0, 0.01, 0.01), p(w - 0.01, d - 0.01, 0.01, 0.01)].map(mid) as [[number, number], [number, number]]; return pen.line(a[0], a[1], b[0], b[1], hair); }
    case "sofa": {
      soft(pen, q, 0.08, tone);
      const n = i.seats!, cw = (w - 0.32) / n;
      for (let k = 0; k < n; k++) soft(pen, p(0.16 + k * cw, 0.22, cw, d - 0.25), 0.05, paper);
      return;
    }
    case "tv": plain(pen, q, paper); return plain(pen, p(w * 0.12, 0.08, w * 0.76, 0.06), { fill: INK.line });
    case "table": return soft(pen, q, 0.06, paper);
    case "desk": plain(pen, q, paper); return soft(pen, p(w / 2 - 0.24, d - 0.12, 0.48, 0.46), 0.08, tone);
    case "dresser": plain(pen, q, paper); return plain(pen, p(w / 2 - 0.3, 0.03, 0.6, 0.04), { fill: INK.soft });
    case "bedside": case "sideboard": return plain(pen, q, paper);
    case "dining": {
      const t = TABLES[i.seats as keyof typeof TABLES];
      for (const c of chairs(i.seats!)) soft(pen, p(c.u, c.v, c.du, c.dv), 0.07, tone);
      return soft(pen, p(t.ends ? CHAIR.out : 0, CHAIR.out, t.w, t.d), 0.06, paper);
    }
    case "counter": return plain(pen, q, tone);
    case "sink": return plain(pen, q, hair);
    case "cooker": {
      plain(pen, q, paper);
      for (const u of [0.17, 0.43]) for (const v of [0.2, 0.44]) { const [x, y] = mid(p(u - 0.01, v - 0.01, 0.02, 0.02)); pen.circle(x, y, 0.085, hair); }
      return;
    }
    case "fridge": plain(pen, q, paper); return plain(pen, p(0.03, d - 0.08, w - 0.06, 0.03), { fill: INK.soft });
    case "washer": { plain(pen, q, paper); const [x, y] = mid(q); return pen.circle(x, y, 0.2, hair); }
    case "shower": plain(pen, q, paper); pen.line(q.x, q.y, q.x + q.w, q.y + q.h, hair); return pen.line(q.x + q.w, q.y, q.x, q.y + q.h, hair);
    case "wc": { plain(pen, p(0, 0, w, 0.18), { ...thin, fill: INK.paper }); const [x, y] = mid(p(w / 2 - 0.01, 0.41, 0.02, 0.02)); return pen.circle(x, y, 0.2, { ...thin, fill: INK.paper }); }
    case "basin": { plain(pen, q, { ...thin, fill: INK.paper }); const [x, y] = mid(q); return pen.circle(x, y, 0.1, hair); }
  }
}
