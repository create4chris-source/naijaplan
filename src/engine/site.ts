/** Places everything outside the house: parking, gate, generator, water and drainage. */
import { DRAIN_GAP, EXT, isBed, isRooms, r2, type Building, type Feature, type Plan, type Rect, type SiteItem } from "./model";
import { bbox, centre, covered, drainGap, frontOf, gapBetween, grow, inside, nearest, openAround, overlaps } from "./geometry";
import { landCorners, roadOf, toFence, type Pt } from "./plot";

type Draft = Pick<Plan, "plot" | "setbacks" | "brief"> & { buildings: Building[] };
export const BAY = { w: 2.5, h: 5 };

const item = (id: string, kind: SiteItem["kind"], name: string, r: Rect, note?: string): SiteItem => ({ id, kind, name, shape: { kind: "rect", x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h) }, ...(note ? { note } : {}) });

/** Cars beside or behind the house, one behind another, each line with its own clear drive from the road. */
function sideBays(n: number, road: { from: number; to: number }, D: number, front: number, fits: (r: Rect) => boolean, open: (r: Rect) => boolean, slanted: boolean): { bays: Rect[]; drives: Rect[] } | null {
  const line = (x: number) => {
    const bays: Rect[] = [];
    for (let y = r2(front); y + BAY.h <= D - 0.3 && bays.length < n; ) {
      const r = { x, y, w: BAY.w, h: BAY.h };
      if (!open({ x, y: 0, w: BAY.w, h: y + BAY.h })) break;
      if (fits(r)) { bays.push(r); y = r2(y + BAY.h + 0.2); } else y = r2(y + 0.2);
    }
    return bays;
  };
  const drive = (b: Rect[]) => ({ x: b[0]!.x, y: 0, w: BAY.w, h: b[0]!.y });
  const end = (b: Rect[]) => (b.length ? b[b.length - 1]!.y : 0);
  // The wider side is on the right unless the figures were changed, so it goes first.
  // Beside a slanted fence a lane further in may run deeper, so there we look at every lane up to the middle and keep the longest.
  const lane = (at: number, step: number) => {
    let top = line(r2(at));
    if (slanted) for (let x = at + step; Math.abs(x - at) < (road.to - road.from) / 2 && top.length < n; x += step) { const l = line(r2(x)); if (l.length > top.length) top = l; }
    return top;
  };
  const [a, b] = [lane(road.to - 0.3 - BAY.w, -0.2), lane(road.from + 0.3, 0.2)];
  const full = [a, b].filter((x) => x.length === n).sort((x, y) => end(x) - end(y))[0];
  if (full) return { bays: full, drives: [drive(full)] };
  if (a.length + b.length < n || road.to - road.from < 2 * BAY.w + 1) return null;
  const left = b.slice(0, Math.max(n - a.length, Math.min(b.length, Math.floor(n / 2)))), right = a.slice(0, n - left.length);
  return { bays: [...right, ...left], drives: [drive(right), drive(left)] };
}

type Placed = { items: SiteItem[]; notes: string[] } | { fail: Feature | "parking" | "path" };
/** The septic tank and soakaway keep their distance first. Only when something else then has no place do they give way. */
export function placeSite(d: Draft, full = true, besideHouse = false, drainRule = 0): Placed {
  const s = settle(d, full, besideHouse, true);
  // Where the state has a rule for this, a layout that cannot keep to it is no layout.
  if (drainRule) return !("fail" in s) && (drainGap({ ...d, site: s.items }) ?? drainRule) < drainRule - 0.005 ? { fail: "septic" } : s;
  return "fail" in s && (s.fail === "septic" || s.fail === "borehole" || s.fail === "overheadTank") ? settle(d, full, besideHouse, false) : s;
}
/** Beside a shop the front yard is narrow. When the cars do not fit next to the straight path, the path runs along the shop instead. */
function settle(d: Draft, full: boolean, besideHouse: boolean, apart: boolean): Placed {
  const s = place(d, full, besideHouse, apart, false);
  return "fail" in s && s.fail === "parking" && !besideHouse && d.buildings.some((b) => b.kind === "shop") ? place(d, full, besideHouse, apart, true) : s;
}

