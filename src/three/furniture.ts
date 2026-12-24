/** Furniture and fittings as 3D boxes, from the same items as the drawings. Heights are usual shop sizes. */
import type { Plan } from "@/engine/model";
import { CHAIR, chairs, extent, furnish, part, TABLES, type Item } from "@/engine/furniture";
import { box, type Box, type Layer, type Material } from "./build";

function pieces(i: Item, z: number): Box[] {
  const { w, d } = extent(i), out: Box[] = [];
  const b = (m: Material, u: number, v: number, du: number, dv: number, z0: number, z1: number) => { out.push(box(m, part(i, u, v, du, dv), z + z0, z + z1)); };
  const legs = (u: number, v: number, du: number, dv: number, h: number) => { for (const a of [u, u + du - 0.06]) for (const c of [v, v + dv - 0.06]) b("timber", a, c, 0.06, 0.06, 0, h); };
  switch (i.kind) {
    case "rug": b("rug", 0, 0, w, d, 0, 0.015); break;
    case "bed": {
      b("timber", 0, 0, w, 0.07, 0, 1.05); b("timber", 0, 0.07, w, d - 0.07, 0.08, 0.3); b("linen", 0.03, 0.08, w - 0.06, d - 0.12, 0.3, 0.52);
      const two = w > 1.3, pw = two ? (w - 0.3) / 2 : w - 0.3;
      for (const u of two ? [0.1, 0.2 + pw] : [0.15]) b("cushion", u, 0.14, pw, 0.36, 0.52, 0.64);
      b("cover", 0.01, 0.72, w - 0.02, d - 0.74, 0.34, 0.55);
      break;
    }
    case "bedside": b("timber", 0, 0, w, d, 0.05, 0.5); break;
    case "wardrobe": { b("timber", 0, 0, w, d - 0.02, 0, 2.1); const n = Math.round(w / 0.5); for (let k = 0; k < n; k++) b("linen", (w * k) / n + 0.01, d - 0.02, w / n - 0.02, 0.02, 0.06, 2.06); break; }
    case "rail": b("timber", 0, 0, w, 0.03, 0, 2.1); for (const h of [0.35, 1, 2.05]) b("timber", 0, 0.03, w, d - 0.03, h, h + 0.04); break;
    case "shelf": b("timber", 0, 0, w, 0.03, 0, 1.8); for (const u of [0, w - 0.04]) b("timber", u, 0.03, 0.04, d - 0.03, 0, 1.8); for (const h of [0.1, 0.55, 1, 1.45, 1.76]) b("timber", 0.04, 0.03, w - 0.08, d - 0.03, h, h + 0.04); break;
    case "dresser": b("timber", 0, 0, w, d, 0, 0.75); b("steel", w / 2 - 0.35, 0, 0.7, 0.04, 0.85, 1.6); break;
    case "sideboard": b("timber", 0, 0, w, d, 0.1, 0.8); break;
    case "desk": b("timber", 0, 0, w, d, 0.71, 0.75); legs(0.02, 0.02, w - 0.04, d - 0.04, 0.71); b("fabric", w / 2 - 0.24, d - 0.12, 0.48, 0.42, 0.4, 0.47); b("fabric", w / 2 - 0.24, d + 0.28, 0.48, 0.06, 0.4, 0.95); b("steel", w / 2 - 0.05, d + 0.05, 0.1, 0.1, 0, 0.4); break;
    case "sofa": {
      b("fabric", 0, 0, w, 0.22, 0.06, 0.82); for (const u of [0, w - 0.16]) b("fabric", u, 0.22, 0.16, d - 0.22, 0.06, 0.6); b("fabric", 0.16, 0.22, w - 0.32, d - 0.24, 0.06, 0.32);
      const n = i.seats!, cw = (w - 0.32) / n;
      for (let k = 0; k < n; k++) { b("cushion", 0.17 + k * cw, 0.24, cw - 0.02, d - 0.26, 0.32, 0.45); b("cushion", 0.19 + k * cw, 0.22, cw - 0.06, 0.14, 0.45, 0.78); }
      break;
    }
    case "tv": b("timber", 0, 0, w, d, 0.08, 0.45); b("screen", w * 0.12, 0.08, w * 0.76, 0.05, 0.52, 1.2); b("screen", w / 2 - 0.15, 0.06, 0.3, 0.12, 0.45, 0.52); break;
    case "table": b("timber", 0, 0, w, d, 0.36, 0.41); legs(0.04, 0.04, w - 0.08, d - 0.08, 0.36); break;
    case "dining": {
      const t = TABLES[i.seats as keyof typeof TABLES], u0 = t.ends ? CHAIR.out : 0;
      b("timber", u0, CHAIR.out, t.w, t.d, 0.71, 0.76); legs(u0 + 0.05, CHAIR.out + 0.05, t.w - 0.1, t.d - 0.1, 0.71);
      for (const c of chairs(i.seats!)) {
        b("fabric", c.u, c.v, c.du, c.dv, 0.41, 0.47); b("timber", c.u + 0.04, c.v + 0.04, c.du - 0.08, c.dv - 0.08, 0, 0.41);
        const q = c.back === "near" ? [c.u, c.v, c.du, 0.05] : c.back === "far" ? [c.u, c.v + c.dv - 0.05, c.du, 0.05] : c.back === "start" ? [c.u, c.v, 0.05, c.dv] : [c.u + c.du - 0.05, c.v, 0.05, c.dv];
        b("fabric", q[0]!, q[1]!, q[2]!, q[3]!, 0.47, 0.92);
      }
      break;
    }
    case "counter": b("unit", 0, 0, w, d - 0.03, 0, 0.86); b("worktop", 0, 0, w, d, 0.86, 0.9); break;
    case "sink": b("steel", 0, 0, w, d, 0.9, 0.915); b("steel", w / 2 - 0.015, 0.02, 0.03, 0.03, 0.915, 1.15); break;
    case "cooker": b("steel", 0, 0, w, d + 0.01, 0, 0.92); for (const u of [0.08, 0.34]) for (const v of [0.12, 0.36]) b("screen", u, v, 0.18, 0.18, 0.92, 0.94); break;
    case "fridge": b("steel", 0, 0, w, d + 0.02, 0.02, 1.75); b("screen", 0, d + 0.02, w, 0.004, 1.15, 1.165); break;
    case "washer": b("ceramic", 0, 0, w, d, 0, 0.85); b("screen", 0.15, d, 0.3, 0.01, 0.28, 0.58); break;
    case "shower": b("ceramic", 0, 0, w, d, 0, 0.08); b("steel", w / 2 - 0.02, 0.02, 0.04, 0.04, 0.9, 2.05); break;
    case "wc": b("ceramic", 0, 0, w, 0.18, 0, 0.78); b("ceramic", 0.03, 0.18, w - 0.06, d - 0.2, 0, 0.42); break;
    case "basin": b("ceramic", 0, 0, w, d, 0.7, 0.85); b("ceramic", w / 2 - 0.08, 0.04, 0.16, 0.16, 0, 0.7); break;
  }
  return out;
}

/** One layer for each floor. `loose` adds the furniture to the fittings. */
export const furnitureLayers = (p: Plan, loose: boolean): Layer[] => p.buildings.flatMap((b) => b.storeys.map((s): Layer => ({
  key: `${b.id}-${s.level}-inside`, kind: "storey", level: s.level, building: b.kind, meshes: [], labels: [], boxes: furnish(s).filter((i) => loose || !i.loose).flatMap((i) => pieces(i, s.elevation)),
})));
