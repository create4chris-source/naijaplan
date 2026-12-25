/** The PDF pack: site plan, floor plans, room schedule, rough cost, checks and assumptions, on A4. */
import { askedText } from "@/engine/sizes";
import type { Plan } from "@/engine/model";
import { checkPlan } from "@/engine/checks";
import { siteSheet } from "@/draw/site";
import { storeySheet } from "@/draw/storey";
import type { Drawing } from "@/draw/list";
import { effectiveRules } from "@/rules";
import { DEFAULTS, estimate, NOT_A_QUOTE, notCounted, quantity, range, type Choices } from "@/cost/estimate";
import { phases } from "@/cost/phases";
import { FINISH_INFO, monthsOld, OLD_PRICES } from "@/cost/prices";
import { schedule, facts } from "@/lib/schedule";
import { compass, DISCLAIMER, FEATURE_INFO, houseText, plotOther, plotText, plural, sqft, sqm, stateText } from "@/lib/words";
import { shareUrl } from "@/lib/share";
import { light, status } from "@/theme/colours";
import { Page, wrap, writePdf } from "./pdf";

const W = 595.28, H = 841.89, M = 28, FOOT = 74;
const INK = light.ink, SOFT = light.slate, RED = light.copperDeep, RULE = light.hair;
const PT = 72 / 0.0254; // points in a real metre

/** One line for each document behind the checks, naming every regulation we used from it. Figures someone typed in have no document. */
export function sources(p: Plan): { text: string; url: string }[] {
  const by = new Map<string, { base: string; parts: Set<string>; url: string; checked: string }>();
  for (const { rule: r } of checkPlan(p)) if (r && r.status !== "edited") {
    const [, base, part] = /^(.*?)(?:, (?:regulation|schedule) (.*))?$/.exec(r.source.replace(/\.$/, ""))!, key = `${r.url} ${base}`, had = by.get(key) ?? { base: base!, parts: new Set(), url: r.url, checked: r.checked };
    if (part) had.parts.add(`${/, schedule /.test(r.source) ? "schedule " : ""}${part.replace(/, page .*/, "")}`);
    if (r.checked > had.checked) had.checked = r.checked;
    by.set(key, had);
  }
  return [...by.values()].map((x) => ({ url: x.url, text: `${x.base}${x.parts.size ? `, regulation${x.parts.size > 1 ? "s" : ""} ${[...x.parts].join(", ")}` : ""}. Checked ${x.checked}.` }));
}
const SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];
const TINT = { pass: status.pass, warning: status.warning, fail: status.fail };

export interface PackOptions { name: string; origin: string; date: Date; cost?: Choices; /** Draw the furniture on the floor plans. */ loose?: boolean }

