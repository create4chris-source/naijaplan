/** Bungalow templates. House coordinates: u across the front, v back from the road. */
import { cap, HALL, asked, leastWidth, lengthFor, raised, widthsFor } from "../rooms";
import { isBed } from "../model";
import { sharedBath, splits, type Program } from "../program";
import {
  cell, ensuiteRow, entryRows, hallCell, lengthsToTry, OUT, placeRows, row, serviceRow, stripRows, sumMax, sumMin, sumPref,
  stairFront, type Cell, type Link, type Raw, type Row, type Unit,
} from "../strips";

export type Emit = (raw: Raw) => void;
export interface Limits { W: number; D: number }

const r5 = (n: number) => Math.round(n * 20) / 20;
export function* steps(lo: number, hi: number, by: number): Generator<number> {
  for (let i = 0; r5(lo + i * by) <= hi + 1e-6; i++) yield r5(lo + i * by);
}
const privateUnits = (p: Program): Unit[] => [...p.extras, ...p.beds, ...Array.from({ length: p.sharedBaths }, (_, i) => sharedBath(i))];

export function kitchenRows(cw: number, p: Program, order: "kitchenFirst" | "serviceFirst"): Row[] | null {
  const k = row([{ id: "kitchen", type: "kitchen", name: "Kitchen", w: cw }], [{ a: "dining", b: "kitchen", kind: "door" }, { a: OUT, b: "kitchen", kind: "back" }]);
  const s = serviceRow(cw, p.service);
  if (!k || !s) return null;
  if (s === "none") return [k];
  return order === "kitchenFirst" ? [k, s] : [s, k];
}

/** Wide kitchens take the store or laundry at one side instead of behind. */
export function sideKitchenRows(cw: number, p: Program): Row[] | null {
  const side = p.service.store ? "store" : p.service.laundry ? "laundry" : null;
  if (!side) return kitchenRows(cw, p, "kitchenFirst");
  const w = side === "store" ? Math.max(1.65, leastWidth("store")) : 1.8;
  const k = row([{ id: "kitchen", type: "kitchen", name: "Kitchen", w: r5(cw - w) }, { id: side, type: side, name: side === "store" ? "Store" : "Laundry", w }],
    [{ a: "dining", b: "kitchen", kind: "door" }, { a: OUT, b: "kitchen", kind: "back" }, { a: "kitchen", b: side, kind: "door" }]);
  const s = serviceRow(cw, { ...p.service, [side]: false });
  return !k || !s ? null : s === "none" ? [k] : [k, s];
}

export const living = (w: number) => row([{ id: "living", type: "living", name: "Living room", w }]);
export const dining = (w: number) => row([{ id: "dining", type: "dining", name: "Dining", w }], [{ a: "living", b: "dining", kind: "opening" }]);

/** Lounge on one side, entry and kitchen on the other. Used by several templates. */
function* publicFront(p: Program, lounge: { outer: number; inner: number }, entry: { outer: number; inner: number }, limit: number) {
  const lw = Math.abs(lounge.inner - lounge.outer), ew = Math.abs(entry.inner - entry.outer);
  const l = living(lw), d = dining(lw), e = entryRows(ew, { wc: p.wc });
  if (!l || !d || !e) return;
  for (const order of ["kitchenFirst", "serviceFirst"] as const) {
    const k = kitchenRows(ew, p, order);
    if (!k) continue;
    if (order === "serviceFirst" && k.length === 1) continue;
    const left = [l, d], right = [...e, ...k];
    for (const len of lengthsToTry([left, right], limit)) {
      const a = placeRows(left, { axis: "v", start: 0, length: len, ...lounge, level: 0 });
      const b = placeRows(right, { axis: "v", start: 0, length: len, ...entry, level: 0 });
      if (!a || !b) continue;
      const din = a.cells.find((c) => c.id === "dining")!, kit = b.cells.find((c) => c.id === "kitchen")!;
      if (Math.min(din.v1, kit.v1) - Math.max(din.v0, kit.v0) < 1.15) continue;
      const links: Link[] = [...a.links, ...b.links, { a: "foyer", b: "living", kind: "opening" }];
      yield { len, cells: [...a.cells, ...b.cells], links };
    }
  }
}

/** Lengths for two strips on either side of a hall. When one cannot stretch to match, the back is stepped on purpose. */
export function pairLengths(a: Row[], b: Row[], limit: number, extraA = 0, extraB = 0): [number, number][] {
  const level = lengthsToTry([a, b], limit);
  if (level.length) return level.map((x) => [x, x]);
  const pa = r5(Math.min(sumMax(a), Math.max(sumMin(a), sumPref(a)) + extraA)), pb = r5(Math.min(sumMax(b), Math.max(sumMin(b), sumPref(b)) + extraB));
  const out: [number, number][] = [];
  for (const [x, y] of [[pa, pb], [sumMin(a), pb], [pa, sumMin(b)], [sumMin(a), sumMax(b)], [sumMax(a), sumMin(b)]] as [number, number][]) {
    if (x <= limit + 1e-6 && y <= limit + 1e-6 && Math.abs(x - y) >= 1.2) out.push([r5(x), r5(y)]);
  }
  return out;
}

