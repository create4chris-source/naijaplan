import type { Viewport } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FT, HABITABLE, type Plan } from "@/engine/model";
import { DEFAULTS, estimate, range } from "@/cost/estimate";
import { phases } from "@/cost/phases";
import { buildable } from "@/engine/geometry";
import { checkPlan, countChecks } from "@/engine/checks";
import { siteSheet } from "@/draw/site";
import { storeySheet } from "@/draw/storey";
import { DRAW_FONT } from "@/draw/svg";
import type { Drawing } from "@/draw/list";
import { decide } from "@/hero/mode";
import { heroData } from "@/hero/data";
import { groundDrawings } from "@/hero/ground";
import { PARTS } from "@/hero/line";
import { sample, samplePlans } from "@/hero/sample";
import { Stage, type HeroFacts } from "@/hero/Stage";
import { encodeBrief } from "@/lib/share";
import { facts } from "@/lib/schedule";
import { houseText, nb, plotText, plural, sqm } from "@/lib/words";
import { dark } from "@/theme/colours";
import { START } from "@/components/BriefForm.defaults";
import { OfflineCard } from "@/components/OfflineCard";
import { Footer, Header, Safety } from "@/components/Shell";
import { buttonClass } from "@/components/buttons";
import { Icon } from "@/components/icons";

export const viewport: Viewport = { themeColor: dark.midnight };

const PLOTS = [[50, 100], [60, 120], [100, 100]] as const;
const WIDE = "mx-auto w-full max-w-6xl px-4";
/** The checks people ask about first, in this order. */
const SHOWN = ["setbackFront", "setbackSide", "maxCoverage", "parkingPerDwelling", "wellToSoakaway"];

/** One drawing from /drawings.svg. */
const Sheet = ({ id, d, title }: { id: string; d: Drawing; title: string }) => <svg viewBox={`0 0 ${+(d.x1 - d.x0).toFixed(3)} ${+(d.y1 - d.y0).toFixed(3)}`} role="img" aria-label={title} fontFamily={DRAW_FONT}><use href={`/drawings.svg#${id}`} /></svg>;
const Start = ({ className = "" }: { className?: string }) => <Link href="/design/" className={buttonClass("main", `min-h-14 px-6 text-lg ${className}`)}>Draw my plans<Icon name="next" /></Link>;

/** The three lines under the rising house. All measured from the example plan. */
function heroFacts(p: Plan): HeroFacts {
  const rooms = p.buildings[0]!.storeys.flatMap((s) => s.rooms), count = (ok: (t: (typeof rooms)[number]["type"]) => boolean) => rooms.filter((r) => ok(r.type)).length;
  return [`${plotText(p.brief)} in this example`, `${plural(count((t) => HABITABLE.has(t)), "room")} and ${plural(count((t) => t === "bath"), "bathroom")}`, `${sqm(facts(p).builtUp)} built up, on ${plural(p.buildings[0]!.storeys.length, "floor")}`].map(nb) as HeroFacts;
}

export default function Home() {
  const plans = samplePlans(), plan = plans[0]!, code = encodeBrief(sample), ground = groundDrawings(plan, `Ground floor plan of a ${houseText(sample)} on ${plotText(sample)}`);
  return (
    <div data-theme="dark">
      <Header />
      <main id="main">
        <script dangerouslySetInnerHTML={{ __html: `(${decide.toString()})()` }} />
        <Stage data={heroData(plan)} facts={heroFacts(plan)} box={{ x0: ground.x0, y1: ground.y1, w: ground.w }} ground={<><div dangerouslySetInnerHTML={{ __html: ground.land }} /><div dangerouslySetInnerHTML={{ __html: ground.floor }} /></>}>
          <h1 id="title" className="text-[clamp(2.75rem,11.5vw,5.5rem)] leading-none tracking-[-0.035em]">Draw the house your plot can take</h1>
          <p className="mt-4 max-w-[26rem] text-[1.0625rem] leading-snug text-muted lg:mt-6 lg:text-xl">Give us your land and your rooms. Get up to three floor plans, free.</p>
          <Start className="mt-5 lg:mt-8" />
        </Stage>
        <Plots />
        <Three plans={plans} code={code} />
        <Rules plan={plan} />
        <Costs plan={plan} code={code} />
        <TakeAway plan={plan} />
        <Straight />
      </main>
      <Footer notice={false} />
    </div>
  );
}

