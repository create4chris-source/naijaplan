"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Result } from "@/engine/generate";
import type { Brief, Plan } from "@/engine/model";
import { checkPlan, countChecks } from "@/engine/checks";
import { storeySheet } from "@/draw/storey";
import { DRAW_FONT, toSvg } from "@/draw/svg";
import { facts } from "@/lib/schedule";
import { houseText, nb, plotText, plural, sqm, stateText } from "@/lib/words";
import { useChoices } from "@/lib/costChoices";
import { costText } from "./Cost";
import { Button, Notice, Sheet } from "./ui";
import { Safety } from "./Shell";
import { buttonClass } from "./buttons";
import { Icon } from "./icons";

export const CheckCount = ({ plan }: { plan: Plan }) => {
  const c = useMemo(() => countChecks(checkPlan(plan)), [plan]);
  return <><span className="whitespace-nowrap">{c.pass} pass</span>{c.warning > 0 && <>, <span className="whitespace-nowrap">{plural(c.warning, "warning")}</span></>}{c.fail > 0 && <>, <span className="whitespace-nowrap text-fail">{c.fail} fail</span></>}</>;
};

const bestOf = (p: Plan) => [["Best feature", p.bestFeature, "tick", "text-pass"], ["Main compromise", p.compromise, "minus", "text-warning"]] as const;