/** Living rooms down one side, bedrooms down the other, one hall between them. */
export function dayNight(p: Program, lim: Limits, emit: Emit) {
  const units = privateUnits(p);
  for (const b of widthsFor(p.flats ? steps(Math.max(3.4, stairFront() - HALL), 4.3, 0.25) : steps(lim.W < 8.9 || asked("master", "bedroom") ? 3.05 : 3.45, 4.2, 0.25), "master", "bedroom")) for (const a of widthsFor(steps(3.95, 5.2, 0.25), "living", "master", "bedroom")) {
    const W = r5(a + HALL + b);
    if (W > lim.W) continue;
    const e = entryRows(b, { wc: p.wc, extraInner: HALL, flats: p.flats }), l = living(a), d = dining(a);
    const k = kitchenRows(a, p, "kitchenFirst");
    if (!e || !l || !d || !k) continue;
    for (const [day, night] of splits(units, 2, [lim.D, lim.D]) as [Unit[], Unit[]][]) {
      if (day.some((u) => u.type !== "bedroom" && u.type !== "master" && u.type !== "bath")) continue;
      if (!night.length) continue;
      const nr = stripRows(night, b, "hall"), dr = stripRows(day, a, "hall");
      if (!nr || !dr) continue;
      const nightRows = [...e, ...nr], dayRows = [l, d, ...k, ...dr];
      for (const [dl, nl] of pairLengths(dayRows, nightRows, lim.D)) {
        const D = Math.max(dl, nl);
        const x = placeRows(dayRows, { axis: "v", start: 0, length: dl, outer: 0, inner: a, level: 0 });
        const y = placeRows(nightRows, { axis: "v", start: 0, length: nl, outer: W, inner: a + HALL, level: 0 });
        if (!x || !y) continue;
        const foyer = y.cells.find((c) => c.id === "foyer")!;
        emit({
          concept: "day-night", W, D, gardenSide: null,
          cells: [...x.cells, ...y.cells, hallCell("hall", 0, a, foyer.v1, D)],
          links: [...x.links, ...y.links, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "hall", kind: "door" }, { a: "dining", b: "hall", kind: "opening", optional: true }],
        });
      }
    }
  }
}

/** Lounge, dining and kitchen across the front; bedrooms on both sides of a hall behind. `link` adds a gap between the two blocks. */
export function frontBack(p: Program, lim: Limits, emit: Emit, link = 0) {
  const units = privateUnits(p);
  const narrow = lim.W < 8.6 || asked("master", "bedroom"); // plots around 45 ft: slimmer rooms, still 2.85 m clear or more
  for (const L of widthsFor(steps(narrow ? 3.05 : 3.6, 4.6, 0.3), "master", "bedroom")) for (const R of widthsFor(steps(narrow ? 3.05 : 3.45, 4.5, 0.3), "master", "bedroom")) {
    const W = r5(L + HALL + R);
    if (W > lim.W) continue;
    if (link && L < 2.6) continue;
    const fronts = [...publicFront(p, { outer: 0, inner: r5(L + HALL) }, { outer: W, inner: r5(L + HALL) }, lim.D - 4)];
    if (!fronts.length) continue;
    for (const [lu, ru] of splits(units, 2, [lim.D, lim.D]) as [Unit[], Unit[]][]) {
      if (!lu.length || !ru.length) continue;
      const lr = stripRows(lu, L, "hall"), rr = stripRows(ru, R, "hall");
      if (!lr || !rr) continue;
      for (const f of fronts) for (const [sl, sr] of pairLengths(lr, rr, lim.D - f.len - link)) {
        const S = Math.max(sl, sr);
        const D = r5(f.len + link + S), start = r5(f.len + link);
        const x = placeRows(lr, { axis: "v", start, length: sl, outer: 0, inner: L, level: 0 });
        const y = placeRows(rr, { axis: "v", start, length: sr, outer: W, inner: r5(L + HALL), level: 0 });
        if (!x || !y) continue;
        const cells: Cell[] = [...f.cells, ...x.cells, ...y.cells, hallCell("hall", 0, L, f.len, D)];
        if (link) cells.push(cell("court1", "court", "Court", 0, 0, L, f.len, start), cell("court2", "court", "Court", 0, r5(L + HALL), W, f.len, start));
        emit({
          concept: link ? "two-blocks" : "front-back", W, D, cells, gardenSide: null,
          links: [...f.links, ...x.links, ...y.links, { a: "dining", b: "hall", kind: "door" }, ...(link ? [{ a: "hall", b: OUT, kind: "sliding", optional: true } as Link] : [])],
        });
      }
    }
  }
}

