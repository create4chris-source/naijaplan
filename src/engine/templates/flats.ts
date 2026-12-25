/**
 * Two flats, one above the other, that share a stair at the front.
 *
 * Both flats are one of the bungalow layouts, drawn twice on the same lines, so walls and pipes stack. The porch makes
 * room for the stair: downstairs it is an open lobby, and upstairs it is the landing in front of the upper front door.
 */
import { sharedBath, splits, type Program } from "../program";
import { HALL } from "../rooms";
import { entryRows, hallCell, placeRows, stairFront, stripRows, up, type Cell, type Link, type Raw, type Unit } from "../strips";
import { dining, kitchenRows, living, pairLengths, steps, type Emit, type Limits } from "./bungalow";

type Run = (p: Program, lim: Limits, emit: Emit) => void;
const LOBBY: Pick<Link, "a" | "b" | "kind"> = { a: "porch", b: "stair", kind: "opening" };

/** The upstairs flat: the same rooms, without the garden courts and the doors that would open into the air. */
function upstairs(raw: Raw): { cells: Cell[]; links: Link[] } {
  const cells = raw.cells.filter((c) => c.type !== "court").map((c): Cell => ({ ...c, id: up(c.id), level: 1, ...(c.type === "porch" ? { name: "Landing" } : {}), ...(c.servesRoom ? { servesRoom: up(c.servesRoom) } : {}) }));
  const links = raw.links.flatMap((l): Link[] => {
    if (l.kind === "entrance") return [{ a: up("porch"), b: up("foyer"), kind: "entrance" }];
    if (l.kind === "back" && l.b === "inverter") return [{ a: up("kitchen"), b: up("inverter"), kind: "door" }]; // no yard to open onto up there
    if (l.kind === "back" || l.kind === "sliding") return [];
    return [{ ...l, a: up(l.a), b: up(l.b) }];
  });
  return { cells, links };
}

export const stacked = (run: Run): Run => (p, lim, emit) => run(p, lim, (raw) => {
  const stair = raw.cells.find((c) => c.type === "stair"), lobby = raw.cells.find((c) => c.type === "porch");
  if (!stair || !lobby) return;
  const one: Raw = { ...raw, links: [...raw.links, LOBBY] }, two = upstairs(one);
  emit({ ...one, cells: [...raw.cells, ...two.cells], links: [...one.links, ...two.links], stair: { id: "stair", entry: lobby.u0 < stair.u0 ? "left" : "right" } });
});

const r5 = (n: number) => Math.round(n * 20) / 20;

/** Kitchen at the front beside the way in, dining behind it, and the living room at the back by the garden. Bedrooms down the other side of the hall. */
export function gardenLounge(p: Program, lim: Limits, emit: Emit) {
  const units: Unit[] = [...p.extras, ...p.beds, ...Array.from({ length: p.sharedBaths }, (_, i) => sharedBath(i))];
  for (const b of steps(Math.max(3.4, stairFront() - HALL), 4.3, 0.25)) for (const a of steps(3.95, 5.2, 0.25)) {
    const W = r5(a + HALL + b);
    if (W > lim.W) continue;
    const e = entryRows(b, { wc: p.wc, extraInner: HALL, flats: true }), l = living(a), d = dining(a), k = kitchenRows(a, p, "serviceFirst");
    if (!e || !l || !d || !k) continue;
    for (const [day, night] of splits(units, 2, [lim.D, lim.D]) as [Unit[], Unit[]][]) {
      // One bedroom at most looks at the road. The rest line up behind the way in.
      if (!night.length || day.length > 1 || (day[0] && day[0].type !== "bedroom" && day[0].type !== "study")) continue;
      const nr = stripRows(night, b, "hall"), dr = stripRows(day, a, "hall", { cornerAtStart: true });
      if (!nr || !dr) continue;
      const left = [...dr, ...k, d, l], right = [...e, ...nr];
      for (const [dl, nl] of pairLengths(left, right, lim.D)) {
        const x = placeRows(left, { axis: "v", start: 0, length: dl, outer: 0, inner: a, level: 0 }), y = placeRows(right, { axis: "v", start: 0, length: nl, outer: W, inner: a + HALL, level: 0 });
        if (!x || !y) continue;
        const foyer = y.cells.find((c) => c.id === "foyer")!, D = Math.max(dl, nl);
        // A bedroom at the front opens onto the hall, which starts behind the foyer.
        if (day[0] && x.cells.find((c) => c.id === day[0]!.id)!.v1 < foyer.v1 + 1.25) continue;
        emit({
          concept: "garden", W, D, gardenSide: null, cells: [...x.cells, ...y.cells, hallCell("hall", 0, a, foyer.v1, D)],
          links: [...x.links, ...y.links, { a: "foyer", b: "hall", kind: "opening" }, { a: "hall", b: "living", kind: "opening" }, { a: "dining", b: "hall", kind: "opening", optional: true }],
        });
      }
    }
  }
}