function Option({ plan, n, href, alone }: { plan: Plan; n: number; href: string; alone: boolean }) {
  const svg = useMemo(() => toSvg(storeySheet(plan, plan.buildings[0]!, plan.buildings[0]!.storeys[0]!, true), { font: DRAW_FONT, title: `Ground floor plan, ${plan.concept.name}` }), [plan]);
  const f = facts(plan);
  const cells: [string, React.ReactNode][] = [["Built-up", sqm(f.builtUp)], ["Plot covered", `${(f.coverage * 100).toFixed(0)}%`], ["Checks", <CheckCount key="c" plan={plan} />]];
  return (
    <li className={`flex min-w-0 shrink-0 snap-center flex-col overflow-hidden rounded-sheet bg-white shadow-sheet ${alone ? "w-full lg:grid lg:grid-cols-[1.2fr_1fr]" : "w-[86%] sm:w-[24rem] lg:w-auto lg:shrink"}`}>
      <a href={href} tabIndex={-1} aria-hidden="true" className={`block p-4 pb-2 [&_svg]:mx-auto [&_svg]:h-[clamp(14rem,34svh,24rem)] [&_svg]:w-full ${alone ? "lg:[&_svg]:h-[32rem]" : ""}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex flex-1 flex-col p-4 pt-2">
        <h2 className="text-[1.375rem]">{plan.concept.name}</h2>
        <dl className="nums mt-3 grid grid-cols-[auto_auto_1fr] gap-x-5">{cells.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[0.8125rem] leading-snug text-muted">{k}</dt><dd className="font-bold leading-snug">{v}</dd></div>)}</dl>
        <dl className="mb-4 mt-4 space-y-2.5 border-t border-hairline pt-3.5 text-[0.9375rem] leading-snug">
          {bestOf(plan).map(([k, v, icon, tone]) => <div key={k} className="grid grid-cols-[1.25rem_1fr] gap-x-2"><dt className={`contents ${tone}`}><Icon name={icon} size={20} /><span className="font-semibold">{k}</span></dt><dd className="col-start-2">{nb(v)}</dd></div>)}
        </dl>
        <a href={href} className={buttonClass("main", "mt-auto w-full")}>Open plan {n}</a>
      </div>
    </li>
  );
}

/** One table for all the plans, with the rough cost, so the cards can stay short. */
function Compare({ plans, hrefs }: { plans: Plan[]; hrefs: string[] }) {
  const choices = useChoices(), all = plans.map((p) => ({ p, f: facts(p), cost: costText(p, choices) }));
  const rows: [string, React.ReactNode[]][] = [
    ["Built-up area", all.map((x) => sqm(x.f.builtUp))], ["Plot covered", all.map((x) => `${(x.f.coverage * 100).toFixed(0)}%`)],
    ["Checks", all.map((x) => <CheckCount key="c" plan={x.p} />)], ["Rough building cost", all.map((x) => <span key="r" data-testid="compare-cost">{x.cost.range}</span>)],
  ];
  return (
    <>
      <table className="w-full table-fixed border-collapse text-left text-[0.9375rem] leading-snug">
        <thead><tr className="align-bottom"><td className="w-[24%]" />{plans.map((p, i) => <th key={p.id} scope="col" className="px-1.5 pb-3 font-bold [overflow-wrap:anywhere]">{p.concept.name}<a href={hrefs[i]} className="link mt-1 flex min-h-11 items-center font-semibold">Open<span className="sr-only"> {p.concept.name}</span></a></th>)}</tr></thead>
        <tbody>{rows.map(([k, v]) => <tr key={k} className="border-t border-hairline align-top"><th scope="row" className="py-3 pr-1.5 font-normal text-muted">{k}</th>{v.map((x, i) => <td key={i} className="px-1.5 py-3 font-semibold">{x}</td>)}</tr>)}</tbody>
      </table>
      <p className="mt-3 text-[0.9375rem] text-muted">{all[0]!.cost.basis}. A rough guide, not a quotation.</p>
    </>
  );
}

/** Phones: one plan at a time, moved by the browser's own sideways scrolling. Wide screens: side by side. */
function Options({ plans, optionHref }: { plans: Plan[]; optionHref: (key: string) => string }) {
  const list = useRef<HTMLOListElement>(null), [at, setAt] = useState(0), [compare, setCompare] = useState(false);
  const n = plans.length, hrefs = plans.map((p) => optionHref(p.concept.key));
  useEffect(() => {
    // The plan nearest the middle is the one on show. On a tablet two fit at once, so "in view" is not enough.
    const el = list.current!, mid = (c: Element) => { const r = c.getBoundingClientRect(); return r.left + r.width / 2; };
    let queued = 0;
    const look = () => { queued = 0; const centre = mid(el), far = [...el.children].map((c) => Math.abs(mid(c) - centre)); setAt(far.indexOf(Math.min(...far))); };
    const ask = () => { queued ||= requestAnimationFrame(look); };
    el.addEventListener("scroll", ask, { passive: true });
    return () => { el.removeEventListener("scroll", ask); cancelAnimationFrame(queued); };
  }, [n]);
  const go = (i: number) => { const el = list.current!, c = el.children[i] as HTMLElement; el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); };
  const arrow = "press grid size-12 place-items-center rounded-control bg-raised shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-hover disabled:text-line disabled:shadow-[inset_0_0_0_1px_var(--hairline)]";
  return (
    <>
      <ol ref={list} className={`relative -mx-4 flex gap-3 px-4 pb-7 pt-4 lg:mx-0 lg:grid lg:gap-5 lg:overflow-visible lg:px-0 ${n > 1 ? "swipe" : ""} ${n === 3 ? "lg:grid-cols-3" : n === 2 ? "lg:max-w-[52rem] lg:grid-cols-2" : ""}`}>
        {plans.map((p, i) => <Option key={p.id} plan={p} n={i + 1} href={hrefs[i]!} alone={n === 1} />)}
      </ol>
      {n > 1 && (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 lg:hidden">
            <button type="button" className={arrow} aria-label="Previous plan" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="back" /></button>
            <p className="nums min-w-16 text-center font-semibold" aria-live="polite">{at + 1} of {n}</p>
            <button type="button" className={arrow} aria-label="Next plan" disabled={at === n - 1} onClick={() => go(at + 1)}><Icon name="next" /></button>
          </div>
          <Button className="ml-auto lg:ml-0" onClick={() => setCompare(true)}><Icon name="table" />Compare</Button>
          <Sheet open={compare} onClose={() => setCompare(false)} title={`Compare the ${n} plans`}><Compare plans={plans} hrefs={hrefs} /></Sheet>
        </div>
      )}
    </>
  );
}

/** While the engine works: the outline of a plan, in the place where the first one will land. */
export function Working() {
  return (
    <div>
      <div role="status"><h1 className="text-[1.75rem] md:text-4xl">Drawing your plans</h1><p className="mt-1.5 text-muted">We try hundreds of layouts and keep the ones that pass.</p></div>
      <div className="mt-5 h-1 overflow-hidden rounded-control bg-hover" aria-hidden="true"><div className="sweep h-full w-1/3 bg-fg" /></div>
      <div aria-hidden="true" className="mt-5 grid h-[24rem] max-w-[24rem] place-items-center rounded-sheet bg-white p-10 shadow-sheet"><svg viewBox="0 0 120 150" className="h-full text-hair" fill="none" stroke="currentColor" strokeWidth="4"><path d="M10 10h100v130H10zM10 60h55M65 10v90M65 100h45M40 60v80" /></svg></div>
    </div>
  );
}

export function Results({ brief, result, confirmed, olderEngine, optionHref, onEdit, onTry }: { brief: Brief; result: Result; confirmed: boolean; olderEngine: boolean; optionHref: (key: string) => string; onEdit: (step: number) => void; onTry: (b: Brief) => void }) {
  const line = <p className="nums mt-1 flex items-center justify-between gap-4 leading-snug text-muted sm:justify-start"><span>{houseText(brief)} on {plotText(brief)}, {stateText(brief)}</span><button type="button" className="link inline-flex min-h-11 shrink-0 items-center" onClick={() => onEdit(0)}>Change</button></p>;
  if (!result.ok) return (
    <div className="max-w-2xl">
      <h1 className="text-[1.75rem] md:text-4xl">{result.title}</h1>
      {line}
      <ul className="mt-4 space-y-3 rounded-sheet bg-raised p-4 shadow-rest md:p-5">{result.reasons.map((r) => <li key={r} className="grid grid-cols-[1.5rem_1fr] gap-2"><span className="mt-0.5 text-warning"><Icon name="warn" size={20} /></span><span>{nb(r)}</span></li>)}</ul>
      {result.suggestions.length > 0 && (
        <section className="mt-9">
          <h2 className="text-2xl">What would fit</h2>
          <p className="mt-1 text-muted">We tested each of these on your plot.</p>
          <ul className="mt-4 space-y-3">{result.suggestions.map((s) => (
            <li key={s.label} className="rounded-sheet bg-raised p-4 shadow-rest sm:flex sm:items-center sm:justify-between sm:gap-6"><div><p className="text-lg font-bold leading-snug tracking-tight">{s.label}</p><p className="mt-0.5 text-muted">{s.why}</p></div><Button look="main" className="mt-3 w-full shrink-0 sm:mt-0 sm:w-auto" onClick={() => onTry(s.brief)}>Draw this<span className="sr-only">: {s.label}</span></Button></li>
          ))}</ul>
        </section>
      )}
      <Button className="mt-6" onClick={() => onEdit(0)}><Icon name="back" />Change my details</Button>
    </div>
  );
  const n = result.plans.length;
  return (
    <div>
      <h1 className="text-[1.75rem] md:text-4xl">{n === 1 ? "One plan that fits your land" : `${n === 2 ? "Two" : "Three"} plans that fit your land`}</h1>
      {line}
      <div className="mt-1 space-y-2 empty:hidden">
        {olderEngine && <Notice tone="warn">This link was made with an earlier version of NaijaPlan, so these plans may differ from the ones the sender saw.</Notice>}
        {!confirmed && <Notice tone="warn">Check the plot size against your survey plan before you share these.</Notice>}
        {result.note && <Notice>{result.note}</Notice>}
      </div>
      <Options plans={result.plans} optionHref={optionHref} />
      <Safety className="mt-6 max-w-[52rem] rounded-sheet px-4 py-3" />
    </div>
  );
}