/** Rooms wrap an open garden court, so bedrooms get air from two sides. */
export function court(p: Program, lim: Limits, emit: Emit) {
  const units = privateUnits(p);
  const master = p.beds[0]!;
  const rest = units.filter((u) => u !== master);
  for (const b of widthsFor(steps(3.6, 4.2, 0.3), "bedroom")) for (const lw of steps(4.8, 7.8, 0.3)) {
    const W = r5(b + lw), hu = r5(b + HALL);
    if (W > lim.W || W - hu < 2.9) continue;
    const fronts = [...publicFront(p, { outer: W, inner: b }, { outer: 0, inner: b }, lim.D - 4)];
    if (!fronts.length) continue;
    const base: Link[] = [{ a: "dining", b: "hall", kind: "door" }, { a: "dining", b: OUT, kind: "sliding", optional: true }];

    // One wing behind the kitchen; the court is open at the back and side.
    const one = stripRows([...splits(units, 1)][0]![0]!, b, "hall");
    if (one) for (const f of fronts) for (const S of lengthsToTry([one], lim.D - f.len)) {
      const x = placeRows(one, { axis: "v", start: f.len, length: S, outer: 0, inner: b, level: 0 });
      if (!x) continue;
      const D = r5(f.len + S);
      emit({ concept: "court", W, D, gardenSide: "right", links: [...f.links, ...x.links, ...base], cells: [...f.cells, ...x.cells, hallCell("hall", 0, b, f.len, D), cell("court1", "court", "Garden court", 0, hu, W, f.len, D)] });
    }

    if (!master.ens || !rest.length) continue;
    const strip = stripRows([...splits(rest, 1)][0]![0]!, b, "hall");
    if (strip) for (const f of fronts) for (const r of widthsFor([3.6, 3.9, 4.2], "master")) for (const S of lengthsToTry([strip], lim.D - f.len - r, 3)) {
      // Master suite closes the back of the court.
      for (const ew of [1.7, 1.95]) for (const dw of [0, 1.5, 2.1]) {
        const mw = r5(W - ew - dw);
        const m = lengthFor("master", mw);
        if (!m || r < m.min || r > m.max || ew + mw < hu) continue;
        const x = placeRows(strip, { axis: "v", start: f.len, length: S, outer: 0, inner: b, level: 0 });
        if (!x) continue;
        const v = r5(f.len + S), D = r5(v + r);
        const cells = [...f.cells, ...x.cells, hallCell("hall", 0, b, f.len, v), cell("court1", "court", "Garden court", 0, hu, W, f.len, v),
          { ...cell("bed1-bath", "bath", "En-suite", 0, 0, ew, v, D), servesRoom: "bed1" }, cell("bed1", "master", "Master bedroom", 0, ew, r5(ew + mw), v, D)];
        const links: Link[] = [...f.links, ...x.links, ...base, { a: "hall", b: "bed1", kind: "door" }, { a: "bed1", b: "bed1-bath", kind: "door" }];
        if (dw) { cells.push({ ...cell("bed1-ward", "wardrobe", "Dressing", 0, r5(ew + mw), W, v, D), servesRoom: "bed1" }); links.push({ a: "bed1", b: "bed1-ward", kind: "door" }); }
        emit({ concept: "court", W, D, gardenSide: "right", cells, links });
      }
    }

    // Wider plots: a second hall across the back of the court serves two more rooms.
    if (W >= 10.8) {
      for (const other of rest.filter((u) => u.type === "bedroom")) for (const withBath of [true, false]) {
        const sb = rest.find((u) => u.type === "bath");
        const backBath = withBath ? (other.ens ? null : sb) : null;
        if (withBath && !other.ens && !sb) continue;
        const stripUnits = rest.filter((u) => u !== other && u !== backBath);
        if (!stripUnits.length) continue;
        const sr = stripRows([...splits(stripUnits, 1)][0]![0]!, b, "hall");
        if (!sr) continue;
        for (const r of widthsFor([3.45, 3.75, 4.05], "master", "bedroom")) {
          const mr = row([{ id: "bed1", type: "master", name: "Master bedroom", w: r }], [{ a: "hall2", b: "bed1", kind: "door" }]);
          const me = ensuiteRow(master, r);
          const br = row([{ id: other.id, type: other.type, name: other.name, w: r }], [{ a: "hall2", b: other.id, kind: "door" }]);
          const be = other.ens ? ensuiteRow(other, r) : backBath ? row([{ id: backBath.id, type: "bath", name: backBath.name, w: r }], [{ a: "hall2", b: backBath.id, kind: "door" }]) : null;
          if (!mr || !me || !br) continue;
          const back = be ? [me, mr, be, br] : [me, mr, br];
          const y0 = placeRows(back, { axis: "u", start: 0, length: W, outer: 1, inner: 0, level: 0 });
          if (!y0) continue;
          for (const f of fronts) for (const S of lengthsToTry([sr], lim.D - f.len - r, 3 + HALL)) {
            const v = r5(f.len + S), D = r5(v + r), ch = r5(v - HALL);
            const x = placeRows(sr, { axis: "v", start: f.len, length: S, outer: 0, inner: b, level: 0 });
            const y = placeRows(back, { axis: "u", start: 0, length: W, outer: D, inner: v, level: 0 });
            if (!x || !y) continue;
            emit({
              concept: "court", W, D, gardenSide: "right",
              cells: [...f.cells, ...x.cells, ...y.cells, hallCell("hall", 0, b, f.len, ch), cell("hall2", "hall", "Hall", 0, b, W, ch, v), cell("court1", "court", "Garden court", 0, hu, W, f.len, ch)],
              links: [...f.links, ...x.links, ...y.links, ...base, { a: "hall", b: "hall2", kind: "opening" }],
            });
          }
        }
      }
    }
  }
}

