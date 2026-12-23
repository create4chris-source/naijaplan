"use client";
import { useMemo } from "react";
import type { Result } from "@/engine/generate";
import type { Brief, Plan } from "@/engine/model";
import { checkPlan, countChecks } from "@/engine/checks";
import { storeySheet } from "@/draw/storey";
import { toSvg } from "@/draw/svg";
import { facts } from "@/lib/schedule";
import { DISCLAIMER, houseText, nb, plotText, plural, sqm, stateText } from "@/lib/words";
import { useChoices } from "@/lib/costChoices";
import { costText } from "./Cost";
import { Button, Notice } from "./ui";
import { buttonClass } from "./buttons";
import { Icon } from "./icons";

export const CheckCount = ({ plan }: { plan: Plan }) => {
  const c = useMemo(() => countChecks(checkPlan(plan)), [plan]);
  return <>{c.pass} pass{c.warning ? `, ${plural(c.warning, "warning")}` : ""}{c.fail ? <span className="text-oxide-deep">, {c.fail} fail</span> : ""}</>;
};

function Option({ plan, n, href }: { plan: Plan; n: number; href: string }) {
  const svg = useMemo(() => toSvg(storeySheet(plan, plan.buildings[0]!, plan.buildings[0]!.storeys[0]!, true), { font: "var(--font-sans)", title: `Ground floor plan, ${plan.concept.name}` }), [plan]);
  const f = facts(plan), choices = useChoices(), cost = costText(plan, choices);
  const cells: [string, React.ReactNode][] = [["Built-up area", sqm(f.builtUp)], ["Plot covered", `${(f.coverage * 100).toFixed(0)}%`], ["Checks", <CheckCount key="c" plan={plan} />]];
  return (
    <li className="flex min-w-0 flex-col border-[1.5px] border-ink bg-sheet shadow-sheet">
      <a href={href} tabIndex={-1} aria-hidden="true" className="block p-3 [&_svg]:mx-auto [&_svg]:h-[21rem] [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex flex-1 flex-col border-t-[1.5px] border-ink">
        <div className="flex-1 space-y-3 p-4">
          <h2 className="text-2xl">{plan.concept.name}</h2>
          <p>{plan.concept.idea}</p>
          <dl className="space-y-2 text-[0.98rem]">
            <div><dt className="font-semibold text-roof">Best feature</dt><dd>{nb(plan.bestFeature)}</dd></div>
            <div><dt className="font-semibold text-oxide">Main compromise</dt><dd>{nb(plan.compromise)}</dd></div>
          </dl>
        </div>
        <dl className="nums grid grid-cols-[1fr_1fr_1.35fr] divide-x divide-rule border-t border-rule text-[0.95rem]">{cells.map(([k, v]) => <div key={k} className="min-w-0 px-3 py-2"><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold leading-snug">{v}</dd></div>)}</dl>
        <dl className="nums border-t border-rule px-3 py-2 text-[0.95rem]"><dt className="text-sm text-soft">Rough building cost</dt><dd><span className="font-semibold">{cost.range}</span><span className="block text-sm text-soft">{cost.basis}</span></dd></dl>
        <a href={href} className={buttonClass("main", "m-3 mt-2")}>Open plan {n}<Icon name="next" /></a>
      </div>
    </li>
  );
}

const Skeleton = () => (
  <li aria-hidden="true" className="border-[1.5px] border-rule bg-sheet">
    <div className="grid h-[22.5rem] place-items-center p-8"><svg viewBox="0 0 120 150" className="h-full text-trace-deep" fill="none" stroke="currentColor" strokeWidth="4"><path d="M10 10h100v130H10zM10 60h55M65 10v90M65 100h45M40 60v80" /></svg></div>
    <div className="space-y-3 border-t border-rule p-4"><div className="h-6 w-2/3 bg-trace" /><div className="h-4 bg-trace" /><div className="h-4 w-4/5 bg-trace" /></div>
  </li>
);

export function Working() {
  return (
    <div>
      <div role="status" className="mb-6"><h1 className="text-3xl">Drawing your plans</h1><p className="mt-1 text-soft">We try hundreds of layouts and keep the ones that pass. Older phones may need a few more seconds.</p></div>
      <div className="dim sweep mb-6" />
      <ul className="grid gap-6 md:grid-cols-3"><Skeleton /><Skeleton /><Skeleton /></ul>
    </div>
  );
}

export function Results({ brief, result, confirmed, olderEngine, optionHref, onEdit, onTry }: { brief: Brief; result: Result; confirmed: boolean; olderEngine: boolean; optionHref: (key: string) => string; onEdit: (step: number) => void; onTry: (b: Brief) => void }) {
  const line = <p className="nums mt-1 text-soft">{houseText(brief)} on {plotText(brief)}, {stateText(brief)}. <button type="button" className="inline-flex min-h-8 items-center font-semibold text-ink underline" onClick={() => onEdit(0)}>Change</button></p>;
  if (!result.ok) return (
    <div className="max-w-2xl">
      <h1 className="text-3xl">{result.title}</h1>
      {line}
      <ul className="mt-5 space-y-3">{result.reasons.map((r) => <li key={r} className="border-t border-rule pt-3">{nb(r)}</li>)}</ul>
      {result.suggestions.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl">What would fit</h2>
          <p className="mt-1 text-soft">We tested each of these on your plot.</p>
          <ul className="mt-4 space-y-3">{result.suggestions.map((s) => (
            <li key={s.label} className="border-[1.5px] border-ink bg-sheet p-4 sm:flex sm:items-center sm:justify-between sm:gap-6"><div><p className="font-head text-lg font-semibold leading-snug">{s.label}</p><p className="text-soft">{s.why}</p></div><Button look="main" className="mt-3 w-full sm:mt-0 sm:w-auto" onClick={() => onTry(s.brief)}>Draw this<span className="sr-only">: {s.label}</span></Button></li>
          ))}</ul>
        </section>
      )}
      <Button className="mt-6" onClick={() => onEdit(0)}><Icon name="back" />Change my details</Button>
    </div>
  );
  const n = result.plans.length;
  return (
    <div>
      <h1 className="text-3xl">{n === 1 ? "One plan that fits your land" : `${n === 2 ? "Two" : "Three"} plans that fit your land`}</h1>
      {line}
      <div className="mt-4 space-y-3 empty:hidden">
        {olderEngine && <Notice tone="warn">This link was made with an earlier version of NaijaPlan, so these plans may differ from the ones the sender saw.</Notice>}
        {!confirmed && <Notice tone="warn">Check the plot size against your survey plan before you share these. A small difference can change what fits.</Notice>}
        {result.note && <Notice>{result.note}</Notice>}
      </div>
      <ol className="mt-6 grid gap-6 md:grid-cols-3">{result.plans.map((p, i) => <Option key={p.id} plan={p} n={i + 1} href={optionHref(p.concept.key)} />)}</ol>
      <p className="mt-6 max-w-prose font-semibold text-oxide-deep">{DISCLAIMER}</p>
    </div>
  );
}
