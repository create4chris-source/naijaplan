/** The checks shown beside every plan. Each one is a single plain sentence, with the rule and how sure we are of it. */
import { carsBesideHouse, rulesFor, sharedOn, sidesMeet, type ExtraKey, type Rule, type RuleKey, type RuleSet } from "@/rules";
import { DRAIN_GAP, HABITABLE, homes, isBed, isRooms, type Plan, type Rect } from "./model";
import { frontOf, clearArea, clearRect, coverage, covered, drainGap, gapBetween, grow, mainBuilding, footprintArea, EXT } from "./geometry";
import { gapsTo, landArea } from "./plot";
import { list, many, measure } from "./score";
import { tooSmall } from "./validate";
import { askedRooms, askedText } from "./sizes";

export type CheckStatus = "pass" | "warning" | "fail";
export interface Check {
  id: string;
  group: "planning" | "comfort";
  label: string;
  status: CheckStatus;
  line: string;
  rule?: { status: Rule["status"] | "edited"; source: string; url: string; checked: string; note: string };
}

const m = (n: number) => `${(Math.abs(n) < 0.005 ? 0 : n).toFixed(2)} m`;
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Smallest distance from the outside face of any building to each boundary. */
export function actualSetbacks(p: Plan) {
  const outer = p.buildings.flatMap((b) => covered(b.storeys[0]!).map((r): Rect => (r.type === "porch" ? r.shape : grow(r.shape, EXT / 2))));
  const gaps = outer.map((r) => gapsTo(r, p.plot)), least = (k: keyof Plan["setbacks"]) => Math.min(...gaps.map((g) => g[k]));
  return { front: least("front"), rear: least("rear"), left: least("left"), right: least("right") };
}