/** One room deep, with a hall along the garden side. Every room gets air from two sides. */
export function longNarrow(p: Program, lim: Limits, emit: Emit) {
  const units = privateUnits(p);
  for (const recessed of [false, true]) for (const b of widthsFor(steps(3.75, 4.8, 0.15), "living", "master", "bedroom")) {
    const w = r5(b + HALL), W = recessed ? w : r5(w + POD);
    if (W > lim.W) continue;
    const l = living(recessed ? b : w), d = dining(b), k = kitchenRows(b, recessed ? pantryOnly(p) : p, "kitchenFirst"), wc = recessed ? insideWc(p, b) : [];
    const s = stripRows([...splits(units, 1)][0]![0]!, b, "hall");
    if (!l || !d || !k || !s || !wc) continue;
    const rows = [l, d, ...k, ...wc, ...s];
    for (const D of lengthsToTry([rows], lim.D)) {
      const x = placeRows(rows, { axis: "v", start: 0, length: D, outer: 0, inner: b, level: 0 });
      if (!x) continue;
      const v = x.cells.find((c) => c.id === "living")!.v1;
      emit({ concept: "long", W, D, gardenSide: "right", ...(recessed ? frontEntry(x, b, w, v, D, "hall") : sideEntry(p, x, b, w, v, D, "hall")) });
    }
  }
}

export const POD = 1.65;

/** Narrow plots have no room for a porch at the side, so it is cut into the front corner of the house. */
export function frontEntry(x: { cells: Cell[]; links: Link[] }, b: number, w: number, livingEnd: number, D: number, hall: string, between: "door" | "opening" = "door") {
  const porchL = 1.65, foyerEnd = Math.max(r5(porchL + 2.1), livingEnd);
  return {
    cells: [...x.cells, cell("porch", "porch", "Porch", 0, b, w, 0, porchL), cell("foyer", "foyer", "Foyer", 0, b, w, porchL, foyerEnd), cell(hall, "hall", "Hall", 0, b, w, foyerEnd, D)],
    links: [...x.links, { a: OUT, b: "foyer", kind: "entrance" }, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: hall, kind: between }] as Link[],
  };
}

/** With a visitors' toilet inside the strip, the pantry beside it is the store. */
export const pantryOnly = (p: Program): Program => (p.wc ? { ...p, service: { ...p.service, store: false } } : p);

/** Visitors' toilet inside the strip, sharing its row with a kitchen store on the outside wall. */
export function insideWc(p: Program, b: number, hall = "hall"): Row[] | null {
  if (!p.wc) return [];
  const wcw = 1.5;
  const r = row([{ id: "store", type: "store", name: "Store", w: r5(b - wcw) }, { id: "vwc", type: "wc", name: "Visitors' WC", w: wcw }], [{ a: hall, b: "vwc", kind: "door" }]);
  return r && [{ ...r, pref: Math.max(r.min, 1.5), max: cap(r, 1.9, "store"), links: [...r.links, { a: "kitchen", b: "store", kind: "door" }] }];
}

