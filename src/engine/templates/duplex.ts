/** Duplex templates: two storeys, one family, with the stair in the same place on both floors. */
import { asked, HALL, leastWidth, sizeCost, STAIR_MIN_RUN, STAIR_W, widthsFor } from "../rooms";
import { orderUnits, sharedBath, splits, type Program } from "../program";
import {
  cell, ensuiteRow, entryRows, fixedRow, lengthsToTry, placeRows, row, stripRows, sumMax, sumMin, unitRows,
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
    if (p.downstairsBedroom !== undefined && p.downstairsBedroom !== guest) continue;
    const own = p.beds[1]!.ens;
    if (guest && !own && p.beds.length < 4) continue; // two plain bedrooms upstairs still need their bathroom
    const down: Unit[] = guest ? [{ ...p.beds[1]!, name: "Guest bedroom" }, ...(own ? [] : [sharedBath(0)])] : [];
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
const FILLER = [filler()];

/** Split units over slots. One empty slot may become an upstairs lounge. */
function* slotted(units: Unit[], caps: number[], fill = true): Generator<Unit[][]> {
  const hasLounge = units.some((u) => u.type === "lounge");
  for (const s of splits(units, caps.length, caps)) {
    const empty = s.filter((x) => !x.length).length;
    if (!empty) yield s;
    else if (fill && empty === 1 && !hasLounge) yield s.map((x) => (x.length ? x : FILLER));
  }
}

const living = (w: number) => row([{ id: "living", type: "living", name: "Living room", w }]);
const dining = (w: number, links: Link[]) => row([{ id: "dining", type: "dining", name: "Dining", w }], links);
const liveDine: Link[] = [{ a: "living", b: "dining", kind: "opening" }];
const stairRow = (id: string, w: number, link: string): Row => fixedRow([{ id, type: "stair", name: "Stairs", w }], STAIR_W, [{ a: link, b: id, kind: "opening" }]);
/** Upstairs the hall sits over part of this room, so the strip beside it can be that much slimmer. */
const besideHall = (t: "living") => (asked(t) ? [r5(leastWidth(t) - HALL), r5(leastWidth(t) - HALL + 0.3)].filter((n) => n >= 3.05) : []);
const at = (cells: Cell[], id: string) => cells.find((c) => c.id === id)!;

/** Lounge down one side; entry, stair and kitchen down the other; bedrooms off a central hall upstairs. */
export function spine(p: Program, lim: Limits, emit: Emit) {
  for (const a of widthsFor([...steps(3.6, 4.5, 0.3), ...besideHall("living")], "master", "bedroom")) for (const b of widthsFor(steps(3.6, 4.5, 0.3), "master", "bedroom")) {
    const lw = r5(a + HALL), W = r5(lw + b);
    if (W > lim.W) continue;
    const e = entryRows(b, { wc: p.wc }), l = living(lw), d = dining(lw, liveDine), k = kitchenRows(b, p, "kitchenFirst");
    if (!e || !l || !d || !k) continue;
    // Upstairs strips repeat too: the same rooms at the same length.
    type Placed = ReturnType<typeof placeRows>;
    const left = new Map<Unit[], Map<number, Placed>>(), front = new Map<Unit[], Map<number, Placed>>(), rear = new Map<Unit[], Map<number, Placed>>();
    const once = (memo: Map<Unit[], Map<number, Placed>>, units: Unit[], key: number, place: () => Placed): Placed => {
      let own = memo.get(units);
      if (!own) memo.set(units, (own = new Map()));
      let x = own.get(key);
      if (x === undefined) own.set(key, (x = place()));
      return x;
    };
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
        // The same few ground floors come back under every upstairs, so each is drawn once. Null when the dining does not meet the kitchen.
        type Ground = { cells: Cell[]; links: Link[]; stairFrom: string };
        const drawn = new Map<number, Ground | null>();
        const groundFloor = (s0: number, t: number, bl: number): Ground | null => {
          const key = (Math.round(s0 * 20) * 1000 + Math.round(t * 20)) * 1000 + Math.round(bl * 20), had = drawn.get(key);
          if (had !== undefined) return had;
          const g = drawGround(s0, t, bl);
          drawn.set(key, g);
          return g;
        };
        const drawGround = (s0: number, t: number, bl: number): Ground | null => {
          const D = r5(s0 + STAIR_W + t), s1 = r5(s0 + STAIR_W);
          const g1 = placeRows(gLeft, { axis: "v", start: 0, length: r5(D - bl), outer: 0, inner: lw, level: 0 });
          const g2 = placeRows(back, { axis: "v", start: r5(D - bl), length: bl, outer: 0, inner: a, level: 0 });
          const g3 = placeRows(gFront, { axis: "v", start: 0, length: s0, outer: W, inner: lw, level: 0 });
          const g4 = placeRows(k, { axis: "v", start: s1, length: t, outer: W, inner: lw, level: 0 });
          if (!g1 || !g2 || !g3 || !g4) return null;
          const din = at(g1.cells, "dining"), kit = at(g4.cells, "kitchen"), liv = at(g1.cells, "living");
          if (Math.min(din.v1, kit.v1) - Math.max(din.v0, kit.v0) < 1.15) return null;
          const inLiving = Math.min(liv.v1, s1) - Math.max(liv.v0, s0);
          const inDining = Math.min(din.v1, s1) - Math.max(din.v0, s0);
          return { cells: [...g1.cells, ...g2.cells, ...g3.cells, ...g4.cells], links: [...g1.links, ...g2.links, ...g3.links, ...g4.links], stairFrom: inLiving > inDining ? "living" : "dining" };
        };
        for (const [ul, uf, ub] of slotted(fs.upper, [lim.D, lim.D - STAIR_W - 2.6, lim.D - STAIR_W]) as Generator<[Unit[], Unit[], Unit[]]>) {
          const L = stripRows(ul, a, "hall-up", { cornerAtStart: true }), F = stripRows(uf, b, "hall-up"), B = stripRows(ub, b, "hall-up");
          if (!L || !F || !B) continue;
          for (const s0 of lengthsToTry([gFront, F], lim.D - STAIR_W - 2.6)) for (const t of lengthsToTry([k, B], lim.D - STAIR_W - s0)) {
            const D = r5(s0 + STAIR_W + t), s1 = r5(s0 + STAIR_W);
            if (D < sumMin(L) - 1e-6 || D > sumMax(L) + 1e-6) continue;
            // Lounge and dining take what the downstairs back rooms leave.
            const backLens = back.length ? lengthsToTry([back], D - sumMin(gLeft)) : [0];
            for (const bl of backLens) {
              const g = groundFloor(s0, t, bl);
              if (!g) continue;
              // Upstairs comes last: most ground floors have failed by now.
              const u1 = once(left, ul, Math.round(D * 20), () => placeRows(L, { axis: "v", start: 0, length: D, outer: 0, inner: a, level: 1 }));
              const u2 = u1 && once(front, uf, Math.round(s0 * 20), () => placeRows(F, { axis: "v", start: 0, length: s0, outer: W, inner: lw, level: 1 }));
              const u3 = u2 && once(rear, ub, Math.round(s0 * 20) * 1000 + Math.round(t * 20), () => placeRows(B, { axis: "v", start: s1, length: t, outer: W, inner: lw, level: 1 }));
              if (!u1 || !u2 || !u3) continue;
              const cells = [...g.cells, ...u1.cells, ...u2.cells, ...u3.cells,
                cell("stair", "stair", "Stairs", 0, lw, W, s0, s1), cell("stair-up", "stair", "Stairs", 1, lw, W, s0, s1), cell("hall-up", "hall", "Hall", 1, a, lw, 0, D)];
              const links: Link[] = [...g.links, ...u1.links, ...u2.links, ...u3.links,
                { a: "foyer", b: "living", kind: "opening" }, { a: g.stairFrom, b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" }];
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
  for (const b of widthsFor(steps(3.6, 4.2, 0.3), "master", "bedroom")) for (const k of widthsFor([...steps(3.45, 4.5, 0.35), ...besideHall("living")], "master", "bedroom")) {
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
      for (const [uf, um, uw] of slotted(fs.upper, [7, 7 + STAIR_W, lim.D - STAIR_W]) as Generator<[Unit[], Unit[], Unit[]]>) {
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
  for (const recessed of [false, true]) for (const b of widthsFor(steps(3.75, 4.8, 0.15), "living", "master", "bedroom")) {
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
        for (const len of widthsFor(steps(3.9, 5.4, 0.3), "living", "master")) {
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

/** Ground floors for a short, wide house. The entry stands in front of the stair, and the lounge beside both. */
function* shortGround(p: Program, fs: FloorSplit, W: number, f: number, v1: number, D: number): Generator<{ cells: Cell[]; links: Link[] }> {
  const run = STAIR_MIN_RUN, r = r5(D - v1), bed = fs.ground.find((u) => u.type === "bedroom"), bath = fs.ground.find((u) => u.type === "bath");
  const flex = fs.ground.filter((u) => u !== bed && u !== bath);
  const e = entryRows(run, { wc: p.wc }), k = kitchenRows(r, p, "serviceFirst"), d = dining(r, liveDine), l = living(v1);
  // A study or prayer room stands at the back corner and opens off the lounge.
  const extra = flex.map((u) => row([{ id: u.id, type: u.type, name: u.name, w: r }], [{ a: "living", b: u.id, kind: "door" }]));
  if (!e || !k || !d || !l || extra.some((x) => !x)) return;
  const en = placeRows(e, { axis: "v", start: 0, length: f, outer: 0, inner: run, level: 0 });
  if (!en) return;
  for (const gw of bed ? [3.3, 3.6, 3.9, 4.2] : [0]) for (const bl of bed ? [3.2, 3.5, 3.8] : [0]) {
    const lw = r5(W - gw);
    if (lw - run < l.min - 1e-6 || lw - run > l.max + 1e-6) continue;
    const cells: Cell[] = [], links: Link[] = [];
    if (bed) {
      // Guest room in the front corner. A small lobby keeps its door, and its bathroom, off the lounge.
      const m = row([{ id: bed.id, type: bed.type, name: bed.name, w: gw }]), b = row([{ id: "b", type: "bath", name: "", w: r5(gw - HALL) }]), rest = r5(v1 - bl);
      if (!m || !b || bl < m.min || bl > m.max || rest < b.min || rest > b.max) continue;
      const own = !!bed.ens, bathId = own ? `${bed.id}-bath` : bath!.id;
      cells.push(cell(bed.id, bed.type, bed.name, 0, lw, W, 0, bl), cell("hall", "hall", "Lobby", 0, lw, r5(lw + HALL), bl, v1),
        { ...cell(bathId, "bath", own ? "En-suite" : bath!.name, 0, r5(lw + HALL), W, bl, v1), ...(own ? { servesRoom: bed.id } : {}) });
      links.push({ a: "living", b: "hall", kind: "door" }, { a: "hall", b: bed.id, kind: "door" }, { a: own ? bed.id : "hall", b: bathId, kind: "door" });
    }
    const rear = [...k, d, ...(extra as Row[])], y = placeRows(rear, { axis: "u", start: 0, length: W, outer: D, inner: v1, level: 0 });
    if (!y) continue;
    const din = at(y.cells, "dining");
    if (Math.min(din.u1, lw) - Math.max(din.u0, run) < 1.2 || flex.some((u) => lw - at(y.cells, u.id).u0 < 1.2)) continue;
    yield { cells: [...en.cells, cell("living", "living", "Living room", 0, run, lw, 0, v1), ...y.cells, ...cells], links: [...en.links, ...y.links, ...links, { a: "foyer", b: "living", kind: "opening" }] };
  }
}

/** Hall and stair run side to side through the middle, so air crosses the whole house. */
export const crossHall = (p: Program, lim: Limits, emit: Emit) => cross(p, lim, emit, false);
/** The same upstairs in less depth: downstairs the lounge runs back to the stair, with dining and kitchen across the back. For plots about 60 ft deep. */
export const shortWide = (p: Program, lim: Limits, emit: Emit) => cross(p, lim, emit, true);

function cross(p: Program, lim: Limits, emit: Emit, short: boolean) {
  const run = STAIR_MIN_RUN;
  // The left-hand rooms must reach past the stair far enough for a door.
  const reach = r5(run + 1.25);
  const top = Math.floor(Math.min(lim.W, 14.4) * 20 + 1e-6) / 20, widths: number[] = [];
  for (let w = 8.4; w < top - 0.1; w = r5(w + 0.3)) widths.push(w);
  if (top >= 8.4) widths.push(top);
  type Placed = { cells: Cell[]; links: Link[]; cost: number };
  const cache = new Map<string, Placed[][]>();
  /** The best two ways to fill one upstairs band, for every house width. Rows run from the outside wall to the hall. */
  const bands = (units: Unit[], depth: number, front: boolean, endBath: boolean): Placed[][] => {
    const key = `${depth}${front}${endBath}${units.map((u) => u.id + (u.name === "Upstairs lounge" ? "*" : "")).join()}`;
    const had = cache.get(key);
    if (had) return had;
    const opts = [...bandOptions(units, depth, reach), ...(units.length > 1 ? bandOptions([...units].reverse(), depth, reach) : [])];
    const out = widths.map((W) => {
      const hallR = endBath ? W - 1.8 : W, list: Placed[] = [];
      for (const o of opts) {
        if (W < sumMin(o.rows) - 1e-6 || W > sumMax(o.rows) + 1e-6) continue;
        const b = placeBand(o, units, W, front ? 0 : depth, front ? depth : 0);
        if (!b || !units.every((u) => { const x = at(b.cells, u.id); return Math.min(x.u1, hallR) - Math.max(x.u0, run) >= 1.24; })) continue;
        list.push({ ...b, cost: sizeCost(b.cells) });
      }
      return list.sort((x, y) => x.cost - y.cost).slice(0, 2);
    });
    cache.set(key, out);
    return out;
  };
  const shift = (cells: Cell[], dv: number) => cells.map((c) => ({ ...c, v0: r5(c.v0 + dv), v1: r5(c.v1 + dv) }));
  const lounge = p.extras.some((u) => u.type === "lounge");
  const entries = [3.3, 3.75, 4.2].map((ew) => ({ ew, e: entryRows(ew, { wc: p.wc }) })), kitchens = [3, 3.3, 3.6, 3.9, 4.2, 4.5].map((kw) => ({ kw, k: kitchenRows(kw, p, "serviceFirst") }));
  // A requested family lounge can be the upstairs hall itself, with the bedrooms around it.
  for (const [h, open] of (short ? [[STAIR_W, false]] : lounge ? [[3, true], [3.3, true], [STAIR_W, false]] : [[STAIR_W, false], [2.7, false]]) as [number, boolean][]) for (const f of widthsFor(short ? [3.2, 3.35, 3.5, 3.65] : [3.75, 4.1, 4.45, 4.9, 5.2], "living", "master", "bedroom")) for (const r of widthsFor(short ? [3.05, 3.15, 3.3, 3.45, 3.6] : [3.45, 3.75, 4.1, 4.4, 4.85, 5.15], "master", "bedroom")) {
    const v1 = r5(f + h), D = r5(v1 + r);
    if (D > lim.D) continue;
    for (const fs of floorSplits(p)) {
      const upper = open ? fs.upper.filter((u) => u.type !== "lounge") : fs.upper;
      const bathAtEnd = upper.filter((u) => u.type === "bath");
      const uppers: { W: number; endBath: Unit | null; a: Placed; c: Placed; cost: number }[] = [];
      for (const endBath of bathAtEnd.length ? [bathAtEnd[0]!, null] : [null]) {
        const rest = upper.filter((u) => u !== endBath);
        // A short house is wide for its bedrooms, so a small lounge may take what is left over.
        const sets = short && !lounge ? [rest, [...rest, filler()]] : [rest];
        for (const set of sets) for (const [uf, ur] of slotted(set, [top, top], !open) as Generator<[Unit[], Unit[]]>) {
          const fronts = bands(uf, f, true, !!endBath), rears = bands(ur, r, false, !!endBath);
          widths.forEach((W, i) => { for (const a of fronts[i]!) for (const c of rears[i]!) uppers.push({ W, endBath, a, c, cost: a.cost + c.cost }); });
        }
      }
      // Upstairs and downstairs only share the outline, so pair the best few of each.
      uppers.sort((x, y) => x.cost - y.cost);
      const perWidth = new Map<number, number>();
      // The ground-floor rows depend on the two depths only, so they are worked out once, before the widths.
      const l = living(f), d = dining(r, [{ a: "hall", b: "dining", kind: "opening" }]), ground = orderUnits(fs.ground);
      if (!short && (!l || !d)) continue;
      // A study, prayer room or plain guest room can take the front corner beyond the entrance.
      const corners = short ? [] : [null, ...ground.filter((u) => !u.ens).slice(0, 1)].map((corner) => ({
        cr: corner && row([{ id: corner.id, type: corner.type, name: corner.name, w: f }], [{ a: "hall", b: corner.id, kind: "door" }]),
        corner, rest: [...bandRows(ground.filter((u) => u !== corner), r, "hall")],
      }));
      for (const { W, endBath, a, c } of uppers) {
        const used = perWidth.get(W) ?? 0;
        if (used >= 3 || perWidth.size > 12) continue;
        perWidth.set(W, used + 1);
        const hallR = endBath ? r5(W - 1.8) : W, upCells = [...a.cells, ...shift(c.cells, v1)], upLinks = [...a.links, ...c.links];
        if (short) {
          for (const g of shortGround(p, fs, W, f, v1, D)) {
            const cells = [...g.cells, ...upCells, cell("stair", "stair", "Stairs", 0, 0, run, f, v1), cell("stair-up", "stair", "Stairs", 1, 0, run, f, v1), cell("hall-up", "hall", "Hall", 1, run, hallR, f, v1)];
            const links: Link[] = [...g.links, ...upLinks, { a: "living", b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" }];
            if (endBath) { cells.push(cell(endBath.id, "bath", endBath.name, 1, hallR, W, f, v1)); links.push({ a: "hall-up", b: endBath.id, kind: "door" }); }
            emit({ concept: "short", W, D, gardenSide: null, cells, links, stair: { id: "stair", entry: "right" } });
          }
          continue;
        }
        for (const { ew, e } of entries) for (const { kw, k } of kitchens) {
          for (const { corner, cr, rest } of corners) for (const cw of corner ? [3.15, 3.6] : [0]) {
          if (corner && (!cr || cw < cr.min || cw > cr.max)) continue;
          const lw = r5(W - ew - cw), eo = r5(W - cw);
          if (!l || !e || !k || !d || lw < Math.max(l.min, run + 1.25) || lw > l.max) continue;
          const g1 = placeRows([l], { axis: "u", start: 0, length: lw, outer: 0, inner: f, level: 0 });
          const g2 = placeRows(e, { axis: "v", start: 0, length: f, outer: eo, inner: lw, level: 0 });
          const g5 = cr ? placeRows([cr], { axis: "u", start: eo, length: cw, outer: 0, inner: f, level: 0 }) : { cells: [], links: [] };
          const g3 = placeRows(k, { axis: "v", start: v1, length: r, outer: 0, inner: kw, level: 0 });
          if (!g1 || !g2 || !g3 || !g5) continue;
          for (const gu of rest) {
            const g4 = placeRows([d, ...gu], { axis: "u", start: kw, length: r5(W - kw), outer: D, inner: v1, level: 0 });
            if (!g4) continue;
            const din = at(g4.cells, "dining"), kit = at(g3.cells, "kitchen");
            if (Math.min(din.u1, W) - Math.max(din.u0, run) < 1.2 || kit.v1 - kit.v0 < 1.2) continue;
            const cells = [...g1.cells, ...g2.cells, ...g3.cells, ...g4.cells, ...g5.cells, ...upCells,
              cell("stair", "stair", "Stairs", 0, 0, run, f, v1), cell("stair-up", "stair", "Stairs", 1, 0, run, f, v1),
              cell("hall", "hall", "Hall", 0, run, W, f, v1), open ? cell("hall-up", "lounge", "Family lounge", 1, run, hallR, f, v1) : cell("hall-up", "hall", "Hall", 1, run, hallR, f, v1)];
            const links: Link[] = [...g1.links, ...g2.links, ...g3.links, ...g4.links, ...g5.links, ...upLinks,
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
}

/**
 * A deep, slim house between neighbours. Every main room looks to the front or the back, so both side walls can be blank.
 * Stairs, bathrooms and stores fill the dark middle. Three bedrooms, all upstairs.
 */
export function slim(p: Program, lim: Limits, emit: Emit) {
  const W = Math.floor(Math.min(lim.W, 8.4) * 20 + 1e-6) / 20, run = STAIR_MIN_RUN, ens = p.beds.filter((b) => b.ens).length;
  if (W < 6.9 || p.beds.length !== 3 || p.extras.length || ens > 2 || p.downstairsBedroom) return;
  const [bed1, bed2, bed3] = p.beds as [Unit, Unit, Unit], half = r5(W / 2);
  for (const mid of [1.7, 1.85]) for (const f of steps(3.9, 5.1, 0.2)) for (const r of steps(3.3, 4.5, 0.2)) for (const ew of [2.6, 2.75, 3]) for (const kw of [2.8, 3, 3.3, 3.6]) {
    const s0 = f, s1 = r5(f + STAIR_W), m1 = r5(s1 + mid), D = r5(m1 + r), lw = r5(W - ew);
    if (D > lim.D) continue;
    const l = living(f), e = entryRows(ew, { wc: p.wc }), k = kitchenRows(kw, p, "serviceFirst"), d = dining(r5(mid + r), [{ a: "hall", b: "dining", kind: "opening" }]);
    const master = unitRows(bed1, f, "hall-up", false), rear = [bed2, bed3].map((b) => unitRows({ ...b, ens: false }, r, "hall-back", false));
    if (!l || !e || !k || !d || !master || !rear[0] || !rear[1]) continue;
    const front = bed1.ens ? master : [...master, ...(unitRows(sharedBath(0, 1), f, "hall-up", false) ?? [])];
    const g = [
      placeRows([l], { axis: "u", start: 0, length: lw, outer: 0, inner: f, level: 0 }), placeRows(e, { axis: "v", start: 0, length: f, outer: W, inner: lw, level: 0 }),
      placeRows(k, { axis: "v", start: s1, length: r5(D - s1), outer: 0, inner: kw, level: 0 }), placeRows([d], { axis: "u", start: kw, length: r5(W - kw), outer: D, inner: s1, level: 0 }),
      placeRows(front, { axis: "u", start: 0, length: W, outer: 0, inner: f, level: 1 }),
      placeRows(rear[0], { axis: "u", start: 0, length: half, outer: D, inner: m1, level: 1 }), placeRows(rear[1], { axis: "u", start: half, length: r5(W - half), outer: D, inner: m1, level: 1 }),
    ];
    if (g.some((x) => !x)) continue;
    // The back hall starts just far enough left to reach the door of the second bedroom.
    const c0 = r5(half - 1.3), hallR = ens === 2 ? r5(W - 1.8) : W;
    const cells = [...g.flatMap((x) => x!.cells),
      cell("stair", "stair", "Stairs", 0, 0, run, s0, s1), cell("hall", "hall", "Hall", 0, run, W, s0, s1),
      cell("stair-up", "stair", "Stairs", 1, 0, run, s0, s1), cell("hall-up", "hall", "Hall", 1, run, hallR, s0, s1), cell("hall-back", "hall", "Back hall", 1, c0, W, s1, m1)];
    const links: Link[] = [...g.flatMap((x) => x!.links),
      { a: "foyer", b: "hall", kind: "opening" }, { a: "foyer", b: "living", kind: "opening" }, { a: "living", b: "hall", kind: "opening", optional: true },
      { a: "hall", b: "stair", kind: "opening" }, { a: "stair-up", b: "hall-up", kind: "opening" }, { a: "hall-up", b: "hall-back", kind: "opening" }];
    if (ens === 2) {
      cells.push({ ...cell("bed2-bath", "bath", "En-suite", 1, 0, c0, s1, m1), servesRoom: "bed2" }, cell("bath-up1", "bath", "Bathroom", 1, hallR, W, s0, s1));
      links.push({ a: "bed2", b: "bed2-bath", kind: "door" }, { a: "hall-up", b: "bath-up1", kind: "door" });
    } else if (bed1.ens) { cells.push(cell("bath-up1", "bath", "Bathroom", 1, 0, c0, s1, m1)); links.push({ a: "hall-back", b: "bath-up1", kind: "door" }); }
    else { cells.push(cell("store-up", "store", "Linen store", 1, 0, c0, s1, m1)); links.push({ a: "hall-back", b: "store-up", kind: "door" }); }
    emit({ concept: "slim", W, D, gardenSide: null, cells, links, stair: { id: "stair", entry: "right" } });
  }
}