export function checkPlan(p: Plan): Check[] {
  const set: RuleSet = rulesFor(p.brief), out: Check[] = [], x = measure(p), main = mainBuilding(p), flats = p.brief.houseType === "flats", rooms1 = isRooms(p.brief), n = homes(p.brief);
  const place = p.brief.ruleSet.startsWith("other") ? set.label : "this area";
  /** A rule check. Meeting a figure we could not verify is a warning, not a pass. */
  const rule = (key: RuleKey | ExtraKey, label: string, ok: boolean, good: string, bad: string, edited = false, id: string = key, under?: string) => {
    const r = set.rules[key];
    if (!r) return;
    const sure = r.status === "verified" && !edited;
    out.push({
      id, group: "planning", label, // A figure nobody has confirmed cannot fail a plan, only raise a question.
      status: under ? "fail" : !ok ? (sure || edited ? "fail" : "warning") : sure ? "pass" : "warning",
      line: under ? under : sure ? (ok ? good : bad) : !ok ? `${bad} ${edited ? "" : `That figure is an assumption for ${place}.`}`.trim() : `${good} ${edited ? "This figure was typed in" : `This figure is an assumption for ${place}`}, so confirm it with the planning office.`,
      rule: { status: edited ? "edited" : r.status, source: edited ? "Typed in by hand" : r.source, url: r.url, checked: r.checked, note: r.note },
    });
  };
  // The plan carries its own figures, and a project file can be changed by hand. So we compare them with ours, whoever says where they came from.
  const have = actualSetbacks(p), need = p.plot.kind === "quad" ? p.plot.margins : p.setbacks, t = 0.02;
  /** A figure someone typed in can allow less than a rule we have confirmed. The plan then fails that rule, and says which. */
  const tooLoose = (key: RuleKey, meets: boolean, fact: string, asks: string) => (meets || set.rules[key].status !== "verified" ? undefined
    : `${fact} ${(set.regulation ?? "the regulations").replace(/^t/, "T")} ask for ${asks}. Go below that only if the planning office agrees in writing.`);
  const shop = p.buildings.find((b) => b.kind === "shop"), line = shop ? frontOf(main) : have.front;
  const same = (key: RuleKey, v: number) => Math.abs(set.rules[key].value - v) < 0.001;
  const wide = set.rules.setbackSideWide?.value ?? set.rules.setbackSide.value;
  rule("setbackFront", "Front setback", have.front >= need.front - t, `The ${shop ? "shop" : rooms1 ? "building" : "house"} starts ${m(have.front)} from the road boundary. At least ${m(need.front)} is needed.`, `Only ${m(have.front)} at the front. At least ${m(need.front)} is needed.`, !same("setbackFront", need.front), "setbackFront", tooLoose("setbackFront", have.front >= set.rules.setbackFront.value - t, `The ${shop ? "shop" : "house"} starts ${m(have.front)} from the road boundary.`, `at least ${m(set.rules.setbackFront.value)}`));
  const shut = { left: sharedOn(p.brief, "left"), right: sharedOn(p.brief, "right") };
  if (p.brief.attached) {
    // One side at most is open. It has to meet the rule by itself, and the shared side is a question for the office.
    const open = shut.left ? "right" : "left";
    if (!(shut.left && shut.right)) rule("setbackSide", "Side setback", have[open] >= need[open] - t, `${m(have[open])} is left on the ${open}. At least ${m(need[open])} is needed.`, `Only ${m(have[open])} on the ${open}. At least ${m(need[open])} is needed.`, Math.abs(wide - need[open]) > 0.001, "setbackSide",
      tooLoose("setbackSide", have[open] >= wide - t, `${m(have[open])} is left on the ${open}.`, `at least ${m(wide)} on the open side`));
    out.push({ id: "sharedWall", group: "planning", label: "Shared side wall", status: "warning", line: `The house stands on the boundary ${shut.left && shut.right ? "on both sides" : `on the ${p.brief.attached}`}, against the neighbour's. None of the rules we have read says where this is allowed. Before you spend money, ask the planning office if your street allows it, and get the neighbour's agreement in writing. The architect must make the wall hold back fire and sound.` });
    if (shut.left && shut.right) out.push({ id: "wayRound", group: "comfort", label: "Way to the back", status: "warning", line: `There is no way round the house. Everything for the back goes through it${p.site.some((i) => i.kind === "septic") ? ", and so does the hose when the septic tank is emptied" : ""}.` });
  } else {
    const side = Math.min(have.left - need.left, have.right - need.right) >= -t;
    rule("setbackSide", "Side setbacks", side, `${m(have.left)} on the left and ${m(have.right)} on the right. At least ${need.left === need.right ? m(need.left) : `${m(need.left)} and ${m(need.right)}`} is needed.`, `${m(have.left)} on the left and ${m(have.right)} on the right is too little.`, !(same("setbackSide", need.left) && Math.abs(wide - need.right) < 0.001), "setbackSide", tooLoose("setbackSide", sidesMeet(set.rules, have, t), `${m(have.left)} is left on the left and ${m(have.right)} on the right.`, wide > set.rules.setbackSide.value ? `at least ${m(set.rules.setbackSide.value)} on one side and ${m(wide)} on the other` : `at least ${m(wide)} on each side`));
  }
  rule("setbackRear", "Rear setback", have.rear >= need.rear - t, `${m(have.rear)} is left at the back. At least ${m(need.rear)} is needed.`, `Only ${m(have.rear)} at the back. At least ${m(need.rear)} is needed.`, !same("setbackRear", need.rear), "setbackRear", tooLoose("setbackRear", have.rear >= set.rules.setbackRear.value - t, `${m(have.rear)} is left at the back.`, `at least ${m(set.rules.setbackRear.value)}`));
  const c = coverage(p), pc = (n: number) => `${Math.round(n * 1000) / 10}%`;
  rule("maxCoverage", "Plot coverage", c <= p.maxCoverage + 1e-6, `Roofed buildings cover ${pc(c)} of the plot. The limit is ${pc(p.maxCoverage)}.`, `Roofed buildings cover ${pc(c)} of the plot, over the ${pc(p.maxCoverage)} limit.`, !same("maxCoverage", p.maxCoverage), "maxCoverage", tooLoose("maxCoverage", c <= set.rules.maxCoverage.value + 1e-6, `Roofed buildings cover ${pc(c)} of the plot.`, `no more than ${pc(set.rules.maxCoverage.value)}`));

  const beside = carsBesideHouse(set), cars = p.site.filter((i) => i.kind === "parking" && (!beside || i.shape.y >= line - t)).length, wantCars = set.rules.parkingPerDwelling.value * homes(p.brief), where = beside ? ` beside or behind the ${rooms1 ? "building" : "house"}` : "";
  if (rooms1) {
    const ten = set.rules.tenementCars, r = ten ?? set.rules.parkingPerDwelling, enough = cars >= (ten?.value ?? wantCars);
    out.push({
      id: "parkingPerDwelling", group: "planning", label: "Parking", status: enough ? "pass" : "warning",
      line: `${s(cars, "space")} of 2.5 x 5 m${where}. ${ten ? `Homes of single rooms need ${ten.value} for each floor.${enough ? "" : " Go back and add parking."}` : `The rule is ${r.value} for each home, which would be ${wantCars} here. We found no figure for single rooms, so ask the planning office.`}`,
      rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note },
    });
  } else rule("parkingPerDwelling", "Parking", cars >= wantCars, `${s(cars, "space")} of 2.5 x 5 m${where}. ${flats ? "Two flats need" : "A home needs"} ${wantCars}.`, `${s(cars, "space")} drawn${where}, but ${flats ? "two flats need" : "a home needs"} ${wantCars}. Go back and add parking.`);
  const rooms = main.storeys.flatMap((st) => st.rooms.filter((r) => HABITABLE.has(r.type) && r.type !== "kitchen").map((r) => ({ name: r.name, area: clearArea(st, r), side: Math.min(clearRect(st, r).w, clearRect(st, r).h) })));
  const small = [...rooms].sort((a, b) => a.area - b.area)[0]!, ma = set.rules.minHabitableArea.value, ms = set.rules.minHabitableSide.value;
  const under = rooms.filter((r) => r.area < ma - 0.02 || r.side < ms - 0.01);
  rule("minHabitableArea", "Room sizes", !under.length, `The smallest main room is ${rooms1 ? "" : "the "}${small.name === "Dining" ? "dining room" : rooms1 ? small.name : small.name.toLowerCase()} at ${small.area.toFixed(1)} m². At least ${ma} m² is needed, and ${ms} m on the short side.`, `${list([...new Set(under.map((r) => r.name))])}: smaller than ${ma} m² or narrower than ${ms} m.`);
  // Of two kitchens, the smaller one is the one to check.
  const g = main.storeys[0]!, [cook, kit] = main.storeys.flatMap((st) => st.rooms.filter((r) => r.type === "kitchen").map((r) => [st, r] as const)).sort((a, b) => clearArea(...a) - clearArea(...b))[0]!, ka = clearArea(cook, kit), kn = set.rules.minKitchenArea.value, kr = clearRect(cook, kit), kw = Math.min(kr.w, kr.h), ks = set.rules.minKitchenSide?.value ?? 0;
  rule("minKitchenArea", "Kitchen size", ka >= kn - (ks ? 0.02 : 0) && kw >= ks - 0.01, `The ${rooms1 ? "smallest " : ""}kitchen is ${ka.toFixed(1)} m². At least ${kn} m² is needed${ks ? `, and ${m(ks)} on the short side` : ""}.`, `The ${rooms1 ? "smallest " : ""}kitchen is ${ka.toFixed(1)} m², under ${kn} m²${ks ? ` or narrower than ${m(ks)}` : ""}.`);
  const tight = tooSmall(p, set), names = (...why: (typeof tight)[number]["why"][]) => list([...new Set(tight.filter((r) => why.includes(r.why)).map((r) => r.name))]);
  const all = main.storeys.flatMap((st) => st.rooms.map((r) => ({ type: r.type, area: clearArea(st, r), side: Math.min(clearRect(st, r).w, clearRect(st, r).h) })));
  const least = (type: string, k: "area" | "side") => Math.min(...all.filter((r) => r.type === type).map((r) => r[k]));
  const x2 = set.rules, halls = all.some((r) => r.type === "hall"), steps = main.stairs[0]?.going;
  if (halls && x2.minHallWidth) rule("minHallWidth", "Hall width", !names("hall"), `The narrowest hall is ${m(least("hall", "side"))}. At least ${m(x2.minHallWidth.value)} is needed.`, `The hall is ${m(least("hall", "side"))}, under ${m(x2.minHallWidth.value)}.`);
  if (steps && x2.minTread) rule("minTread", "Stair treads", steps >= x2.minTread.value - 1e-6, `Each step is ${Math.round(steps * 1000)} mm deep. At least ${x2.minTread.value * 1000} mm is needed.`, `Each step is ${Math.round(steps * 1000)} mm deep, under ${x2.minTread.value * 1000} mm.`);
  if (x2.minBathArea) {
    const side = x2.minBathSide ? `, and ${m(x2.minBathSide.value)} on the short side` : "", own = x2.minWcArea?.value;
    rule("minBathArea", "Bathroom sizes", !names("bath", "wc"), `Every bathroom is at least ${x2.minBathArea.value} m²${side}${own ? `, and every toilet on its own at least ${own} m²` : ""}.`, `${names("bath", "wc")}: too small. Bathrooms need ${x2.minBathArea.value} m²${side}${own ? `, and a toilet on its own ${own} m²` : ""}.`);
  }
  if (x2.roomsPerBath) {
    // "In every 3" can be read as each full three, or as each three begun. Short of the first is a fault. Short of the second is a question.
    const per = x2.roomsPerBath.value, baths = all.filter((r) => r.type === "bath").length / homes(p.brief), main = rooms.length / homes(p.brief), full = Math.max(1, Math.floor(main / per)), begun = Math.ceil(main / per), have = `${s(baths, "bathroom")} for ${main} main room${main === 1 ? "" : "s"}${rooms1 ? " in each home" : flats ? " in each flat" : ""}.`;
    rule("roomsPerBath", "Number of bathrooms", baths >= full, `${have} At least one in every ${per} is needed.`, `${have} At least ${full} are needed, one in every ${per}. Go back and add an en-suite.`);
    if (baths >= full && baths < begun) { const last = out[out.length - 1]!; last.status = "warning"; last.line = `${have} The regulations ask for one in every ${per}. The office may want ${begun}, so ask, or add an en-suite.`; }
  }
  const wcKey = main.storeys.length > 1 && !flats ? "toiletsDuplex" : "toiletsBungalow", wantWc = x2[wcKey]?.value ?? 0, gotWc = all.filter((r) => r.type === "bath" || r.type === "wc").length / homes(p.brief), each = rooms1 ? " for each room" : flats ? " in each flat" : "";
  rule(wcKey, "Number of toilets", gotWc >= wantWc, `${s(gotWc, "toilet")}${each}. At least ${wantWc} ${wantWc > 1 ? "are" : "is"} needed.`, `${s(gotWc, "toilet")}${each}, but at least ${wantWc} are needed. Go back and add an en-suite or a visitors' toilet.`);
  // The rule names flats and bungalows. Whether it means a home of one room is for the office to say.
  if (rooms1 && x2[wcKey] && gotWc < wantWc) { const last = out[out.length - 1]!; last.status = "warning"; last.line = `Every room has ${s(gotWc, "toilet")}. The regulations ask for ${wantWc} in homes such as flats and bungalows, and do not mention single rooms, so ask.`; }
  if (x2.apartToilet && all.filter((r) => r.type === "bath" || r.type === "wc").length / n === (rooms1 ? 2 : 1)) {
    const r = x2.apartToilet, apart = all.some((q) => q.type === "wc");
    out.push({ id: "apartToilet", group: "planning", label: "Toilet and shower apart", status: apart ? "pass" : "warning", line: apart ? "The toilet and the shower are in rooms of their own, as the regulations ask where a home has only one of each." : `${flats ? "Each flat has" : "This home has"} one bathroom with the toilet in it. Where a home has only one of each, the regulations ask for separate rooms. Add a visitors' toilet, or have your architect put a wall between the two.`, rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note } });
  }
  if (x2.minStoreArea && x2.minStoreSide) {
    const has = all.some((r) => r.type === "store");
    if (has || x2.stores) rule("minStoreArea", "Store", has && !names("store"), `The store is ${least("store", "area").toFixed(1)} m². At least ${x2.minStoreArea.value} m² is needed.`, has ? `The store is ${least("store", "area").toFixed(1)} m². It needs ${x2.minStoreArea.value} m², and ${x2.minStoreSide.value} m on the short side.` : `Every home needs a store of at least ${x2.minStoreArea.value} m². Go back and add one.`);
  }
  const ceil = Math.min(...main.storeys.map((st) => st.ceiling)), cn = set.rules.minCeiling.value;
  rule("minCeiling", "Ceiling height", ceil >= cn - 1e-6, `Ceilings are drawn at ${m(ceil)}. At least ${m(cn)} is needed.`, `Ceilings are ${m(ceil)}, under ${m(cn)}.`);
  const plot = landArea(p.plot), mp = set.rules.minPlotArea;
  if (mp) {
    const big = plot >= mp.value - 1;
    rule("minPlotArea", "Plot size", big, `Your plot is ${Math.round(plot)} m². The smallest home plot in the regulations is ${mp.value} m².`, `Your plot is ${Math.round(plot)} m², and the smallest home plot in the regulations is ${mp.value} m². Many older plots are smaller, so ask the planning office if yours can be built on.`);
    // The land is what it is, and the office decides. That is a question to ask, not a fault in the plan.
    if (!big) out[out.length - 1]!.status = "warning";
  }
  const hard = p.site.filter((i) => ["parking", "path", "drive", "tank", "septic", "soakaway", "borehole"].includes(i.kind)).reduce((a, i) => a + i.shape.w * i.shape.h, 0);
  const soft = (plot - footprintArea(p) - hard) / plot, sn = set.rules.softLandscaping.value;
  rule("softLandscaping", "Space for planting", soft >= sn, `Up to ${pc(soft)} of the plot can stay unpaved. At least ${pc(sn)} is needed.`, `Only ${pc(soft)} can stay unpaved. At least ${pc(sn)} is needed.`);
  const outer = covered(g).map((r) => grow(r.shape, EXT / 2));
  const near = (q: Rect) => Math.min(...outer.map((o) => gapBetween(q, o)));
  const util = [
    ...p.buildings.filter((b) => b.kind !== "main").map((b) => ({ name: b.kind === "bq" ? "boys' quarters" : "shop", gap: Math.min(...covered(b.storeys[0]!).map((r) => near(grow(r.shape, EXT / 2)))) })),
    ...p.site.filter((i) => i.kind === "outdoorKitchen" || i.kind === "gatehouse").map((i) => ({ name: i.name.toLowerCase(), gap: near(i.shape) })),
  ].sort((a, b) => a.gap - b.gap);
  if (util.length) {
    const ug = set.rules.utilityGap.value;
    rule("utilityGap", "Gap between buildings", util[0]!.gap >= ug - t, `The nearest outbuilding (${util[0]!.name}) is ${m(util[0]!.gap)} from the house. At least ${m(ug)} is needed.`, `The ${util[0]!.name} is only ${m(util[0]!.gap)} from the house. At least ${m(ug)} is needed.`);
    // Outbuildings are placed as well as the plot allows, so a short gap is something to raise, not a broken plan.
    const last = out[out.length - 1]!;
    if (last.status === "fail" && !["boys' quarters", "shop"].includes(util[0]!.name)) last.status = "warning";
  }
  if (shop) {
    const area = clearArea(shop.storeys[0]!, shop.storeys[0]!.rooms[0]!), most = x2.shopArea, each = x2.shopPerCar, about = (r: NonNullable<typeof most>) => ({ rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note } });
    out.push({
      id: "shopUse", group: "planning", label: "Shop on a home plot", status: "warning",
      line: `A shop needs its own permission, and many streets and estates do not allow one. ${most ? `${set.state} may allow a shop of up to ${most.value} m² on a home street, case by case.` : `We found no figures for ${place} that cover a home with a shop, so the setbacks here are the ones for a home.`} Ask before you spend money.`,
      ...(most ? about(most) : {}),
    });
    if (each) {
      const spare = cars - wantCars;
      out.push({ id: "shopPerCar", group: "planning", label: "Parking for the shop", status: spare > 0 ? "pass" : "warning", line: `The rule is one space for every ${each.value} m² of shop. This one is ${area.toFixed(0)} m². ${spare > 0 ? "You have a space more than the home needs." : "The home needs every space you have, so ask if the shop must add one."}`, ...about(each) });
    }
    if (cars) out.push({ id: "shopCars", group: "comfort", label: "Customers' cars", status: "warning", line: "Customers who drive will stop on the road, because the cars in the plan are behind your own gate." });
  }
  if (n > 1 && (x2.homesPerHectare || x2.homesPerPlot)) {
    const r = (x2.homesPerPlot ?? x2.homesPerHectare)!, most = x2.homesPerPlot ? r.value : Math.max(1, Math.floor((plot / 10000) * r.value + 1e-6)), ok = n <= most;
    out.push({
      id: "homesOnPlot", group: "planning", label: "Homes on this plot", status: ok ? "pass" : "warning",
      line: `${x2.homesPerPlot ? `${set.state} allows ${s(most, "home")} on a plot in these areas as a rule.` : `${set.state} allows up to ${r.value} homes on a hectare, which is ${most} on this plot.`} This plan has ${n}.${ok ? "" : rooms1 && x2.tenementCars ? " Tenement housing has a rule of its own, but it keeps the ground floor for cars as a rule, and these rooms are on the ground floor. Ask the planning office before you spend money." : " Ask the planning office before you spend money."}`,
      rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note },
    });
  }
  if (rooms1 && p.brief.features.includes("septic")) out.push({ id: "sharedSeptic", group: "comfort", label: "One septic tank for all", status: "warning", line: `The septic tank and soakaway serve all ${n} homes, and we draw and price one common size. Have an engineer work out the size before you dig.` });
  if (rooms1) {
    out.push({ id: "roomsToLet", group: "planning", label: "Rooms to let", status: "warning", line: `Many streets and estates do not allow ${n} homes on one plot. Ask the planning office before you spend money, and read your title papers.` });
    out.push({ id: "ownDoor", group: "comfort", label: "Ways out", status: "pass", line: "Every room has its own front door on the ground floor. If the windows have burglar bars, make one open from the inside." });
  }
  if (flats) {
    out.push({ id: "twoHomes", group: "planning", label: "Two homes on one plot", status: "warning", line: "Not every street or estate allows two homes on one plot. Ask the planning office before you spend money, and read your title papers." });
    const second = x2.secondStair, one = "The upstairs flat has one way out: down the shared stairs, past the front of the flat below.";
    out.push({
      id: "secondStair", group: "planning", label: "Stairs to the flat upstairs", status: second ? "pass" : "warning",
      line: second ? `One home is upstairs, so one staircase is enough. A second is needed for ${second.value} or more.` : `${one} We found no figure for ${place}, so ask the planning office and the fire service if that is enough.`,
      ...(second ? { rule: { status: second.status, source: second.source, url: second.url, checked: second.checked, note: second.note } } : {}),
    });
  }
  if (x.wellGap !== null) {
    const r = set.rules.wellToSoakaway;
    out.push({
      id: "wellToSoakaway", group: "planning", label: "Borehole and soakaway", status: "warning",
      line: `The borehole is ${m(x.wellGap)} from the septic tank or soakaway${x.wellGap >= r.value ? "" : `. Some health guides ask for ${r.value} m`}. We found no Nigerian figure, so ask a hydrogeologist.`,
      rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note },
    });
  }

  const add = (id: string, label: string, status: CheckStatus, line: string, r?: Rule) => out.push({ id, group: r ? "planning" : "comfort", label, status, line, ...(r ? { rule: { status: r.status, source: r.source, url: r.url, checked: r.checked, note: r.note } } : {}) });
  const drain = drainGap(p);
  if (drain !== null) {
    const own = x2.drainGap, ask = own?.value ?? DRAIN_GAP, ok = drain >= ask - 0.005, fact = ok ? `The septic tank and soakaway are at least ${m(drain)} from every building and the fence.` : `The septic tank or soakaway is only ${m(drain)} from a building or the fence.`;
    add("drainGap", "Septic tank and soakaway", ok ? "pass" : own ? "fail" : "warning", ok ? fact : own ? `${fact} At least ${m(ask)} is needed.` : `${fact} We found no figure for ${place}, but Anambra's regulations ask for ${m(ask)}. Ask your engineer before you dig.`, own);
  }
  const mine = askedRooms(p), ft = (n: number) => { const i = Math.floor(n / 0.0254 + 0.5); return `${Math.floor(i / 12)} ft${i % 12 ? ` ${i % 12} in` : ""}`; };
  if (mine.length) {
    const miss = mine.filter((r) => !r.ok);
    add("asked", "Sizes you asked for", miss.length ? "fail" : "pass", miss.length ? `${list(miss.map((r) => r.name))} came out smaller than you asked.` : `You asked for at least: ${askedText(p.brief)}. Drawn: ${mine.map((r) => `${r.name.toLowerCase()} ${ft(Math.min(r.w, r.h))} x ${ft(Math.max(r.w, r.h))}`).join(", ")}.`);
  }
  const total = x.crossVent.length + x.oneSided.length;
  // The rule does not say how a cross breeze is measured, and an open door gives some. So this asks, and does not fail the plan.
  if (x.oneSided.length && x2.crossVentilation) add("air", "Cross-ventilation", "warning", `${x.crossVent.length} of ${total} ${rooms1 ? "" : "main "}rooms have windows on two sides. The regulations ask for cross-ventilation in every main room, so ask the planning office about ${list(x.oneSided)}.`, x2.crossVentilation);
  else if (x.oneSided.length) add("air", "Cross-ventilation", x.oneSided.length > total / 2 ? "warning" : "pass", `${x.crossVent.length} of ${total} ${rooms1 ? "" : "main "}rooms have windows on two sides. ${list(x.oneSided)} ${many(x.oneSided) ? "rely" : "relies"} on an open door for a cross breeze.`);
  else add("air", "Cross-ventilation", "pass", rooms1 ? "Every room has windows on two sides." : "The living room and every bedroom have windows on two sides.");
  if (!p.brief.northKnown) add("west", "West sun", "warning", "You have not set north, so we cannot tell which rooms get the hot afternoon sun.");
  else if (x.westBeds.length) add("west", "West sun", "warning", `${list(x.westBeds)} ${many(x.westBeds) ? "face" : "faces"} west only. Shade the windows with deep hoods, fins or trees.`);
  else add("west", "West sun", "pass", `No ${rooms1 ? "room" : "bedroom"} depends on a west-facing window.`);
  if (x.generatorGap !== null) add("generator", "Generator", x.generatorGap >= 5 ? "pass" : "warning", `${m(x.generatorGap)} from the nearest ${rooms1 ? "window of a room" : "bedroom window"}. ${x.generatorGap >= 5 ? "Exhaust must still point away from every window." : "Fumes can kill, so point the exhaust away from windows and use a quiet housing."}`);
  const wc = main.storeys.some((st) => st.rooms.some((r) => r.id === "vwc"));
  if (!rooms1) add("visitors", "Visitors' route", wc ? "pass" : "warning", wc ? "Visitors reach the living room and a toilet without passing a bedroom." : "Visitors reach the living room without passing a bedroom, but there is no visitors' toilet.");
  add("baths", "Bathroom air", x.mechanical.length ? "warning" : "pass", x.mechanical.length ? `${list(x.mechanical)} ${many(x.mechanical) ? "have" : "has"} no window, so an extractor fan is needed.` : "Every bathroom and toilet has a window.");
  if (!p.brief.features.includes("septic")) add("waste", "Waste water", "warning", "You did not ask for a septic tank and soakaway. Most Nigerian streets have no public sewer, so find out before you leave them out.");
  const beds = main.storeys.reduce((a, st) => a + st.rooms.filter((r) => isBed(r.type)).length, 0);
  const pairs = Math.round((x.wetGroups / Math.max(1, x.wetRooms)) * 100);
  add("pipes", "Pipe runs", pairs >= 60 ? "pass" : "warning", pairs >= 60 ? `${x.wetGroups} of ${x.wetRooms} wet rooms share a wall or stack, which keeps pipes short.` : `Only ${x.wetGroups} of ${x.wetRooms} wet rooms share a wall or stack, so plumbing for these ${beds} ${rooms1 ? "rooms" : "bedrooms"} costs more.`);
  return out;
}

export const countChecks = (c: Check[]) => ({ pass: c.filter((q) => q.status === "pass").length, warning: c.filter((q) => q.status === "warning").length, fail: c.filter((q) => q.status === "fail").length });