/** Porch and visitors' toilet that project from the garden side into a foyer. */
export function sideEntry(p: Program, x: { cells: Cell[]; links: Link[] }, b: number, w: number, v: number, D: number, hall: string, between: "door" | "opening" = "door") {
  const porchL = 1.95, wcL = raised("wc") ? (lengthFor("wc", POD)?.min ?? 1.35) : 1.35;
  const foyerEnd = r5(v + (p.wc ? porchL + wcL : porchL + 0.3));
  const cells = [...x.cells, cell("foyer", "foyer", "Foyer", 0, b, w, v, foyerEnd), cell(hall, "hall", "Hall", 0, b, w, foyerEnd, D), cell("porch", "porch", "Porch", 0, w, r5(w + POD), v, r5(v + porchL))];
  const links: Link[] = [...x.links, { a: OUT, b: "foyer", kind: "entrance" }, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "dining", kind: "opening", optional: true }, { a: "foyer", b: hall, kind: between }];
  if (p.wc) { cells.push(cell("vwc", "wc", "Visitors' WC", 0, w, r5(w + POD), r5(v + porchL), foyerEnd)); links.push({ a: "foyer", b: "vwc", kind: "door" }); }
  return { cells, links };
}

/** Wide plots: two bedroom wings with a garden court between them. */
export function courtyardWings(p: Program, lim: Limits, emit: Emit) {
  const units = privateUnits(p);
  for (const f of widthsFor([4.5, 4.8, 5.2], "living")) for (const kw of [3.3, 3.6, 4.05]) for (const ew of [3.45, 3.75, 4.05]) {
    const e = entryRows(ew, { wc: p.wc, flats: p.flats }), k = kitchenRows(kw, p, "serviceFirst"), l = living(f), d = dining(f);
    if (!e || !k || !l || !d) continue;
    const kc = placeRows(k, { axis: "v", start: 0, length: f, outer: 0, inner: kw, level: 0 });
    if (!kc) continue;
    const mid = [d, l], lo = sumMin(mid) + kw + ew, hi = Math.min(sumMax(mid) + kw + ew, lim.W);
    for (const W of new Set([r5(Math.max(lo, 13.8)), r5((Math.max(lo, 13.8) + hi) / 2)])) {
      if (W > hi || W < lo) continue;
      const z = placeRows(mid, { axis: "u", start: kw, length: r5(W - kw - ew), outer: 0, inner: f, level: 0 });
      const ec = placeRows(e, { axis: "v", start: 0, length: f, outer: W, inner: r5(W - ew), level: 0 });
      if (!z || !ec) continue;
      const h1 = r5(f + HALL);
      for (const w of widthsFor([3.6, 3.9, 4.2], "master", "bedroom")) {
        const cl = r5(w + HALL), cr = r5(W - w - HALL);
        if (cr - cl < 2.9) continue;
        for (const [lu, ru] of splits(units, 2, [lim.D, lim.D]) as [Unit[], Unit[]][]) {
          if (!lu.length || !ru.length) continue;
          const a = stripRows(lu, w, "hall-l"), b = stripRows(ru, w, "hall-r");
          if (!a || !b) continue;
          for (const S of lengthsToTry([a, b], lim.D - h1)) {
            const D = r5(h1 + S);
            const x = placeRows(a, { axis: "v", start: h1, length: S, outer: 0, inner: w, level: 0 }), y = placeRows(b, { axis: "v", start: h1, length: S, outer: W, inner: r5(W - w), level: 0 });
            if (!x || !y) continue;
            emit({
              concept: "court", W, D, gardenSide: null,
              cells: [...kc.cells, ...z.cells, ...ec.cells, ...x.cells, ...y.cells, cell("hall", "hall", "Hall", 0, 0, W, f, h1), cell("hall-l", "hall", "Hall", 0, w, cl, h1, D), cell("hall-r", "hall", "Hall", 0, cr, r5(W - w), h1, D), cell("court1", "court", "Garden court", 0, cl, cr, h1, D)],
              links: [...kc.links, ...z.links, ...ec.links, ...x.links, ...y.links, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "hall", kind: "opening" }, { a: "dining", b: "hall", kind: "opening", optional: true }, { a: "hall", b: "hall-l", kind: "door" }, { a: "hall", b: "hall-r", kind: "door" }, { a: "hall", b: OUT, kind: "sliding", optional: true }],
            });
          }
        }
      }
    }
  }
}

