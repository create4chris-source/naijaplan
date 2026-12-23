import Link from "next/link";
import { generate } from "@/engine/generate";
import { FT, type Brief } from "@/engine/model";
import { checkPlan, countChecks } from "@/engine/checks";
import { siteSheet } from "@/draw/site";
import { storeySheet } from "@/draw/storey";
import { toSvg } from "@/draw/svg";
import { encodeBrief } from "@/lib/share";
import { facts } from "@/lib/schedule";
import { DISCLAIMER, houseText, plotText, sqm } from "@/lib/words";
import { START } from "@/components/BriefForm.defaults";
import { OfflineCard } from "@/components/OfflineCard";
import { Footer, Header, Main } from "@/components/Shell";
import { buttonClass } from "@/components/buttons";
import { Icon } from "@/components/icons";

/** Drawn by the engine when the site is built, so the picture is always a real result. */
const sample: Brief = { ...START, houseType: "duplex", bedrooms: 4, ensuites: 3, northKnown: true, north: 0, features: ["visitorsToilet", "store", "familyLounge", "septic", "borehole", "generator"] };
const PLOTS = [[50, 100], [60, 120], [100, 100]] as const;

export default function Home() {
  const r = generate(sample);
  if (!r.ok) throw new Error("The sample brief must always produce plans");
  const plan = r.plans[0]!, main = plan.buildings[0]!, f = facts(plan), c = countChecks(checkPlan(plan)), code = encodeBrief(sample);
  const svg = (d: Parameters<typeof toSvg>[0], title: string) => ({ __html: toSvg(d, { font: "var(--font-sans)", title }) });
  const cells = [["House", houseText(sample)], ["Plot", plotText(sample)], ["Built-up area", sqm(f.builtUp)], ["Checks", `${c.pass} pass, ${c.warning} warning${c.warning === 1 ? "" : "s"}`]];
  return (
    <>
      <Header />
      <Main>
        <div className="grid gap-x-12 gap-y-8 pb-10 pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pt-12">
          <section aria-labelledby="title" className="lg:pt-6">
            <h1 id="title" className="text-[2.5rem] leading-[1.03] tracking-[-0.01em] sm:text-6xl">Draw the house your plot can take</h1>
            <p className="mt-4 max-w-[34rem] text-lg">Tell us the size of your land and the rooms you want. You get up to three different floor plans that fit, with setbacks and coverage checked. It is free, and there is no sign-up.</p>
            <h2 className="mb-3 mt-7 text-xl">Start with your plot size</h2>
            <ul className="grid grid-cols-2 gap-2 sm:max-w-[34rem]">
              {PLOTS.map(([w, d]) => (
                <li key={w + d}><Link href={`/design/#from=${encodeBrief({ ...START, plot: { kind: "rect", width: w * FT, depth: d * FT, unit: "ft" } })}`} className={buttonClass(w === 50 ? "main" : "plain", "w-full flex-col !gap-0 py-2.5")}><span className="text-lg">{w} x {d} ft</span><span className={`nums text-sm font-normal ${w === 50 ? "text-white" : "text-muted"}`}>{(w * FT).toFixed(2)} x {(d * FT).toFixed(2)} m</span></Link></li>
              ))}
              <li><Link href="/design/" className={buttonClass("plain", "w-full flex-col !gap-0 py-2.5")}><span className="text-lg">Another size</span><span className="text-sm font-normal text-muted">feet or metres</span></Link></li>
            </ul>
          </section>
          <figure className="min-w-0 border-[1.5px] border-fg bg-raised shadow-sheet">
            <Link href={`/design/#plan=${code}&o=${plan.concept.key}`} className="block p-2 [&_svg]:mx-auto [&_svg]:max-h-[46rem] [&_svg]:w-full lg:[&_svg]:h-[35rem]" dangerouslySetInnerHTML={svg(storeySheet(plan, main, main.storeys[0]!), `Open this example: ground floor of a ${houseText(sample)}`)} />
            <figcaption className="border-t-[1.5px] border-fg">
              <dl className="nums grid grid-cols-2 divide-hairline text-[0.95rem] sm:grid-cols-4 sm:divide-x">{cells.map(([k, v]) => <div key={k} className="px-3 py-2"><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold leading-snug">{v}</dd></div>)}</dl>
              <p className="border-t border-hairline px-3 py-2.5 text-[0.95rem]">A real result, not a mock-up. <Link className="font-semibold underline" href={`/design/#plan=${code}`}>See all {r.plans.length} plans for this plot</Link></p>
            </figcaption>
          </figure>
        </div>

        <section aria-labelledby="get" className="grid gap-8 border-t-[1.5px] border-fg py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-14">
          <div>
            <h2 id="get" className="text-4xl">What you take away</h2>
            <dl className="mt-6 max-w-[42rem] divide-y divide-hairline border-y border-hairline">
              {[
                ["Plans that respect the land", "The house stays inside the setbacks and under the coverage limit for your state. If your rooms do not fit, we say why and show the closest thing that does."],
                ["Rooms that work for a Nigerian home", "Visitors reach the living room and toilet without passing a bedroom. The kitchen has a back door. There is room for the BQ, generator, borehole, tank and soakaway if you ask for them."],
                ["Something to hand over", "A PDF to scale with the site plan, each floor, room sizes and checks. Send the link on WhatsApp, or save the project and carry on later."],
              ].map(([k, v]) => <div key={k} className="py-4"><dt className="text-xl font-semibold">{k}</dt><dd className="mt-1">{v}</dd></div>)}
            </dl>
          </div>
          <figure className="mx-auto w-full max-w-sm self-start border-[1.5px] border-fg bg-raised p-2 md:max-w-none">
            <div className="[&_svg]:mx-auto [&_svg]:h-[31rem] [&_svg]:w-full" dangerouslySetInnerHTML={svg(siteSheet(plan), "Site plan of the same house on its plot")} />
            <figcaption className="border-t border-hairline px-1 pt-2 text-[0.95rem] text-muted">The same house on its plot. The dashed red line marks where you may build.</figcaption>
          </figure>
        </section>

        <section aria-labelledby="offline" className="border-t-[1.5px] border-fg py-12">
          <h2 id="offline" className="text-4xl">It works with no network</h2>
          <p className="mb-5 mt-4 max-w-prose text-lg">Open NaijaPlan once with data. After that you can draw plans, check them and make the PDF with no connection, even standing on the plot.</p>
          <OfflineCard />
        </section>

        <section aria-labelledby="not" className="border-t-[1.5px] border-fg py-12">
          <h2 id="not" className="text-4xl">What it will not do</h2>
          <div className="mt-4 max-w-prose space-y-4 text-lg">
            <p className="font-semibold text-fail">{DISCLAIMER}</p>
            <p>The drawings show no foundations or structure. The rules we hold for Lagos come from the 2019 state regulations. For other states the figures are marked unverified, and you can type in the right ones. <Link href="/rules/" className="font-semibold underline">See every figure and its source</Link>.</p>
          </div>
          <Link href="/design/" className={buttonClass("main", "mt-6 w-full text-lg sm:w-auto sm:px-8")}>Draw my plans<Icon name="next" /></Link>
        </section>
      </Main>
      <Footer />
    </>
  );
}
