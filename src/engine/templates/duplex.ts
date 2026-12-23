/** Duplex templates: two storeys, one family, with the stair in the same place on both floors. */
import { HALL, sizeCost, STAIR_MIN_RUN, STAIR_W } from "../rooms";
import { orderUnits, sharedBath, splits, type Program } from "../program";
import {
  cell, ensuiteRow, entryRows, fixedRow, lengthsToTry, placeRows, row, stripRows, sumMax, sumMin,
  type Cell, type Link, type Row, type Unit,
} from "../strips";
import { frontEntry, insideWc, kitchenRows, pantryOnly, POD, sideEntry, sideKitchenRows, steps, type Emit, type Limits } from "./bungalow";

const r5 = (n: number) => Math.round(n * 20) / 20;

interface FloorSplit { ground: Unit[]; upper: Unit[]; guest: boolean }

/** Decide what goes downstairs. A downstairs en-suite room suits guests and elderly parents. */
function* floorSplits(p: Program): Generator<FloorSplit> {
  const flexible = p.extras.filter((u) => u.type !== "lounge");
  const lounge = p.extras.filter((u) => u.type === "lounge");
  for (const guest of [false, true]) {
    if (guest && (p.beds.length < 3 || !p.beds[1]!.ens)) continue;
    const down: Unit[] = guest ? [{ ...p.beds[1]!, name: "Guest bedroom" }] : [];
    const up = guest ? p.beds.filter((_, i) => i !== 1) : p.beds;
    const plain = up.filter((b) => !b.ens).length;
    const baths = plain ? [sharedBath(0, 1), ...(plain > 3 ? [sharedBath(1, 1)] : [])] : [];
    for (let k = 0; k < 2 ** flexible.length; k++) {
      yield {
        guest,
        ground: [...flexible.filter((_, i) => !(k & (1 << i))), ...down],
        upper: [...up, ...baths, ...lounge, ...flexible.filter((_, i) => k & (1 << i))],
      };
    }
  }
}

const filler = (): Unit => ({ id: "lounge", type: "lounge", name: "Upstairs lounge" });

/** Split units over slots. One empty slot may become an upstairs lounge. */
function* slotted(units: Unit[], n: number, fill = true): Generator<Unit[][]> {
  const hasLounge = units.some((u) => u.type === "lounge");
  for (const s of splits(units, n)) {
    const empty = s.filter((x) => !x.length).length;
    if (!empty) yield s;
    else if (fill && empty === 1 && !hasLounge) yield s.map((x) => (x.length ? x : [filler()]));
  }
}

const living = (w: number) => row([{ id: "living", type: "living", name: "Living room", w }]);
const dining = (w: number, links: Link[]) => row([{ id: "dining", type: "dining", name: "Dining", w }], links);
const liveDine: Link[] = [{ a: "living", b: "dining", kind: "opening" }];
const stairRow = (id: string, w: number, link: string): Row => fixedRow([{ id, type: "stair", name: "Stairs", w }], STAIR_W, [{ a: link, b: id, kind: "opening" }]);
const at = (cells: Cell[], id: string) => cells.find((c) => c.id === id)!;

