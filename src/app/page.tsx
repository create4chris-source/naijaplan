import type { Viewport } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FT, type Plan } from "@/engine/model";
import { buildable } from "@/engine/geometry";
import { checkPlan, countChecks } from "@/engine/checks";
import { siteSheet } from "@/draw/site";
import { storeySheet } from "@/draw/storey";
import { DRAW_FONT } from "@/draw/svg";
import type { Drawing } from "@/draw/list";
import { decide } from "@/hero/mode";
import { heroData } from "@/hero/data";
import { groundDrawings } from "@/hero/ground";
import { sample, samplePlans } from "@/hero/sample";
import { Stage } from "@/hero/Stage";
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

export default function Home() {
  const plans = samplePlans(), plan = plans[0]!, code = encodeBrief(sample), ground = groundDrawings(plan, `Ground floor plan of a ${houseText(sample)} on ${plotText(sample)}`);
  return (
    <div data-theme="dark">
      <Header />
      <main id="main">
        <script dangerouslySetInnerHTML={{ __html: `(${decide.toString()})()` }} />
        <Stage data={heroData(plan)} box={{ x0: ground.x0, y1: ground.y1, w: ground.w }} ground={<><div dangerouslySetInnerHTML={{ __html: ground.land }} /><div dangerouslySetInnerHTML={{ __html: ground.floor }} /></>}>
          <h1 id="title" className="text-[clamp(2.75rem,11.5vw,5.5rem)] leading-none tracking-[-0.035em]">Draw the house your plot can take</h1>
          <p className="mt-4 max-w-[26rem] text-[1.0625rem] leading-snug text-muted lg:mt-6 lg:text-xl">Give us your land and your rooms. Get up to three floor plans, free.</p>
          <Start className="mt-5 lg:mt-8" />
        </Stage>
        <Plots />
        <Three plans={plans} code={code} />
        <Rules plan={plan} />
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
    <section aria-labelledby="plots" className={`${WIDE} pb-24 pt-8 lg:grid lg:grid-cols-[1fr_1.35fr] lg:items-end lg:gap-16 lg:pb-36 lg:pt-32`}>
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
      <div className={`${WIDE} lg:grid lg:grid-cols-[auto_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-24`}>
        <div className="lg:col-start-2">
          <h2 id="fits" className="display">Checked against the rules</h2>
          <p className="mt-4 max-w-[28rem] text-[1.0625rem] text-muted lg:text-xl">The house stays inside the copper line. For Lagos, Ekiti and Anambra it comes from <Link href="/rules/" className="link reach">published rules</Link>. Anywhere else we start from Lagos figures, and you type in your own.</p>
        </div>
        <div className="site-view relative -mx-4 mt-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:mt-0 [&_.setback]:absolute [&_.setback]:inset-0 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full lg:[&_svg]:h-[88svh] lg:[&_svg]:min-h-[40rem] lg:[&_svg]:w-auto">
          <Sheet id="site" d={d} title="Site plan of the example house, with its setback line" />
          <div dangerouslySetInnerHTML={{ __html: line }} />
        </div>
        <ul className="checked mt-8 lg:col-start-2">
          {SHOWN.map((id) => checks.find((c) => c.id === id)!).map((c) => <li key={c.id} className="flex items-center justify-between gap-4 max-[17rem]:flex-col max-[17rem]:items-start max-[17rem]:gap-2 border-b border-edge/40 py-3 text-[1.0625rem] font-semibold"><span>{c.label}</span><Chip ok={c.status === "pass"} /></li>)}
          <li className="nums pt-4 text-muted">{n.pass} pass, {plural(n.warning, "warning")}</li>
        </ul>
      </div>
    </section>
  );
}
const Chip = ({ ok }: { ok: boolean }) => <span className={`inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 text-[0.9375rem] font-bold leading-none ${ok ? "bg-pass-tint text-pass" : "bg-warning-tint text-warning"}`}><Icon name={ok ? "tick" : "warn"} size={16} />{ok ? "Pass" : "Warning"}</span>;

function TakeAway({ plan }: { plan: Plan }) {
  return (
    <section aria-labelledby="get" className={`${WIDE} py-24 lg:py-40`}>
      <div className="grid gap-y-10 lg:grid-cols-[1.1fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-24">
        <h2 id="get" className="display lg:col-start-2">What you take away</h2>
        <figure className="relative pb-24 sm:pb-20 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pdf-page.webp" alt="First page of the PDF: the site plan, plot details and safety notice" width={760} height={1075} loading="lazy" className="paper w-[86%] shadow-[0_30px_60px_-20px_rgb(5_11_22/0.9)]" />
          <figcaption className="absolute bottom-0 right-0 w-[82%] max-w-[23rem] rounded-sheet bg-hover p-4 shadow-[0_20px_40px_-16px_rgb(5_11_22/0.9)]">
            <p className="flex items-center gap-2 font-bold"><Icon name="chat" />PDF and WhatsApp link</p>
            <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted [overflow-wrap:anywhere]">My house: {nb(`${houseText(sample)} on ${plotText(sample)}, ${sqm(facts(plan).builtUp)}`)}. See the plan: naijaplan.pages.dev<wbr />/design</p>
          </figcaption>
        </figure>
        <div className="lg:col-start-2 lg:self-end lg:pb-20">
          <h3 className="mb-4 text-3xl tracking-[-0.03em] lg:text-4xl">Works with no network</h3>
          <OfflineCard />
        </div>
      </div>
    </section>
  );
}

function Straight() {
  return (
    <section aria-labelledby="talk" className={`${WIDE} pb-8`}>
      <h2 id="talk" className="text-xl text-muted lg:text-2xl">Straight talk</h2>
      <ul className="mt-5 space-y-5 text-[min(1.75rem,13vw)] font-bold leading-[1.12] tracking-[-0.03em] sm:text-4xl lg:mt-8 lg:space-y-6 lg:text-6xl">
        <li>No foundations or structure.</li>
        <li>No planning approval.</li>
        <li>No replacement for your architect.</li>
      </ul>
      <Safety className="mt-10 max-w-[44rem] rounded-sheet p-4 !text-base lg:mt-14" />
      <Start className="mt-6 w-full sm:w-auto" />
    </section>
  );
}