function place(d: Draft, full: boolean, besideHouse: boolean, apart: boolean, hug: boolean): Placed {
  const { width: W, depth: D } = d.plot, slanted = d.plot.kind === "quad";
  const has = (f: Feature) => d.brief.features.includes(f);
  const items: SiteItem[] = [];
  const notes: string[] = [];
  const main = d.buildings[0]!, g = main.storeys[0]!;
  const solids: Rect[] = d.buildings.flatMap((b) => covered(b.storeys[0]!).map((r) => grow(r.shape, EXT / 2)));
  const houseOnly = covered(g).map((r) => grow(r.shape, EXT / 2));
  const blocked: Rect[] = [];
  // Keep a clear metre outside every outside door.
  for (const b of d.buildings) for (const x of b.storeys[0]!.doors) if (x.between.includes(null)) blocked.push(x.axis === "x" ? { x: x.at.x - 0.6, y: x.at.y - 1.2, w: 1.2, h: 2.4 } : { x: x.at.x - 1.2, y: x.at.y - 0.6, w: 2.4, h: 1.2 });

  let road = roadOf(d.plot);
  const shop = d.buildings.find((b) => b.kind === "shop"), paths: Rect[] = [];
  if (shop) {
    // Customers come straight in from the road. A fence on each side of the shop front keeps the compound private.
    const q = grow(shop.storeys[0]!.rooms[0]!.shape, EXT / 2), t = 0.15, front = { x: q.x, y: 0, w: q.w, h: q.y };
    const fences = [q.x - t, q.x + q.w].map((x) => ({ x, y: 0, w: t, h: q.y })).filter((r) => r.x > 0.05 && r.x + t < W - 0.05);
    if (slanted && (front.x < road.from || front.x + front.w > road.to || [front, ...fences].some((r) => toFence(r, d.plot) < -0.001))) return { fail: "shop" };
    items.push(item("shopfront", "path", "Shop front", front), item("shopgate", "pedestrianGate", "Open to the road", { x: q.x, y: -0.05, w: q.w, h: 0.1 }), ...fences.map((r, i) => item(`sidefence${i + 1}`, "sideFence", "Fence", r)));
    paths.push(front);
    notes.push("The shop opens to the road through its own paved front. A fence on each side of it keeps customers out of your compound.");
    // The family has the wider side of the road front.
    road = q.x - road.from > road.to - q.x - q.w ? { from: road.from, to: q.x - t } : { from: q.x + q.w + t, to: road.to };
    if (road.to - road.from < 1.6) return { fail: "path" };
  }
  const shopLeft = !!shop && road.from > 0 && shop.storeys[0]!.rooms[0]!.shape.x < road.from;
  // Two rows of rooms share one way in: the yard between them, with a walkway on each side.
  const porch = isRooms(d.brief) ? bbox(g.rooms.filter((r) => r.type === "porch" || r.type === "court").map((r) => r.shape)) : g.rooms.find((r) => r.type === "porch")!.shape;
  const px = hug ? (shopLeft ? road.from + 0.8 : road.to - 0.8) : Math.min(Math.max(porch.x + porch.w / 2, road.from + 0.8), road.to - 0.8);
  items.push(item("path", "path", "Path", { x: px - 0.6, y: 0, w: 1.2, h: porch.y }));
  items.push(item("pgate", "pedestrianGate", "Gate", { x: px - 0.6, y: -0.05, w: 1.2, h: 0.1 }));
  const path = items.find((i) => i.id === "path")!.shape;
  paths.push(path);
  // Where the land is wider than its road, the front door may stand past the end of the road. The path then turns towards it.
  if ((slanted || shop) && (px + 0.6 <= porch.x + 0.3 || px - 0.6 >= porch.x + porch.w - 0.3)) {
    const to = porch.x + porch.w / 2, turn = item("path2", "path", "Path", { x: Math.min(px, to) - 0.6, y: porch.y - 1.2, w: Math.abs(px - to) + 1.2, h: 1.2 });
    if (turn.shape.y < 0.3) return { fail: "path" };
    items.push(turn); paths.push(turn.shape);
  }
  if (slanted && paths.some((r) => toFence(r, d.plot) < -0.001 || g.rooms.some((q) => q.type !== "porch" && overlaps(r, q.shape)))) return { fail: "path" };
  if (!full) return { items, notes };

  const land: Rect = { x: 0, y: 0, w: W, h: D }, within = slanted ? (r: Rect) => toFence(r, d.plot) >= 0.25 : (r: Rect) => inside(r, land);
  const clearOf = (r: Rect) => { for (const s of solids) if (overlaps(r, s, 0.001)) return false; return true; };
  const free = (r: Rect, pad = 0) => within(r) && clearOf(grow(r, pad)) && !blocked.some((s) => overlaps(r, s)) && !paths.some((s) => overlaps(r, s)) && !items.some((i) => i.kind !== "path" && i.kind !== "pedestrianGate" && i.kind !== "gate" && overlaps(r, i.shape));

  const n = d.brief.parking;
  if (n && besideHouse) {
    const s = sideBays(n, road, D, shop ? r2(frontOf(main)) : d.setbacks.front, (r) => free(r, 0.15), (r) => !solids.some((o) => overlaps(r, o, 0.001)) && !paths.some((s) => overlaps(r, s)) && (!slanted || toFence(r, d.plot) > -0.001), slanted);
    if (!s) return { fail: "parking" };
    s.bays.forEach((r, i) => items.push(item(`car${i + 1}`, "parking", `Car ${i + 1}`, r)));
    s.drives.forEach((r, i) => { items.push(item(`drive${i + 1}`, "drive", "Drive", r), item(i ? `gate${i + 1}` : "gate", "gate", "Car gate", { x: r.x, y: -0.05, w: r.w, h: 0.1 })); });
    if (n > s.drives.length) notes.push("Cars park one behind another beside the house, so the first one in has to wait for the others to leave.");
  } else if (n) {
    // Parking: bays behind the gate first, then beside the house one behind another.
    const cols: number[] = [];
    // A fence that leans in takes the outer strip away by the end of the first bay.
    const [fl, fr, bk, bl] = landCorners(d.plot) as [Pt, Pt, Pt, Pt], lean = (a: Pt, b: Pt) => a.x + ((b.x - a.x) * Math.min(5.7, b.y)) / b.y;
    const west = slanted ? r2(Math.max(road.from, lean(fl, bl))) : shop ? road.from : 0, east = slanted ? r2(Math.min(road.to, lean(fr, bk))) : shop ? road.to : W;
    const leftRoom = path.x - west, rightRoom = east - path.x - path.w;
    const fromLeft = Array.from({ length: Math.max(0, Math.floor((leftRoom - 0.3) / BAY.w)) }, (_, i) => west + 0.3 + i * BAY.w);
    const fromRight = Array.from({ length: Math.max(0, Math.floor((rightRoom - 0.3) / BAY.w)) }, (_, i) => east - 0.3 - (i + 1) * BAY.w);
    cols.push(...(leftRoom >= rightRoom ? [...fromLeft, ...fromRight] : [...fromRight, ...fromLeft]));
    const bays: Rect[] = [];
    for (const rowY of [0.4, 5.6, 10.8, 16]) for (const x of cols) {
      if (bays.length >= n) break;
      const r = { x, y: rowY, w: BAY.w, h: BAY.h };
      if (rowY > 1 && !bays.some((b) => b.x === x && Math.abs(b.y + 5.2 - rowY) < 0.01)) continue;
      if (free(r, 0.15)) { bays.push(r); blocked.push(r); }
    }
    if (bays.length < n) return { fail: "parking" };
    bays.forEach((r, i) => items.push(item(`car${i + 1}`, "parking", `Car ${i + 1}`, r)));
    for (let i = 0; i < n; i++) blocked.pop();
    const firstRow = bays.filter((b) => b.y < 1).sort((a, b) => a.x - b.x);
    const gate = firstRow.length > 1 && Math.abs(firstRow[1]!.x - firstRow[0]!.x - BAY.w) < 0.01 ? { x: firstRow[0]!.x, w: 5 } : { x: firstRow[0]!.x, w: BAY.w };
    // A gate wider than 5 m is not usual, so extra cars need shuffling.
    items.push(item("gate", "gate", "Car gate", { x: gate.x, y: -0.05, w: gate.w, h: 0.1 }));
    if (n > 2) notes.push("With more than two cars, some have to move to let others out.");
  }

  const courts = g.rooms.filter((r) => r.type === "court").map((r) => r.shape);
  const candidates = (w: number, h: number, step = 0.4): Rect[] => {
    const out: Rect[] = [];
    for (const [a, b] of w === h ? [[w, h]] : [[w, h], [h, w]]) for (let x = 0.4; x <= W - a! - 0.4 + 1e-6; x += step) for (let y = 0.4; y <= D - b! - 0.4 + 1e-6; y += step) out.push({ x: r2(x), y: r2(y), w: a!, h: b! });
    return out;
  };
  /** Only the free places. Most of a plot is taken, and looking is cheaper than scoring. */
  const spots = (w: number, h: number, pad: number) => candidates(w, h).filter((r) => free(r, pad));
  const best = (w: number, h: number, score: (r: Rect) => number, pad = 0.3): Rect | null => {
    let top: Rect | null = null, ts = -Infinity;
    // Garden courts are for sitting in, so they are the last resort.
    for (const r of spots(w, h, pad)) { const s = score(r) - (courts.some((c) => overlaps(r, c)) ? 60 : 0); if (s > ts) { ts = s; top = r; } }
    return top;
  };
  const dist = (r: Rect, to: { x: number; y: number }) => gapBetween(r, { x: to.x, y: to.y, w: 0, h: 0 });
  const toHouse = (r: Rect) => nearest(r, houseOnly);
  const kit = g.doors.find((x) => x.kind === "back" && x.between.includes("kitchen"))?.at ?? centre(g.rooms.find((r) => r.type === "kitchen")!.shape);
  const bedWindows = d.buildings.flatMap((b) => b.storeys.flatMap((s) => s.windows.filter((w) => isBed(s.rooms.find((r) => r.id === w.roomId)!.type)).map((w): Rect => ({ ...w.at, w: 0, h: 0 }))));
  const inFront = (r: Rect) => r.y < (shop ? frontOf(main) : d.setbacks.front) - 0.2;

  if (has("gatehouse")) {
    const gx = items.find((i) => i.kind === "gate")?.shape ?? path;
    const r = best(1.8, 2, (q) => -Math.min(Math.abs(q.x - gx.x - gx.w), Math.abs(q.x + q.w - gx.x)) - q.y * 3 - (toHouse(q) < 3 ? 6 : 0));
    if (!r || !inFront(r)) return { fail: "gatehouse" };
    items.push(item("gatehouse", "gatehouse", "Gatehouse", r));
  }
  if (has("outdoorKitchen")) {
    const r = best(2.4, 3, (q) => -dist(q, kit) - (inFront(q) ? 50 : 0) - (toHouse(q) < 3 ? 2.5 : 0) - bedWindows.filter((w) => gapBetween(q, w) < 1.8).length * 6, 0.9);
    if (!r || inFront(r) || dist(r, kit) > 16) return { fail: "outdoorKitchen" };
    items.push(item("okitchen", "outdoorKitchen", "Outdoor kitchen", r));
  }
  if (has("generator")) {
    const r = best(1.2, 2, (q) => Math.min(9, nearest(q, bedWindows)) * 2 + Math.min(3, toHouse(q)) - (inFront(q) ? 1.5 : 0) - Math.abs(centre(q).x - px) * -0.05, 0.6);
    if (!r) return { fail: "generator" };
    items.push(item("generator", "generator", "Generator", r));
  }
  if (has("septic")) {
    const baths = d.buildings.flatMap((b) => b.storeys[0]!.rooms.filter((r) => r.type === "bath" || r.type === "wc" || r.type === "kitchen").map((r) => centre(r.shape)));
    const close = (q: Rect) => (apart ? 100 * Math.max(0, DRAIN_GAP - openAround(q, solids, d.plot)) : 0);
    const near = (q: Rect) => baths.reduce((t, b) => t + dist(q, b), 0) / Math.max(1, baths.length);
    const s = best(1.4, 2.6, (q) => -near(q) * 0.5 + (inFront(q) ? -9 : 0) + centre(q).y * 0.25 + Math.min(1.5, toHouse(q)) * 2 - close(q), 0.5);
    if (!s) return { fail: "septic" };
    items.push(item("septic", "septic", "Septic tank", s));
    const k = best(1.8, 1.8, (q) => (inFront(q) ? -9 : 0) + centre(q).y * 0.35 - Math.max(0, gapBetween(q, s) - 1.5) * 0.4 + Math.min(1.5, toHouse(q)) * 2 - (gapBetween(q, s) < 0.6 ? 5 : 0) - close(q), 0.5);
    if (!k) return { fail: "septic" };
    items.push(item("soakaway", "soakaway", "Soakaway", k));
  }
  if (has("borehole")) {
    const dirty = items.filter((i) => i.kind === "soakaway" || i.kind === "septic").map((i) => i.shape);
    const r = best(0.8, 0.8, (q) => (dirty.length ? nearest(q, dirty) : -centre(q).y) - (toHouse(q) < 1 ? 1 : 0), 0.4);
    if (!r) return { fail: "borehole" };
    items.push(item("borehole", "borehole", "Borehole", r));
  }
  if (has("overheadTank")) {
    const bh = items.find((i) => i.kind === "borehole")?.shape;
    const r = best(1.8, 1.8, (q) => -dist(q, kit) * 0.6 - (bh ? gapBetween(q, bh) * 0.2 : 0) - (inFront(q) ? 2 : 0) - (toHouse(q) < 0.8 ? 1 : 0), 0.4);
    if (!r) return { fail: "overheadTank" };
    items.push(item("tank", "tank", "Water tank", r));
  }
  return { items, notes };
}
