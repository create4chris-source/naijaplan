/** The two flat drawings the hero lays on the ground: the land, and the ground floor. Both use plot coordinates. */
import type { Plan } from "@/engine/model";
import { drawFloor } from "@/draw/storey";
import { Pen, type Drawing } from "@/draw/list";
import { toSvg } from "@/draw/svg";
import { DRAW_FONT } from "@/draw/svg";
import { dark, night, NIGHT } from "@/theme/colours";

export const GROUND = { left: 5, right: 5, front: 6.5 };

export function groundDrawings(p: Plan, title: string) {
  const { width: W, depth: D } = p.plot, frame = { x0: -GROUND.left, y0: -GROUND.front, x1: W + GROUND.right, y1: D + 0.3 };
  const land = new Pen(), edge = { stroke: dark.lineDark, width: 0.07 };
  land.rect(0, 0, W, D, { fill: dark.navy, ...edge });
  for (const i of p.site) {
    const q = i.shape;
    if (i.kind === "path") land.rect(q.x, q.y, q.w, q.h, { fill: dark.navyLift });
    else if (i.kind === "parking") land.rect(q.x, q.y, q.w, q.h, { fill: night.road, stroke: dark.lineDark, width: 0.03, dash: [0.3, 0.2] });
    else if (i.kind === "soakaway") land.circle(q.x + q.w / 2, q.y + q.h / 2, q.w / 2, { stroke: dark.lineDark, width: 0.04 });
    else if (i.kind === "septic") land.rect(q.x, q.y, q.w, q.h, { stroke: dark.lineDark, width: 0.04 });
  }
  const floor = new Pen();
  drawFloor(floor, p.buildings[0]!, p.buildings[0]!.storeys[0]!, true);
  const make = (pen: Pen, label: string): Drawing => ({ ...frame, prims: pen.prims, label });
  return { w: frame.x1 - frame.x0, h: frame.y1 - frame.y0, x0: frame.x0, y1: frame.y1, land: toSvg(make(land, ""), { attrs: 'aria-hidden="true"' }).replace(' role="img" aria-label=""', ""), floor: toSvg(make(floor, title), { title, font: DRAW_FONT, recolour: NIGHT }) };
}