/** Lounge down one side; entry, stair and kitchen down the other; bedrooms off a central hall upstairs. */
export function spine(p: Program, lim: Limits, emit: Emit) {
  for (const a of steps(3.6, 4.5, 0.3)) for (const b of steps(3.6, 4.5, 0.3)) {
    const lw = r5(a + HALL), W = r5(lw + b);
    if (W > lim.W) continue;
    const e = entryRows(b, { wc: p.wc }), l = living(lw), d = dining(lw, liveDine), k = kitchenRows(b, p, "kitchenFirst");
    if (!e || !l || !d || !k) continue;
    for (const fs of floorSplits(p)) {
      // Study or prayer room may sit between the foyer and the stair, off the living room.
      const flex = fs.ground.filter((u) => u.type !== "bedroom");
      const options: { front: Unit[]; back: Unit[] }[] = [{ front: [], back: fs.ground }];
      if (flex.length) options.push({ front: [flex[0]!], back: fs.ground.filter((u) => u !== flex[0]) });
      for (const o of options) {
        const fr = o.front.length ? row([{ id: o.front[0]!.id, type: o.front[0]!.type, name: o.front[0]!.name, w: b }], [{ a: "living", b: o.front[0]!.id, kind: "door" }]) : null;
        if (o.front.length && !fr) continue;
        const back = stripRows(orderUnits(o.back), a, "hall");
        if (!back) continue;
        const gFront = fr ? [...e, fr] : e, gLeft = [l, d];
        for (const [ul, uf, ub] of slotted(fs.upper, 3) as Generator<[Unit[], Unit[], Unit[]]>) {
          const L = stripRows(ul, a, "hall-up", { cornerAtStart: true }), F = stripRows(uf, b, "hall-up"), B = stripRows(ub, b, "hall-up");
          if (!L || !F || !B) continue;
          for (const s0 of lengthsToTry([gFront, F], lim.D - STAIR_W - 2.6)) for (const t of lengthsToTry([k, B], lim.D - STAIR_W - s0)) {
            const D = r5(s0 + STAIR_W + t), s1 = r5(s0 + STAIR_W);
            if (D < sumMin(L) - 1e-6 || D > sumMax(L) + 1e-6) continue;
            // Lounge and dining take what the downstairs back rooms leave.
            const backLens = back.length ? lengthsToTry([back], D - sumMin(gLeft)) : [0];
            for (const bl of backLens) {
              const g1 = placeRows(gLeft, { axis: "v", start: 0, length: r5(D - bl), outer: 0, inner: lw, level: 0 });
              const g2 = placeRows(back, { axis: "v", start: r5(D - bl), length: bl, outer: 0, inner: a, level: 0 });
              const g3 = placeRows(gFront, { axis: "v", start: 0, length: s0, outer: W, inner: lw, level: 0 });
              const g4 = placeRows(k, { axis: "v", start: s1, length: t, outer: W, inner: lw, level: 0 });
              const u1 = placeRows(L, { axis: "v", start: 0, length: D, outer: 0, inner: a, level: 1 });
              const u2 = placeRows(F, { axis: "v", start: 0, length: s0, outer: W, inner: lw, level: 1 });
              const u3 = placeRows(B, { axis: "v", start: s1, length: t, outer: W, inner: lw, level: 1 });
              if (!g1 || !g2 || !g3 || !g4 || !u1 || !u2 || !u3) continue;
              const din = at(g1.cells, "dining"), kit = at(g4.cells, "kitchen"), liv = at(g1.cells, "living");
              if (Math.min(din.v1, kit.v1) - Math.max(din.v0, kit.v0) < 1.15) continue;
              const inLiving = Math.min(liv.v1, s1) - Math.max(liv.v0, s0);
              const inDining = Math.min(din.v1, s1) - Math.max(din.v0, s0);
              const cells = [...g1.cells, ...g2.cells, ...g3.cells, ...g4.cells, ...u1.cells, ...u2.cells, ...u3.cells,
                cell("stair", "stair", "Stairs", 0, lw, W, s0, s1), cell("stair-up", "stair", "Stairs", 1, lw, W, s0, s1), cell("hall-up", "hall", "Hall", 1, a, lw, 0, D)];
              const links: Link[] = [...g1.links, ...g2.links, ...g3.links, ...g4.links, ...u1.links, ...u2.links, ...u3.links,
                { a: "foyer", b: "living", kind: "opening" }, { a: inLiving > inDining ? "living" : "dining", b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" }];
              if (bl) { cells.push(cell("hall", "hall", "Lobby", 0, a, lw, r5(D - bl), D)); links.push({ a: "dining", b: "hall", kind: "door" }); }
              emit({ concept: "spine", W, D, gardenSide: null, cells, links, stair: { id: "stair", entry: "left" } });
            }
          }
        }
      }
    }
  }
}

/** The upstairs wing may stop short of the downstairs one, leaving the kitchen under its own roof. */
function wingLengths(ground: Row[], upper: Row[], limit: number): [number, number][] {
  const level = lengthsToTry([ground, upper], limit);
  if (level.length) return level.map((x) => [x, x]);
  const g = lengthsToTry([ground], limit), out: [number, number][] = [];
  for (const t of g) for (const u of lengthsToTry([upper], t - 1.2)) out.push([t, u]);
  return out;
}

/** L-shaped house around a garden court. Dining and kitchen look onto the court. */
export function courtDuplex(p: Program, lim: Limits, emit: Emit) {
  for (const b of steps(3.6, 4.2, 0.3)) for (const k of steps(3.45, 4.5, 0.35)) {
    const bc = r5(b + HALL), W = r5(bc + k);
    if (W > lim.W) continue;
    const e = entryRows(b, { wc: p.wc }), l = living(r5(W - b));
    if (!e || !l) continue;
    for (const fs of floorSplits(p)) {
      const units = orderUnits(fs.ground);
      const wingHall = units.length > 0;
      const d = dining(bc, liveDine), kr = wingHall ? kitchenRows(b, p, "kitchenFirst") : sideKitchenRows(bc, p), gu = stripRows(units, b, "hall");
      if (!d || !kr || !gu) continue;
      if (wingHall) kr[0] = { ...kr[0]!, links: [{ a: "hall", b: "kitchen", kind: "door" }, ...kr[0]!.links] };
      const gWing = [d, ...kr, ...gu];
      for (const [uf, um, uw] of slotted(fs.upper, 3) as Generator<[Unit[], Unit[], Unit[]]>) {
        const F = stripRows(uf, b, "hall-up"), M = stripRows(um, k, "hall-up", { cornerAtStart: true }), X = stripRows(uw, b, "hall-up");
        if (!F || !M || !X) continue;
        for (const s0 of lengthsToTry([e, F], 7)) {
          const f = r5(s0 + STAIR_W);
          if (f < Math.max(l.min, sumMin(M)) - 1e-6 || f > Math.min(l.max, sumMax(M)) + 1e-6) continue;
          for (const [t, tu] of wingLengths(gWing, X, lim.D - f)) {
            const D = r5(f + t), Du = r5(f + tu);
            const g1 = placeRows([l], { axis: "v", start: 0, length: f, outer: W, inner: b, level: 0 });
            const g2 = placeRows(e, { axis: "v", start: 0, length: s0, outer: 0, inner: b, level: 0 });
            const g3 = placeRows(gWing, { axis: "v", start: f, length: t, outer: 0, inner: b, level: 0 });
            const u1 = placeRows(F, { axis: "v", start: 0, length: s0, outer: 0, inner: b, level: 1 });
            const u2 = placeRows(M, { axis: "v", start: 0, length: f, outer: W, inner: bc, level: 1 });
            const u3 = placeRows(X, { axis: "v", start: f, length: tu, outer: 0, inner: b, level: 1 });
            if (!g1 || !g2 || !g3 || !u1 || !u2 || !u3) continue;
            const cells = [...g1.cells, ...g2.cells, ...g3.cells, ...u1.cells, ...u2.cells, ...u3.cells,
              cell("stair", "stair", "Stairs", 0, 0, b, s0, f), cell("stair-up", "stair", "Stairs", 1, 0, b, s0, f),
              cell("hall-up", "hall", "Hall", 1, b, bc, 0, Du), cell("court1", "court", "Garden court", 0, bc, W, f, D)];
            const links: Link[] = [...g1.links, ...g2.links, ...g3.links, ...u1.links, ...u2.links, ...u3.links,
              { a: "foyer", b: "living", kind: "opening" }, { a: "living", b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" },
              { a: "dining", b: "out", kind: "sliding", optional: true }];
            if (wingHall) { cells.push(cell("hall", "hall", "Hall", 0, b, bc, at(g3.cells, "dining").v1, D)); links.push({ a: "dining", b: "hall", kind: "door" }); }
            emit({ concept: "court", W, D, gardenSide: "right", cells, links, stair: { id: "stair", entry: "right" } });
          }
        }
      }
    }
  }
}

/** One room deep on both floors, with a hall along the garden side. */
export function longDuplex(p: Program, lim: Limits, emit: Emit) {
  for (const recessed of [false, true]) for (const b of steps(3.75, 4.8, 0.15)) {
    const w = r5(b + HALL), W = recessed ? w : r5(w + POD);
    if (W > lim.W) continue;
    const l = living(recessed ? b : w), d = dining(b, [{ a: "hall", b: "dining", kind: "opening" }]), k = kitchenRows(b, recessed ? pantryOnly(p) : p, "kitchenFirst");
    const wc = recessed ? insideWc(p, b) : [];
    if (!l || !d || !k || !wc) continue;
    k[0] = { ...k[0]!, links: [{ a: "hall", b: "kitchen", kind: "door" }, ...k[0]!.links] };
    for (const fs of floorSplits(p)) {
      const gu = stripRows(orderUnits(fs.ground), b, "hall");
      if (!gu) continue;
      const gRows = [stairRow("stair", b, "foyer"), d, ...k, ...wc, ...gu];
      const heads = [...fs.upper.filter((u) => u.type === "master" || u.type === "bedroom" || u.type === "lounge")];
      for (const h of heads) {
        const strip = stripRows(orderUnits(fs.upper.filter((u) => u !== h)), b, "hall-up");
        if (!strip || !strip.length) continue;
        const uRows = [stairRow("stair-up", b, "hall-up"), ...strip];
        const headRows = (len: number): Row[] | null => {
          const m = row([{ id: h.id, type: h.type, name: h.name, w: len }], [{ a: "hall-up", b: h.id, kind: h.type === "lounge" ? "opening" : "door" }]);
          if (!m) return null;
          if (!h.ens) return [m];
          const x = ensuiteRow(h, len);
          return x && [x, m];
        };
        for (const len of steps(3.9, 5.4, 0.3)) {
          const hr = headRows(len);
          if (!hr || len < l.min || len > l.max) continue;
          const u0 = placeRows(hr, { axis: "u", start: 0, length: w, outer: 0, inner: len, level: 1 });
          if (!u0) continue;
          for (const t of lengthsToTry([gRows, uRows], lim.D - len)) {
            const D = r5(len + t);
            const g0 = placeRows([l], { axis: "v", start: 0, length: len, outer: 0, inner: recessed ? b : w, level: 0 });
            const g1 = placeRows(gRows, { axis: "v", start: len, length: t, outer: 0, inner: b, level: 0 });
            const u1 = placeRows(uRows, { axis: "v", start: len, length: t, outer: 0, inner: b, level: 1 });
            if (!g0 || !g1 || !u1) continue;
            const g01 = { cells: [...g0.cells, ...g1.cells], links: [...g0.links, ...g1.links] };
            const g = recessed ? frontEntry(g01, b, w, r5(len + STAIR_W), D, "hall", "opening") : sideEntry(p, g01, b, w, len, D, "hall", "opening");
            emit({
              concept: "long", W, D, gardenSide: "right", stair: { id: "stair", entry: "right" },
              cells: [...g.cells, ...u0.cells, ...u1.cells, cell("hall-up", "hall", "Hall", 1, b, w, len, D)],
              links: [...g.links, ...u0.links, ...u1.links],
            });
          }
        }
      }
    }
  }
}

/** Units along a band, trying both sides for every en-suite. */
function* bandRows(units: Unit[], cw: number, hall: string): Generator<Row[]> {
  const ens = units.filter((u) => u.ens).length;
  for (let k = 0; k < 2 ** ens; k++) {
    const rows: Row[] = [];
    let i = 0, ok = true;
    for (const u of units) {
      const m = row([{ id: u.id, type: u.type, name: u.name, w: cw }], [{ a: hall, b: u.id, kind: u.type === "lounge" ? "opening" : "door" }]);
      if (!m) { ok = false; break; }
      if (!u.ens) { rows.push(m); continue; }
      const x = ensuiteRow(u, cw);
      if (!x) { ok = false; break; }
      if (k & (1 << i++)) rows.push(x, m); else rows.push(m, x);
    }
    if (ok) yield rows;
  }
}

const SUITE = 1.7;
interface Band { rows: Row[]; stack: boolean }

/** Upstairs rooms in one band: side by side, or two corner suites with their bathrooms on the outside edge. */
function bandOptions(units: Unit[], depth: number, reach: number): Band[] {
  const out: Band[] = [];
  if (depth <= 4.81) for (const rows of bandRows(units, depth, "hall-up")) { const x = pastStair(rows, reach); if (x) out.push({ rows: x, stack: false }); }
  if (depth >= 4.75 && units.length === 2 && units.some((u) => u.ens)) {
    const rows = units.map((u) => row([{ id: u.id, type: u.type, name: u.name, w: u.ens ? r5(depth - SUITE) : depth }], [{ a: "hall-up", b: u.id, kind: u.type === "lounge" ? "opening" : "door" }]));
    const x = rows.every(Boolean) ? pastStair(rows as Row[], reach) : null;
    if (x) out.push({ rows: x, stack: true });
  }
  return out;
}

function placeBand(band: Band, units: Unit[], W: number, outer: number, inner: number): { cells: Cell[]; links: Link[] } | null {
  const c = placeRows(band.rows, { axis: "u", start: 0, length: W, outer, inner, level: 1 });
  if (!c || !band.stack) return c;
  // Rows were placed from the outer edge, but suites sit against the hall with bathrooms outside them.
  const dir = inner > outer ? 1 : -1;
  for (const u of units) if (u.ens) {
    const s = at(c.cells, u.id), wd = r5(s.u1 - s.u0), bw = r5(Math.max(1.9, wd - 1.6)), edge = r5(outer + dir * SUITE);
    if (wd - bw < 1.3) return null;
    s.v0 = Math.min(edge, inner); s.v1 = Math.max(edge, inner);
    const v0 = Math.min(outer, edge), v1 = Math.max(outer, edge);
    const [b0, b1, w0, w1] = s.u0 < 0.01 ? [s.u0, r5(s.u0 + bw), r5(s.u0 + bw), s.u1] : [r5(s.u1 - bw), s.u1, s.u0, r5(s.u1 - bw)];
    c.cells.push({ ...cell(`${u.id}-bath`, "bath", "En-suite", 1, b0, b1, v0, v1), servesRoom: u.id }, { ...cell(`${u.id}-ward`, "wardrobe", "Wardrobe", 1, w0, w1, v0, v1), servesRoom: u.id });
    c.links.push({ a: u.id, b: `${u.id}-bath`, kind: "door" }, { a: u.id, b: `${u.id}-ward`, kind: "door" });
  }
  return c;
}

/** Make the first room in a band long enough to reach the hall beyond the stair. */
function pastStair(rows: Row[], reach: number): Row[] | null {
  const i = rows[0]!.cells[0]!.type === "bath" ? 1 : 0, r = rows[i];
  if (!r) return null;
  const min = Math.max(r.min, r5(reach - (i ? rows[0]!.min : 0)));
  if (min > r.max) return null;
  return rows.map((x, k) => (k === i ? { ...r, min, pref: Math.max(r.pref, min) } : x));
}

/** Hall and stair run side to side through the middle, so air crosses the whole house. */
export function crossHall(p: Program, lim: Limits, emit: Emit) {
  const run = STAIR_MIN_RUN;
  const lounge = p.extras.some((u) => u.type === "lounge");
  // A requested family lounge can be the upstairs hall itself, with the bedrooms around it.
  for (const [h, open] of (lounge ? [[3, true], [3.3, true], [STAIR_W, false]] : [[STAIR_W, false], [2.7, false]]) as [number, boolean][]) for (const f of [3.75, 4.1, 4.45, 4.9, 5.2]) for (const r of [3.45, 3.75, 4.1, 4.85, 5.15]) {
    const v1 = r5(f + h), D = r5(v1 + r);
    if (D > lim.D) continue;
    // The left-hand rooms must reach past the stair far enough for a door.
    const reach = r5(run + 1.25);
    for (const fs of floorSplits(p)) {
      const upper = open ? fs.upper.filter((u) => u.type !== "lounge") : fs.upper;
      const bathAtEnd = upper.filter((u) => u.type === "bath");
      const uppers: { W: number; hallR: number; endBath: Unit | null; cells: Cell[]; links: Link[]; cost: number }[] = [];
      for (const endBath of bathAtEnd.length ? [bathAtEnd[0]!, null] : [null]) {
        const upUnits = upper.filter((u) => u !== endBath);
        for (const [uf, ur] of slotted(upUnits, 2, !open) as Generator<[Unit[], Unit[]]>) {
          const both = (u: Unit[], d: number) => [...bandOptions(u, d, reach), ...(u.length > 1 ? bandOptions([...u].reverse(), d, reach) : [])];
          const fronts = both(uf, f), rears = both(ur, r);
          for (const rear of rears) for (const front of fronts) {
            const lo = Math.max(8.4, sumMin(front.rows), sumMin(rear.rows)), hi = Math.min(lim.W, sumMax(front.rows), sumMax(rear.rows), 14.4);
            if (hi < lo) continue;
            for (const W of new Set([r5(lo), r5(lo + (hi - lo) * 0.4), r5(lo + (hi - lo) * 0.8), Math.floor(hi * 20 + 1e-6) / 20])) {
              const a = placeBand(front, uf, W, 0, f), c = placeBand(rear, ur, W, D, v1);
              if (!a || !c) continue;
              const hallR = endBath ? r5(W - 1.8) : W;
              const upLinks = [...a.links, ...c.links], upCells = [...a.cells, ...c.cells];
              const touches = (x: Cell) => Math.min(x.u1, hallR) - Math.max(x.u0, run) >= 1.24;
              if (![...uf, ...ur].every((u) => touches(at(upCells, u.id)))) continue;
              uppers.push({ W, hallR, endBath, cells: upCells, links: upLinks, cost: sizeCost(upCells) });
            }
          }
        }
      }
      // Upstairs and downstairs only share the outline, so pair the best few of each.
      uppers.sort((x, y) => x.cost - y.cost);
      const perWidth = new Map<number, number>();
      for (const { W, hallR, endBath, cells: upCells, links: upLinks } of uppers) {
        const used = perWidth.get(W) ?? 0;
        if (used >= 3 || perWidth.size > 12) continue;
        perWidth.set(W, used + 1);
        for (const ew of [3.3, 3.75, 4.2]) for (const kw of [3, 3.3, 3.6, 3.9]) {
          const lw = r5(W - ew);
          const l = living(f), e = entryRows(ew, { wc: p.wc }), k = kitchenRows(kw, p, "serviceFirst"), d = dining(r, [{ a: "hall", b: "dining", kind: "opening" }]);
          if (!l || !e || !k || !d || lw < Math.max(l.min, run + 1.25) || lw > l.max) continue;
          const g1 = placeRows([l], { axis: "u", start: 0, length: lw, outer: 0, inner: f, level: 0 });
          const g2 = placeRows(e, { axis: "v", start: 0, length: f, outer: W, inner: lw, level: 0 });
          const g3 = placeRows(k, { axis: "v", start: v1, length: r, outer: 0, inner: kw, level: 0 });
          if (!g1 || !g2 || !g3) continue;
          for (const gu of bandRows(orderUnits(fs.ground), r, "hall")) {
            const g4 = placeRows([d, ...gu], { axis: "u", start: kw, length: r5(W - kw), outer: D, inner: v1, level: 0 });
            if (!g4) continue;
            const din = at(g4.cells, "dining"), kit = at(g3.cells, "kitchen");
            if (Math.min(din.u1, W) - Math.max(din.u0, run) < 1.2 || kit.v1 - kit.v0 < 1.2) continue;
            const cells = [...g1.cells, ...g2.cells, ...g3.cells, ...g4.cells, ...upCells,
              cell("stair", "stair", "Stairs", 0, 0, run, f, v1), cell("stair-up", "stair", "Stairs", 1, 0, run, f, v1),
              cell("hall", "hall", "Hall", 0, run, W, f, v1), open ? cell("hall-up", "lounge", "Family lounge", 1, run, hallR, f, v1) : cell("hall-up", "hall", "Hall", 1, run, hallR, f, v1)];
            const links: Link[] = [...g1.links, ...g2.links, ...g3.links, ...g4.links, ...upLinks,
              { a: "foyer", b: "hall", kind: "opening" }, { a: "foyer", b: "living", kind: "opening", optional: true }, { a: "living", b: "hall", kind: "opening" },
              { a: "hall", b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" }];
            if (endBath) { cells.push(cell(endBath.id, "bath", endBath.name, 1, hallR, W, f, v1)); links.push({ a: "hall-up", b: endBath.id, kind: "door" }); }
            emit({ concept: "cross", W, D, gardenSide: null, cells, links, stair: { id: "stair", entry: "right" } });
          }
        }
      }
    }
  }
}