export async function planPdf(p: Plan, o: PackOptions): Promise<Uint8Array<ArrayBuffer>> {
  const pages: { page: Page; title: string; scale: string }[] = [];
  const sheet = (title: string, scale = "") => { const page = new Page(W, H); pages.push({ page, title, scale }); return page; };
  const plan = (title: string, d: Drawing, top: number) => {
    const w = d.x1 - d.x0, h = d.y1 - d.y0, availW = W - 2 * M - 16, availH = top - M - FOOT - 12;
    const scale = SCALES.find((s) => (w * PT) / s <= availW && (h * PT) / s <= availH) ?? Math.ceil(Math.max((w * PT) / availW, (h * PT) / availH));
    const page = sheet(title, `1:${scale} at A4`), k = PT / scale;
    return { page, draw: () => page.drawing(d, M + 8 + (availW - w * k) / 2, M + FOOT + 6 + (availH - h * k) / 2, k) };
  };
  const b = p.brief, fact = facts(p), rules = effectiveRules(b);

  // Sheet 1: what this is, then the site plan.
  const top = H - M - 14;
  // The words on the left can run to more lines than usual. The drawing then starts lower.
  const half = (W - 2 * M - 36) / 2, linesOf = (t: string, w: number, size: number) => wrap(t, w, size).length * size * 1.35;
  const featureY = Math.max(86, 57 + linesOf(p.concept.idea, half, 8.6) + 5);
  const headH = Math.max(118, featureY + linesOf(p.bestFeature, half - 62, 7.8) + linesOf(p.compromise, half - 62, 7.8));
  const s1 = plan("Site plan", siteSheet(p), top - headH);
  {
    const g = s1.page, x2 = M + 12 + half + 12;
    g.text(M + 12, top - 10, o.name, 17, { bold: true });
    g.text(M + 12, top - 25, `${houseText(b)} on ${plotText(b)} (${plotOther(b)}), ${stateText(b)}`, 9.5, { fill: SOFT });
    let y = top - 44;
    g.text(M + 12, y, p.concept.name, 11, { bold: true });
    y = g.para(M + 12, y - 13, half, p.concept.idea, 8.6, { fill: SOFT });
    y = top - 44;
    const row = (k: string, v: string) => { g.text(x2, y, k, 8.6, { fill: SOFT }); g.text(x2 + half, y, v, 8.6, { bold: true, anchor: "end" }); g.line(x2, y - 4, x2 + half, y - 4, RULE, 0.4); y -= 13.5; };
    row("Total built-up area", `${sqm(fact.builtUp)} (${sqft(fact.builtUp)})`);
    row("Plot covered", `${(fact.coverage * 100).toFixed(1)}% of ${sqm(fact.plot)}`);
    row("House front faces", b.northKnown ? compass(p.frontBearing) : "north not set");
    row("Parking", plural(b.parking, "space"));
    let z = top - featureY;
    g.text(M + 12, z, "Best feature", 7.6, { bold: true, fill: TINT.pass });
    z = g.para(M + 12 + 62, z, half - 62, p.bestFeature, 7.8);
    g.text(M + 12, z - 1, "Compromise", 7.6, { bold: true, fill: RED });
    g.para(M + 12 + 62, z - 1, half - 62, p.compromise, 7.8);
    s1.draw();
  }

  for (const bl of p.buildings) for (const s of bl.storeys) plan(bl.kind === "main" ? s.name : bl.name, storeySheet(p, bl, s, false, o.loose), top).draw();

  // Room schedule, in two columns when there are many rooms.
  {
    let g = sheet("Room schedule"), y = top - 8;
    const xs = [M + 12, M + 270, M + 390, W - M - 12];
    g.text(M + 12, y, "Room schedule", 14, { bold: true });
    y = g.para(M + 12, y - 15, W - 2 * M - 24, "Sizes are clear inside sizes, from wall face to wall face, before plaster and tiles.", 8.6, { fill: SOFT }) - 6;
    for (const fl of schedule(p)) {
      if (y < M + FOOT + 60) { g = sheet("Room schedule"); y = top - 8; }
      g.rect(M + 8, y - 5, W - 2 * M - 16, 17, { fill: light.wash });
      g.text(xs[0]!, y, fl.title, 9.5, { bold: true });
      g.text(xs[3]!, y, `${sqm(fl.gross)} to outside walls`, 8.6, { anchor: "end", fill: SOFT });
      y -= 17;
      for (const r of fl.rows) {
        if (y < M + FOOT + 14) { g = sheet("Room schedule"); y = top - 8; }
        g.text(xs[0]!, y, r.name, 8.8); g.text(xs[2]!, y, r.size, 8.8, { anchor: "end" }); g.text(xs[3]!, y, `${r.area.toFixed(1)} m²`, 8.8, { anchor: "end" });
        g.line(M + 8, y - 4, W - M - 8, y - 4, RULE, 0.35);
        y -= 13.2;
      }
      y -= 8;
    }
    g.text(xs[0]!, y, "Total built-up area, porches included", 9.5, { bold: true });
    g.text(xs[3]!, y, `${sqm(fact.builtUp)} (${sqft(fact.builtUp)})`, 9.5, { bold: true, anchor: "end" });
  }

  // Rough cost, in the order the work is done. The user's own money is never printed, because this goes to builders. The groundwork and frame are money only, by floor area.
  {
    let g = sheet("Rough cost"), y = top - 8;
    const e = estimate(p, o.cost ?? DEFAULTS), c = e.choices, xs = [M + 12, M + 330, W - M - 12];
    const need = (h: number) => { if (y - h < M + FOOT + 6) { g = sheet("Rough cost"); y = top - 8; } };
    g.text(xs[0]!, y, `Rough building cost: ${range(e.total)}`, 14, { bold: true });
    y = g.para(xs[0]!, y - 15, W - 2 * M - 24, `${NOT_A_QUOTE}. ${FINISH_INFO[c.finish].name} finish, ${e.place}, at ${e.priced} prices${c.adjust ? `, ${c.adjust > 0 ? "raised" : "lowered"} by ${Math.abs(c.adjust)}%` : ""}. ${e.ground === "wet" ? "Wet or sand-filled land" : "Firm, dry land"}. ${c.run === "builder" ? "Run by a builder" : "Workers hired by the family"}. The buildings come to about ${range(e.perM2)} for each m² of floor. Published prices disagree widely, so ask a quantity surveyor to price the real job.${monthsOld(new Date()) >= OLD_PRICES ? ` These prices were ${monthsOld(new Date())} months old when this was made, so expect to pay more.` : ""}`, 8.6, { fill: SOFT }) - 6;
    const row = (a: string, b: string, v: string, bold = false) => { need(13); g.text(xs[0]!, y, a, 8.6, { bold }); if (b) g.text(xs[1]!, y, b, 8.6, { anchor: "end", fill: SOFT }); g.text(xs[2]!, y, v, 8.6, { anchor: "end", bold }); g.line(M + 8, y - 3.2, W - M - 8, y - 3.2, RULE, 0.35); y -= 11; };
    const left = notCounted(e).map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join("; ");
    const notes = [`* Unverified: worked out from other figures, or our own allowance. Every price and its source: ${o.origin}/prices/`, `Not counted: ${left}.`];
    const under = notes.reduce((h, t) => h + wrap(t, W - 2 * M - 24, 7.6).length * 9.2 + 2, 0);
    phases(p, e).forEach((s, i, all) => {
      // The total and the notes stay with the last stage, so no page holds a stray line.
      need(i === all.length - 1 ? s.lines.length * 11 + 64 + under : 44);
      g.rect(M + 8, y - 4, W - 2 * M - 16, 14, { fill: light.wash });
      g.text(xs[0]!, y, `${i + 1}. ${s.name}`, 9, { bold: true }); g.text(xs[2]!, y, range(s), 9, { bold: true, anchor: "end" });
      if (i) g.text(xs[1]! + 14, y, `${range(s.soFar)} so far`, 8, { anchor: "end", fill: SOFT });
      y -= 13;
      for (const l of s.lines) row(`${l.label}${l.status === "unverified" ? " *" : ""}`, quantity(l), range(l));
      row(c.run === "builder" ? "Builder's costs and surprises" : "Running the site, and surprises", "", range(s.extra));
      y -= 2;
    });
    row("Total", "", range(e.total), true);
    row(`${c.run === "builder" ? "Builder's costs, profit and VAT" : "Running the site yourselves"} (in the total)`, "", range(e.running));
    row("Kept aside for surprises, 15% (in the total)", "", range(e.contingency));
    y -= 1;
    for (const t of notes) y = g.para(xs[0]!, y, W - 2 * M - 24, t, 7.6, { fill: SOFT, lead: 9.2 }) - 2;
  }

  // Checks.
  {
    let g = sheet("Planning checks"), y = top - 8;
    const lineW = W - 2 * M - 24 - 172;
    const head = (t: string, sub: string) => { g.text(M + 12, y, t, 14, { bold: true }); y = g.para(M + 12, y - 15, W - 2 * M - 24, sub, 8.6, { fill: SOFT }) - 8; };
    const need = (h: number) => { if (y - h < M + FOOT + 6) { g = sheet("Planning checks"); y = top - 8; } };
    head("Checks", "These are early checks to help you ask the right questions. Passing them is not planning approval.");
    for (const c of checkPlan(p)) {
      const lines = wrap(c.line, lineW, 8.6), h = Math.max(1, lines.length) * 11 + 9;
      need(h);
      g.text(M + 12, y, c.status === "pass" ? "Pass" : c.status === "warning" ? "Warning" : "Fail", 8.6, { bold: true, fill: TINT[c.status] });
      g.text(M + 62, y, c.label, 8.6, { bold: true });
      let yy = y;
      for (const l of lines) { g.text(M + 184, yy, l, 8.6); yy -= 11; }
      g.line(M + 8, y - h + 10.5, W - M - 8, y - h + 10.5, RULE, 0.35);
      y -= h;
    }
    y -= 10;
    need(150);
    g.text(M + 12, y, "Assumptions", 14, { bold: true });
    y -= 16;
    const S = p.plot.kind === "quad" ? p.plot.margins : p.setbacks, notes = [
      b.plot.kind === "quad"
        ? `Plot sides: ${plotText(b)}, going round from the road: road, right, back, left. The shape comes from these lengths and ${typeof b.plot.sides.corner === "number" ? `the distance from the front left to the back right corner, ${b.plot.sides.corner.toFixed(2)} m` : `a square corner at the front ${b.plot.sides.corner}`}. That makes ${sqm(fact.plot)}. The house is drawn square to the road. Compare the area, shape and beacons with your survey plan before anyone designs further.`
        : `Plot of ${plotText(b)}, taken as a plain rectangle. Confirm the size, shape and beacons on your survey plan before anyone designs further.`,
      `Setbacks used: ${S.front} m front, ${S.rear} m rear, ${S.left} m left, ${S.right} m right. Coverage limit used: ${Math.round(p.maxCoverage * 100)}%.`,
      `Rules used: ${rules.set.label}. ${rules.set.note}`,
      ...(b.northKnown ? [] : ["North was not set, so sun and breeze have not been judged."]),
      `Walls drawn at 225 mm outside and 150 mm inside. Ceilings ${+p.buildings[0]!.storeys[0]!.ceiling.toFixed(2)} m.${p.buildings[0]!.stairs.map((x) => ` Stairs drawn with ${x.risers} risers of ${Math.round(x.riser * 1000)} mm and ${Math.round(x.going * 1000)} mm treads.`).join("")}`,
      ...(p.site.some((i) => ["borehole", "septic", "soakaway", "generator"].includes(i.kind)) ? ["The positions of the borehole, septic tank, soakaway and generator are suggestions. Soil, water table and neighbours' wells decide the real ones."] : []),
      "No structure is shown. A structural engineer decides how the building stands up.",
      ...p.notes,
      ...(b.features.length ? [`Asked for: ${b.features.map((x) => (x === "bq" ? "boys' quarters" : FEATURE_INFO[x].name.toLowerCase())).join(", ")}.`] : []),
      ...(askedText(b) ? [`Smallest room sizes asked for: ${askedText(b)}.`] : []),
    ];
    for (const n of notes) { const h = wrap(n, W - 2 * M - 40, 8.6).length * 11 + 4; need(h); g.circleBullet(M + 16, y + 2.8); y = g.para(M + 26, y, W - 2 * M - 40, n, 8.6, { lead: 11 }) - 4; }
    const from = sources(p);
    y -= 8; need(20 + from.length * 26);
    g.text(M + 12, y, "Where the figures come from", 10.5, { bold: true });
    y -= 14;
    for (const r of from) { need(36); y = g.para(M + 12, y, W - 2 * M - 24, r.text, 8, { lead: 10 }); const w = g.text(M + 12, y, r.url, 7.4, { fill: SOFT }); g.link(M + 12, y - 2, w, 9, r.url); y -= 14; }
  }

  // Frame and title block, last, because each sheet shows the total.
  const url = shareUrl(o.origin, b, p.concept.key, p.edits);
  const date = o.date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  pages.forEach(({ page: g, title, scale }, i) => {
    g.rect(M, M, W - 2 * M, H - 2 * M, { stroke: INK, width: 1 });
    const y1 = M + FOOT - 16, c1 = W - M - 190, c2 = W - M - 82;
    g.line(M, y1, W - M, y1, INK, 1);
    g.line(c1, M, c1, y1, INK, 0.6); g.line(c2, M, c2, y1, INK, 0.6);
    let nm = o.name;
    while (nm.length > 8 && wrap(nm, c1 - M - 20, 10.5, true).length > 1) nm = `${nm.slice(0, -4).trim()}...`;
    g.text(M + 8, y1 - 13, nm, 10.5, { bold: true });
    g.para(M + 8, y1 - 25, c1 - M - 16, DISCLAIMER, 7.4, { bold: true, fill: RED, lead: 9 });
    g.text(M + 8, M + 6, "Made with NaijaPlan. Open this plan online", 7, { fill: SOFT });
    g.link(M + 8, M + 3, 145, 10, url);
    g.text(c1 + 8, y1 - 12, "Drawing", 6.8, { fill: SOFT }); g.text(c1 + 8, y1 - 23, title, 9.2, { bold: true });
    g.text(c1 + 8, y1 - 37, "Date", 6.8, { fill: SOFT }); g.text(c1 + 8, y1 - 48, date, 8.4);
    g.text(c2 + 8, y1 - 12, "Sheet", 6.8, { fill: SOFT }); g.text(c2 + 8, y1 - 23, `${i + 1} of ${pages.length}`, 9.2, { bold: true });
    if (scale) { g.text(c2 + 8, y1 - 37, "Scale", 6.8, { fill: SOFT }); g.text(c2 + 8, y1 - 48, scale, 8.4); }
  });
  return writePdf(pages.map((x) => x.page), { title: `${o.name}: ${p.concept.name}`, subject: DISCLAIMER });
}
