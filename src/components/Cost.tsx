"use client";
import Link from "next/link";
import { useMemo } from "react";
import type { Plan } from "@/engine/model";
import { ADJUST, DEFAULTS, estimate, NOT_A_QUOTE, notCounted, quantity, range, rateText, usualGround, type Choices } from "@/cost/estimate";
import { FINISH_INFO, FINISHES } from "@/cost/prices";
import { setChoices, useChoices } from "@/lib/costChoices";
import { Button, Choice, Notice, Tick } from "./ui";
import { Icon } from "./icons";

export const costText = (p: Plan, c: Choices) => { const e = estimate(p, c); return { range: range(e.total), basis: `${FINISH_INFO[c.finish].name} finish, ${e.priced} prices` }; };

export function Cost({ plan }: { plan: Plan }) {
  const c = useChoices(), e = useMemo(() => estimate(plan, c), [plan, c]);
  const biggest = Math.max(...e.stages.map((s) => s.low + s.high));
  const changed = c.ground !== null || c.finish !== DEFAULTS.finish || c.run !== DEFAULTS.run || c.fence !== DEFAULTS.fence || c.adjust !== 0;
  return (
    <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
      <section aria-labelledby="cost-head" className="[&_button]:scroll-mt-20 [&_input]:scroll-mt-20">
        <h2 id="cost-head" className="text-2xl">Rough building cost</h2>
        <p className="nums sticky top-0 z-10 -mx-1 mt-1 bg-white px-1 py-1.5 text-[2.125rem] font-bold leading-tight tracking-tight shadow-[0_8px_8px_-4px_white]" aria-live="polite" data-testid="cost-total">{range(e.total)}</p>
        <p className="nums mt-1 text-muted">{FINISH_INFO[c.finish].name} finish, {e.place}, at {e.priced} prices{c.adjust ? `, ${c.adjust > 0 ? "raised" : "lowered"} by ${Math.abs(c.adjust)}%` : ""}.</p>
        <dl className="nums mt-4 divide-y divide-hairline border-y border-hairline">
          {[["The buildings", range(e.house)], ["Per m² of floor", range(e.perM2)], ["The compound", range(e.compound)]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt>{k}</dt><dd className="whitespace-nowrap font-semibold">{v}</dd></div>)}
        </dl>
        <div className="mt-4"><Notice tone="warn" title={NOT_A_QUOTE}><p>Prices published in Nigeria disagree widely, and they move every month. Use this to compare plans and to see if your budget is close. A quantity surveyor (QS) can price the real job.</p></Notice></div>

        <h3 className="mt-9 text-xl">Change what we assumed</h3>
        <p className="mt-1 text-muted">The same choices apply to every plan you open on this device.</p>
        <div className="mt-4 space-y-6">
          <Choice legend="Finish" name="finish" value={c.finish} options={FINISHES.map((f) => ({ value: f, label: FINISH_INFO[f].name }))} onChange={(finish) => setChoices({ finish })} hint={FINISH_INFO[c.finish].hint} />
          <Choice legend="The land" name="ground" value={e.ground} options={[{ value: "firm", label: "Firm and dry" }, { value: "wet", label: "Wet or sand-filled" }]} onChange={(g) => setChoices({ ground: g === usualGround(plan.brief.ruleSet) ? null : g })} hint="Wet land nearly doubles the groundwork. A soil test tells you which you have." />
          <Choice legend="Who runs the work" name="run" value={c.run} options={[{ value: "builder", label: "A builder" }, { value: "own", label: "We hire the workers" }]} onChange={(run) => setChoices({ run })} />
          <Tick checked={c.fence} onChange={(fence) => setChoices({ fence })} label="Include the fence and main gate" hint="Untick this if your land is already fenced" />
          <div role="group" aria-labelledby="adjust-label">
            <p id="adjust-label" className="font-semibold">Raise or lower every price</p>
            <p className="mb-2 text-[0.95rem] text-muted">For when prices near you are different, or have moved since {e.priced}.</p>
            <div className="flex items-center gap-2">
              <Button className="w-14 text-xl" aria-label={`Lower prices by ${ADJUST.step}%`} disabled={c.adjust <= ADJUST.min} onClick={() => setChoices({ adjust: c.adjust - ADJUST.step })}>−</Button>
              <output className="nums min-w-24 text-center text-xl font-bold" aria-live="polite">{c.adjust > 0 ? "+" : c.adjust < 0 ? "−" : ""}{Math.abs(c.adjust)}%</output>
              <Button className="w-14 text-xl" aria-label={`Raise prices by ${ADJUST.step}%`} disabled={c.adjust >= ADJUST.max} onClick={() => setChoices({ adjust: c.adjust + ADJUST.step })}>+</Button>
            </div>
          </div>
          {changed && <Button onClick={() => setChoices(DEFAULTS)}>Go back to our assumptions</Button>}
        </div>
      </section>

      <section aria-labelledby="cost-parts">
        <h2 id="cost-parts" className="text-2xl">Where the money goes</h2>
        <p className="mt-1 text-muted">Amounts are measured from this plan. Tap a part to see how we got there.</p>
        <ul className="nums mt-3 divide-y divide-hairline border-y border-hairline">
          {e.stages.map((s) => (
            <li key={s.key}>
              <details className="group">
                <summary className="block py-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-start justify-between gap-3"><span className="flex items-start gap-1.5 font-semibold leading-snug"><span className="mt-0.5 transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"><Icon name="next" size={17} /></span>{s.name}</span><span className="whitespace-nowrap font-semibold leading-snug">{range(s)}</span></span>
                  <span aria-hidden="true" className="mt-2 block h-1.5 rounded-control bg-hover"><span className="block h-full rounded-control bg-slate" style={{ width: `${((s.low + s.high) / biggest) * 100}%` }} /></span>
                </summary>
                <ul className="pb-3">
                  {s.lines.map((l) => (
                    <li key={l.key} className="border-t border-hairline py-2 text-[0.98rem]">
                      <p className="flex items-baseline justify-between gap-3"><span>{l.label}</span><span className="whitespace-nowrap text-right font-semibold">{range(l)}</span></p>
                      <p className="text-[0.95rem] text-muted">{quantity(l)} at {rateText(l.rate)}{l.unit === "each" ? " each" : ""}.{l.status === "unverified" && <span className="font-semibold text-warning"> Unverified price</span>}</p>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
          <li className="flex items-baseline justify-between gap-3 py-3"><span>{c.run === "builder" ? "Builder's costs, profit and VAT" : "Running the site yourselves"}</span><span className="whitespace-nowrap font-semibold">{range(e.running)}</span></li>
          <li className="flex items-baseline justify-between gap-3 py-3"><span>Kept aside for surprises, 15%</span><span className="whitespace-nowrap font-semibold">{range(e.contingency)}</span></li>
          <li className="flex items-baseline justify-between gap-3 border-t-2! border-fg! py-3 text-lg font-bold"><span>Total</span><span className="text-right">{range(e.total)}</span></li>
        </ul>
        <p className="mt-3 text-[0.95rem] text-muted">&quot;Unverified price&quot; means we worked it out from other figures or set our own allowance. <Link href="/prices/" className="link">See every price and its source</Link></p>

        <h3 className="mt-8 text-xl">Not counted here</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">{notCounted(e).map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
    </div>
  );
}