/** For wide plots: living rooms face the road, bedrooms face the back garden, hall between. */
export function wideFront(p: Program, lim: Limits, emit: Emit, slim = false) {
  const units = privateUnits(p);
  // `slim` is for land about 60 ft deep, where the usual sizes miss by a hand.
  for (const f of widthsFor(slim ? [4, 4.15, 4.3, 4.45] : steps(4.5, 5.4, 0.3), "living")) for (const r of widthsFor(slim ? [3.15, 3.3, 3.45, 3.6] : steps(3.6, 4.2, 0.3), "master", "bedroom")) {
    const D = r5(f + HALL + r);
    if (D > lim.D) continue;
    for (const ew of p.flats ? [stairFront(), stairFront() + 0.5] : [3.3, 3.6, 3.9]) for (const kw of [3, 3.3, 3.6]) {
      const e = entryRows(ew, { wc: p.wc, flats: p.flats }), k = kitchenRows(kw, p, "serviceFirst");
      if (!e || !k) continue;
      const ec = placeRows(e, { axis: "v", start: 0, length: f, outer: 1, inner: 0, level: 0 });
      const kc = placeRows(k, { axis: "v", start: 0, length: f, outer: 0, inner: kw, level: 0 });
      const lr = living(f), dr = dining(f);
      if (!ec || !kc || !lr || !dr) continue;
      for (const [fu, bu] of splits(units, 2, [6.4, lim.W]) as [Unit[], Unit[]][]) {
        if (fu.length > 1 || (fu[0] && (fu[0].type === "bath" || fu[0].type === "master"))) continue;
        const br = stripRows(bu, r, "hall"), fr = stripRows(fu, f, "hall", { cornerAtStart: true });
        if (!br || !fr) continue;
        const front = [dr, lr];
        const fixed = kw + ew;
        const lo = Math.max(sumMin(front) + sumMin(fr) + fixed, sumMin(br)), hi = Math.min(sumMax(front) + sumMax(fr) + fixed, sumMax(br), lim.W);
        for (const W of new Set([lo, r5((lo + hi) / 2), hi].map(r5))) {
          if (W < lo - 1e-6 || W > hi + 1e-6) continue;
          const y = placeRows(br, { axis: "u", start: 0, length: W, outer: D, inner: r5(f + HALL), level: 0 });
          if (!y) continue;
          const all = [...front, { min: ew, pref: ew, max: ew, cells: [], links: [] } as Row, ...fr];
          const z = placeRows(all, { axis: "u", start: kw, length: r5(W - kw), outer: 0, inner: f, level: 0 });
          if (!z) continue;
          const eu = z.cells.find((c) => c.id === "living")!.u1;
          const ee = placeRows(e, { axis: "v", start: 0, length: f, outer: fr.length ? r5(eu + ew) : W, inner: eu, level: 0 });
          if (!ee) continue;
          emit({
            concept: "wide", W, D, gardenSide: null,
            cells: [...kc.cells, ...z.cells, ...ee.cells, ...y.cells, cell("hall", "hall", "Hall", 0, 0, W, f, r5(f + HALL))],
            links: [...kc.links, ...z.links, ...ee.links, ...y.links, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "hall", kind: "door" }, { a: "dining", b: "hall", kind: "opening", optional: true }],
          });
        }
      }
    }
  }
}

/** For shallow plots: lounge, entry and a bedroom in front, dining and kitchen straight behind, and a short hall between the bedrooms. */
export function compact(p: Program, lim: Limits, emit: Emit, tight = false) {
  const units = privateUnits(p);
  const fs = tight ? steps(3.9, 4.6, 0.05) : [3.9, 4.1, 4.3, 4.5, 4.8], rs = tight ? steps(3.05, 3.8, 0.05) : [3.15, 3.3, 3.45, 3.6, 3.9];
  for (const f of widthsFor(fs, "living", "master", "bedroom")) for (const r of widthsFor(rs, "master", "bedroom")) {
    if (tight && r5(f + HALL + r) < lim.D - 0.049 && r < 3.8) continue; // use all the depth there is
    const v1 = r5(f + HALL), D = r5(v1 + r);
    if (D > lim.D) continue;
    const l = living(f), d = dining(r5(D - f)), k = kitchenRows(r, p, "kitchenFirst");
    if (!l || !d || !k) continue;
    for (const [fu, bu] of splits(units, 2, [lim.W - 7, lim.W - 6]) as [Unit[], Unit[]][]) {
      const fr = stripRows(fu, f, "hall", { cornerAtStart: true }), br = stripRows(bu, r, "hall");
      if (!fr || !br || !(fu.length || bu.length)) continue;
      const rear = [...k, ...br];
      for (const ew of p.flats ? [stairFront()] : tight ? [2.8, 2.9, 3] : [3, 3.3, 3.75]) {
        const e = entryRows(ew, { wc: p.wc, flats: p.flats });
        if (!e) continue;
        const front = [l, { min: ew, pref: ew, max: ew, cells: [], links: [] } as Row, ...fr];
        for (const dw of tight ? [2.95, 3.15, 3.3, 3.6, 4, 4.3, 4.6] : [2.95, 3.3, 3.6, 4]) {
          if (dw < d.min || dw > d.max) continue;
          const lo = Math.max(sumMin(front), sumMin(rear) + dw), hi = Math.min(sumMax(front), sumMax(rear) + dw, lim.W);
          for (const W of new Set([lo, (lo + hi) / 2, hi].map(r5))) {
            if (W < lo - 1e-6 || W > hi + 1e-6) continue;
            const x = placeRows(front, { axis: "u", start: 0, length: W, outer: 0, inner: f, level: 0 });
            const y = placeRows(rear, { axis: "u", start: dw, length: r5(W - dw), outer: D, inner: v1, level: 0 });
            if (!x || !y) continue;
            const lw = x.cells.find((c) => c.id === "living")!.u1, en = placeRows(e, { axis: "v", start: 0, length: f, outer: r5(lw + ew), inner: lw, level: 0 });
            if (!en || lw < dw) continue;
            emit({
              concept: "compact", W, D, gardenSide: null,
              cells: [...x.cells, ...en.cells, ...y.cells, cell("dining", "dining", "Dining", 0, 0, dw, f, D), cell("hall", "hall", "Hall", 0, dw, W, f, v1)],
              links: [...x.links, ...en.links, ...y.links, ...d.links, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "hall", kind: "door" }, { a: "dining", b: "hall", kind: "door", optional: true }],
            });
          }
        }
      }
    }
  }
}