/** The plots stand on one road at one scale, so you can see which is wider and which goes further back. */
function Plots() {
  return (
    <section aria-labelledby="plots" className={`${WIDE} pb-24 pt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-end lg:gap-16 lg:pb-36 lg:pt-20`}>
      <h2 id="plots" className="display lg:self-start">How big is your land?</h2>
      <div className="mt-10 lg:mt-0">
        <ul className="flex items-end gap-2.5 max-[20rem]:flex-col max-[20rem]:items-stretch sm:gap-4">
          {PLOTS.map(([w, d]) => (
            <li key={w + d} style={{ "--w": w } as CSSProperties} className="min-w-0 flex-[var(--w)_1_0] max-[20rem]:flex-none">
              <Link href={`/design/#from=${encodeBrief({ ...START, plot: { kind: "rect", width: w * FT, depth: d * FT, unit: "ft" } })}`} style={{ "--shape": `${w} / ${d}` } as CSSProperties} className="press flex aspect-[var(--shape)] origin-bottom max-[20rem]:aspect-auto max-[20rem]:min-h-14 max-[20rem]:flex-row max-[20rem]:items-center flex-col justify-between rounded-t-control bg-act p-2.5 text-[1.0625rem] font-bold leading-tight text-on-act no-underline hover:bg-act-lift sm:p-4 sm:text-2xl">
                <span>{w} x <span className="whitespace-nowrap">{d} ft</span></span><Icon name="next" />
              </Link>
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="h-3 bg-hover" />
        <Link href="/design/" className={buttonClass("plain", "mt-4 min-h-14 w-full text-lg")}>Another size</Link>
      </div>
    </section>
  );
}

/** Three white sheets that pile up on a phone and climb into a row on a wide screen. */
function Three({ plans, code }: { plans: Plan[]; code: string }) {
  return (
    <section aria-labelledby="three" className={`${WIDE} pb-24 lg:pb-40`}>
      <h2 id="three" className="display">Three plans, one plot</h2>
      <ol className="pile mt-10 space-y-6 lg:mt-14 lg:grid lg:grid-cols-3 lg:gap-6 lg:space-y-0">
        {plans.map((p, i) => (
          <li key={p.concept.key} style={{ "--i": i } as CSSProperties} className="lg:!static">
            <Link href={`/design/#plan=${code}&o=${p.concept.key}`} className="paper press-tone block overflow-hidden no-underline shadow-[0_-10px_30px_-12px_rgb(5_11_22/0.7)]">
              <span className="flex min-h-15 flex-col justify-center border-b border-hair px-4 py-1.5 leading-snug lg:min-h-18"><span className="font-bold lg:text-lg">{p.concept.name}</span><span className="nums text-[0.9375rem] text-slate">{sqm(facts(p).builtUp)}, {p.buildings[0]!.storeys.length} floors</span></span>
              <span className="block p-3 [&_svg]:mx-auto [&_svg]:h-[min(27rem,62svh)] [&_svg]:max-w-full"><Sheet id={p.concept.key} d={storeySheet(p, p.buildings[0]!, p.buildings[0]!.storeys[0]!, true)} title={`Ground floor: ${p.concept.name}`} /></span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Rules({ plan }: { plan: Plan }) {
  const d = siteSheet(plan), z = buildable(plan), checks = checkPlan(plan), n = countChecks(checks), x = z.x - d.x0, y = d.y1 - z.y - z.h;
  // The same line the site plan shows, on its own so it can draw itself.
  const line = `<svg viewBox="0 0 ${d.x1 - d.x0} ${d.y1 - d.y0}" class="setback" aria-hidden="true"><path pathLength="1" d="M${x} ${y + z.h}V${y}H${x + z.w}V${y + z.h}Z" fill="none" stroke="${dark.copper}" stroke-width=".16"/></svg>`;
  return (
    <section aria-labelledby="fits" className="bg-raised py-20 lg:py-32">
      <div className={`${WIDE} lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-[min(6rem,8vw)]`}>
        <div className="lg:col-start-2">
          <h2 id="fits" className="display">Checked against the rules</h2>
          <p className="mt-4 max-w-[28rem] text-[1.0625rem] text-muted lg:text-xl">The house stays inside the copper line. For Lagos, Ekiti and Anambra it comes from <Link href="/rules/" className="link reach">published rules</Link>. Anywhere else we start from Lagos figures, and you type in your own.</p>
        </div>
        <div className="site-view relative -mx-4 mt-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:mt-0 [&_.setback]:absolute [&_.setback]:inset-0 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full lg:[&_svg]:h-[88svh] lg:[&_svg]:min-h-[640px] lg:[&_svg]:w-auto">
          <Sheet id="site" d={d} title="Site plan of the example house, with its setback line" />
          <div dangerouslySetInnerHTML={{ __html: line }} />
        </div>
        <ul className="checked mt-8 lg:col-start-2">
          {SHOWN.map((id) => checks.find((c) => c.id === id)!).map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-edge/40 py-3 text-[1.0625rem] font-semibold"><span className="min-w-0 flex-[1_1_8rem]">{c.label}</span><Chip ok={c.status === "pass"} /></li>)}
          <li className="nums pt-4 text-muted">{n.pass} pass, {plural(n.warning, "warning")}</li>
        </ul>
      </div>
    </section>
  );
}
const Chip = ({ ok }: { ok: boolean }) => <span className={`inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 text-[0.9375rem] font-bold leading-none ${ok ? "bg-pass-tint text-pass" : "bg-warning-tint text-warning"}`}><Icon name={ok ? "tick" : "warn"} size={16} />{ok ? "Pass" : "Warning"}</span>;

/** One line draws itself through the building stages. The figures are worked out when the site is built, the same way as on the Cost tab. */
function Costs({ plan, code }: { plan: Plan; code: string }) {
  const e = estimate(plan, DEFAULTS), ps = phases(plan, e), unsure = ps.filter((p) => p.unsure).length;
  return (
    <section aria-labelledby="cost" className={`${WIDE} pt-20 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16 lg:pt-32`}>
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2 id="cost" className="display">What it may cost</h2>
        <p className="mt-4 max-w-[28rem] text-[1.0625rem] text-muted lg:mt-6 lg:text-xl">The example house from foundation to compound, at {e.priced} prices. <strong className="font-semibold text-fg">This is a rough range, not a quotation.</strong></p>
      </div>
      <div className="mt-10 lg:mt-0">
        <ol role="list" className="oneline nums">
          {ps.map((p) => (
            <li key={p.key}>
              <span aria-hidden="true" className="oneline-rail"><span className="oneline-part"><svg viewBox="0 0 64 64"><path d={PARTS[p.key]} /><path pathLength="1" d={PARTS[p.key]} /></svg></span><span className="oneline-run" /></span>
              <span className="oneline-words"><span className="text-[1.0625rem] font-semibold leading-snug lg:text-xl">{p.name}</span> <span className="text-2xl font-bold leading-tight tracking-tight lg:text-3xl">{range(p)}</span></span>
            </li>
          ))}
        </ol>
        <div className="oneline-sum" aria-hidden="true" />
        <p className="nums mt-5"><span className="block text-[1.0625rem] font-semibold leading-snug lg:text-xl">All {ps.length} stages</span> <span className="block text-[min(2.5rem,11vw)] font-bold leading-tight tracking-[-0.03em] lg:text-6xl">{range(e.total)}</span></p>
        <p className="mt-3 max-w-[34rem] text-muted">Standard finish, {e.place}. Land, permits and fees are extra.{unsure > 0 && ` In ${unsure} of the ${ps.length} stages, most of the money rests on prices we could not verify.`}</p>
        <Link href={`/design/#plan=${code}&o=${plan.concept.key}`} className={buttonClass("plain", "mt-6 min-h-14 w-full py-2 text-lg sm:w-auto sm:px-6")}>Open this example plan<Icon name="next" /></Link>
        <p className="mt-3 text-muted">Then tap Cost to see what is in each stage.</p>
      </div>
    </section>
  );
}

function TakeAway({ plan }: { plan: Plan }) {
  return (
    <section aria-labelledby="get" className={`${WIDE} py-24 lg:py-40`}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-24">
        <h2 id="get" className="display lg:col-start-2">What you take away</h2>
        <div className="lg:col-start-1 lg:row-span-3 lg:row-start-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pdf-page.webp" alt="First page of the PDF: the site plan, plot details and safety notice" width={760} height={1075} loading="lazy" className="paper w-[86%] shadow-[0_30px_60px_-20px_rgb(5_11_22/0.9)] lg:w-full" />
        </div>
        {/* On a phone the message lies over the foot of the page. On a wide screen it stands under the heading. */}
        <div className="relative -mt-[4.5rem] ml-auto w-[82%] max-w-[23rem] rounded-sheet bg-hover p-4 shadow-[0_20px_40px_-16px_rgb(5_11_22/0.9)] lg:col-start-2 lg:ml-0 lg:mt-0 lg:w-full lg:max-w-[36rem]">
          <p className="flex items-center gap-2 font-bold"><Icon name="chat" />PDF and WhatsApp link</p>
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted [overflow-wrap:anywhere]">My house: {nb(`${houseText(sample)} on ${plotText(sample)}, ${sqm(facts(plan).builtUp)}`)}. See the plan: naijaplan.pages.dev<wbr />/design</p>
        </div>
        {/* The button drops to its own line when the words are too large to share one. */}
        <div className="lg:col-start-2 lg:mt-6 [&_li]:flex-wrap [&_li>p]:min-w-0 [&_li>p]:flex-[1_1_6rem]">
          <h3 className="mb-4 text-3xl tracking-[-0.03em] lg:text-4xl">Works with no network</h3>
          <OfflineCard />
        </div>
      </div>
    </section>
  );
}

function Straight() {
  return (
    <section aria-labelledby="talk" className={`${WIDE} pb-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16`}>
      <h2 id="talk" className="display">Straight talk</h2>
      <div className="mt-10 lg:mt-0">
        <ul className="space-y-5 text-[min(1.75rem,13vw)] font-bold leading-[1.12] tracking-[-0.03em] sm:text-4xl lg:space-y-6">
          <li>No foundations or structure.</li>
          <li>No planning approval.</li>
          <li>No replacement for your architect.</li>
        </ul>
        <Safety className="mt-10 max-w-[44rem] rounded-sheet p-4 !text-base" />
        <Start className="mt-6 w-full sm:w-auto" />
      </div>
    </section>
  );
}