/** For plots about 45 ft wide: the master bedroom is too wide to stand beside the hall, so it closes the back of the house. */
export function backSuite(p: Program, lim: Limits, emit: Emit) {
  const master = p.beds[0]!, rest = privateUnits(p).filter((u) => u !== master);
  if (!master.ens || !rest.length) return;
  for (const L of widthsFor(steps(3.05, 3.65, 0.1), "bedroom")) for (const R of widthsFor(steps(3.05, 3.65, 0.1), "bedroom")) {
    const lw = r5(L + HALL), W = r5(lw + R);
    if (W > lim.W) continue;
    const l = living(lw), d = dining(lw), e = entryRows(R, { wc: p.wc }), k = kitchenRows(R, p, "kitchenFirst");
    if (!l || !d || !e || !k) continue;
    for (const [lu, ru] of splits(rest, 2, [lim.D - 10, lim.D - 10]) as [Unit[], Unit[]][]) {
      const lr = stripRows(lu, L, "hall"), rr = stripRows(ru, R, "hall");
      if (!lr || !rr || !lu.length) continue;
      const left = [l, d, ...lr], right = [...e, ...k, ...rr];
      for (const r of widthsFor([3.4, 3.6, 3.9, 4.2], "master")) {
        // Which bathroom and dressing room widths suit this depth. Often none, so ask before drawing the rest.
        const suites = [1.7, 1.95, 2.2].flatMap((ew) => [0, 1.5, 1.8].map((dw) => ({ ew, dw, mw: r5(W - ew - dw) }))).filter(({ ew, mw }) => {
          const m = lengthFor("master", mw), b = lengthFor("bath", ew);
          return m && b && r >= m.min && r <= m.max && r >= b.min && r <= b.max && ew + mw >= lw;
        });
        if (suites.length) for (const T of lengthsToTry([left, right], lim.D - r)) {
        const x = placeRows([l, d], { axis: "v", start: 0, length: r5(T - sumPrefIn(lr, T - sumMin([l, d]))), outer: 0, inner: lw, level: 0 });
        if (!x) continue;
        const din = x.cells.find((c) => c.id === "dining")!, hall = din.v1;
        const x2 = placeRows(lr, { axis: "v", start: hall, length: r5(T - hall), outer: 0, inner: L, level: 0 }), y = placeRows(right, { axis: "v", start: 0, length: T, outer: W, inner: lw, level: 0 });
        if (!x2 || !y) continue;
        const kit = y.cells.find((c) => c.id === "kitchen")!;
        if (Math.min(din.v1, kit.v1) - Math.max(din.v0, kit.v0) < 1.15) continue;
        // Rooms on the entry side must reach the hall, not only the dining.
        if (ru.some((u) => { const c = y.cells.find((q) => q.id === u.id)!; return c.v1 - Math.max(c.v0, hall) < 1.15; })) continue;
        for (const { ew, dw, mw } of suites) {
          const D = r5(T + r);
          const cells = [...x.cells, ...x2.cells, ...y.cells, hallCell("hall", 0, L, hall, T),
            { ...cell("bed1-bath", "bath", "En-suite", 0, 0, ew, T, D), servesRoom: "bed1" }, cell("bed1", "master", "Master bedroom", 0, ew, r5(ew + mw), T, D)];
          const links: Link[] = [...x.links, ...x2.links, ...y.links, { a: "foyer", b: "living", kind: "opening" }, { a: "dining", b: "hall", kind: "door" }, { a: "hall", b: "bed1", kind: "door" }, { a: "bed1", b: "bed1-bath", kind: "door" }];
          if (dw) { cells.push({ ...cell("bed1-ward", "wardrobe", "Dressing", 0, r5(ew + mw), W, T, D), servesRoom: "bed1" }); links.push({ a: "bed1", b: "bed1-ward", kind: "door" }); }
          emit({ concept: "suite", W, D, gardenSide: null, cells, links });
        }
        }
      }
    }
  }
}
/** The comfortable length of a strip, or as much of it as there is. */
const sumPrefIn = (rows: Row[], room: number) => Math.max(sumMin(rows), Math.min(sumPref(rows), Math.floor(room * 20 + 1e-6) / 20));

/** For land that is wide but only about 50 ft deep: one room deep along the road, with the hall behind the bedrooms. */
export function alongRoad(p: Program, lim: Limits, emit: Emit) {
  const strip = [...splits(privateUnits(p), 1)][0]?.[0], porch = 1.65, pod = p.wc ? 1.65 : 0, fw = 1.65, ew = r5(fw + pod);
  if (!strip) return;
  for (const b of widthsFor([4.6, 4.4, 4.2], "master", "bedroom")) {
    const D = r5(b + HALL), l = living(D), beds = stripRows(strip, b, "hall"), wc = p.wc ? lengthFor("wc", pod) : null, wcL = r5(b - porch);
    if (D > lim.D || !l || !beds?.length || (p.wc && (!wc || wcL < wc.min || wcL > wc.max))) continue;
    for (const day of dayColumns(p, D)) {
      const rows = [l, { min: ew, pref: ew, max: ew, cells: [], links: [] } as Row, ...beds];
      for (const L of lengthsToTry([rows], r5(lim.W - day.w))) {
        const x = placeRows(rows, { axis: "u", start: day.w, length: L, outer: 0, inner: b, level: 0 });
        if (!x) continue;
        const W = r5(day.w + L), lr = x.cells.find((c) => c.id === "living")!, u0 = lr.u1, u1 = r5(u0 + fw), u2 = r5(u0 + ew);
        lr.v1 = D; // the lounge runs the full depth of the house
        const cells = [...day.cells, ...x.cells, cell("porch", "porch", "Porch", 0, u0, u2, 0, porch), cell("foyer", "foyer", "Foyer", 0, u0, u1, porch, D), cell("hall", "hall", "Hall", 0, u1, W, b, D)];
        const links: Link[] = [...day.links, ...x.links, { a: OUT, b: "foyer", kind: "entrance" }, { a: "foyer", b: "living", kind: "opening" }, { a: "foyer", b: "hall", kind: "door" }];
        if (p.wc) { cells.push(cell("vwc", "wc", "Visitors' WC", 0, u1, u2, porch, b)); links.push({ a: "foyer", b: "vwc", kind: "door" }); }
        // The last bedroom can take the full depth, so the hall ends at its door instead of running past it.
        const last = x.cells.reduce((a, c) => (c.u1 > a.u1 ? c : a)), deep = isBed(last.type) ? lengthFor(last.type, D) : null, w = r5(last.u1 - last.u0);
        if (deep && w >= deep.min && w <= deep.max) emit({ concept: "road", W, D, gardenSide: null, cells: cells.map((c) => (c === last ? { ...c, v1: D } : c.id === "hall" ? { ...c, u1: last.u0 } : c)), links });
        else emit({ concept: "road", W, D, gardenSide: null, cells, links });
      }
    }
  }
}

/** Kitchen and dining at one end of a house that is one room deep: side by side, or the kitchen behind the dining to save length. */
function* dayColumns(p: Program, D: number): Generator<{ w: number; cells: Cell[]; links: Link[] }> {
  const d = dining(D);
  for (const kw of [3, 3.3, 3.6]) {
    const k = kitchenRows(kw, p, "serviceFirst"), a = k && placeRows(k, { axis: "v", start: 0, length: D, outer: 0, inner: kw, level: 0 });
    if (!a || !d) continue;
    for (const dw of [d.min, d.pref]) {
      const c = placeRows([d], { axis: "u", start: kw, length: dw, outer: 0, inner: D, level: 0 });
      if (c) yield { w: r5(kw + dw), cells: [...a.cells, ...c.cells], links: [...a.links, ...c.links] };
    }
  }
  for (const kd of [2.85, 3]) for (const w of [3.8, 4.05, 4.3, 4.8, 5.3, 5.6]) {
    const v = r5(D - kd), k = kitchenRows(kd, p, "serviceFirst"), f = dining(v);
    if (!k || !f || w < f.min || w > f.max) continue;
    const a = placeRows(k, { axis: "u", start: 0, length: w, outer: D, inner: v, level: 0 }), c = placeRows([f], { axis: "u", start: 0, length: w, outer: 0, inner: v, level: 0 });
    if (a && c) yield { w, cells: [...a.cells, ...c.cells], links: [...a.links, ...c.links] };
  }
}
