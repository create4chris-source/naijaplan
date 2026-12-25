"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { homes, isRooms, type Plan } from "@/engine/model";
import { ADJUST, DEFAULTS, estimate, NOT_A_QUOTE, notCounted, quantity, range, rateText, usualGround, type Choices } from "@/cost/estimate";
import { firstJobs, phases, reach, reachText, readMoney, type Phase, type Reach } from "@/cost/phases";
import { FINISH_INFO, FINISHES, monthsOld, OLD_PRICES } from "@/cost/prices";
import { setChoices, setMoney, useChoices, useMoney } from "@/lib/costChoices";
import { Button, Choice, Notice, Tick } from "./ui";
import { Icon, type IconName } from "./icons";

export const costText = (p: Plan, c: Choices) => { const e = estimate(p, c); return { range: range(e.total), basis: `${FINISH_INFO[c.finish].name} finish, ${e.priced} prices` }; };

const REACH: Record<Reach, { word: string; icon: IconName; look: string }> = {
  yes: { word: "Covered", icon: "tick", look: "bg-pass-tint text-pass" }, maybe: { word: "Maybe", icon: "warn", look: "bg-warning-tint text-warning" }, no: { word: "Not yet", icon: "minus", look: "bg-hover text-muted" },
};

/** One stage. Its bar starts where the stage before it ended, so the list climbs to the total. The bar uses the higher prices. */
function Stage({ p, n, top, extra, has }: { p: Phase; n: number; top: number; extra: string; has?: { reach: Reach; filled: number } }) {
  const r = has && REACH[has.reach], pc = (x: number) => `${(x / top) * 100}%`;
  const weak = p.unsure ? <span className="text-[0.9375rem] font-semibold leading-snug text-warning">Mostly unverified prices</span> : null;
  return (
    <li>
      <details>
        <summary className="press-tone -mx-2 block rounded-control px-2 py-3.5 hover:bg-hover [&::-webkit-details-marker]:hidden">
          <span className="grid grid-cols-[1.25rem_1fr] gap-x-2">
            <span className="font-bold leading-snug text-muted">{n}</span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-bold leading-snug">{p.name}</span><span className="ml-auto whitespace-nowrap max-[14.5rem]:whitespace-normal font-bold leading-snug">{range(p)}</span></span>
              <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted">{p.ends}.</span>
              <span aria-hidden="true" className="relative mt-2.5 block h-2 rounded-[3px] bg-hover"><span className="absolute inset-y-0 overflow-hidden rounded-[3px] bg-line" style={{ left: pc(p.soFar.high - p.high), width: pc(p.high) }}>{has && <span className="stage-fill block h-full w-full bg-pass" style={{ transform: `scaleX(${has.filled})` }} />}</span></span>
              <span className="mt-2 flex min-h-6 items-center justify-between gap-3 text-[0.9375rem] leading-snug">
                {n > 1 ? <span className="text-muted">{range(p.soFar)} so far</span> : weak ?? <span className="text-muted">First stage</span>}
                <span className="flex items-center gap-1.5">{r && <span className={`inline-flex items-center gap-1 rounded-control px-2 py-1 text-[0.875rem] font-bold leading-none ${r.look}`}><Icon name={r.icon} size={16} />{r.word}</span>}<span className="turn text-muted"><Icon name="down" size={18} /></span></span>
              </span>
              {n > 1 && weak && <span className="mt-1 block">{weak}</span>}
            </span>
          </span>
        </summary>
        <ul className="pb-4 pl-7">
          {p.lines.map((l) => (
            <li key={l.key} className="border-t border-hairline py-2">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span>{l.label}</span><span className="ml-auto whitespace-nowrap max-[14.5rem]:whitespace-normal text-right font-semibold">{range(l)}</span></p>
              <p className="text-[0.9375rem] text-muted">{quantity(l)} at {rateText(l.rate)}{l.unit === "each" ? " each" : ""}.{l.status === "unverified" && <span className="font-semibold text-warning"> Unverified price</span>}</p>
            </li>
          ))}
          <li className="flex items-baseline justify-between gap-3 border-t border-hairline py-2"><span>{extra}</span><span className="whitespace-nowrap font-semibold">{range(p.extra)}</span></li>
        </ul>
      </details>
    </li>
  );
}

export function Cost({ plan }: { plan: Plan }) {
  const [age] = useState(() => monthsOld(new Date()));
  const c = useChoices(), { e, ps } = useMemo(() => { const x = estimate(plan, c); return { e: x, ps: phases(plan, x) }; }, [plan, c]);
  const typed = useMoney(), money = readMoney(typed), far = money === null ? null : reach(ps, money), says = money === null ? null : reachText(ps, money), jobs = firstJobs(e);
  const bad = typed.trim() !== "" && money === null, inMillions = !bad && !/[a-z]/i.test(typed) && (money === null || money !== Number(typed.replace(/[₦,\s]/g, "")));
  const changed = c.ground !== null || c.finish !== DEFAULTS.finish || c.run !== DEFAULTS.run || c.fence !== DEFAULTS.fence || c.adjust !== 0;
  // A shop earns by itself, so it would muddle the figure for each home.
  const n = homes(plan.brief), each = n > 1 && !plan.brief.features.includes("shop") ? { low: e.total.low / n, high: e.total.high / n } : null;
  const running = c.run === "builder" ? "Builder's costs, profit and VAT" : "Running the site yourselves";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 split:grid-cols-2 split:grid-rows-[auto_1fr]">
      <section aria-labelledby="cost-head">
        <h2 id="cost-head" className="text-2xl">Rough building cost</h2>
        <p className="nums mt-1.5 text-[2.125rem] font-bold leading-tight tracking-tight" aria-live="polite" data-testid="cost-total">{range(e.total)}</p>
        <p className="nums mt-1 text-muted">{FINISH_INFO[c.finish].name} finish, {e.place}, at {e.priced} prices{c.adjust ? `, ${c.adjust > 0 ? "raised" : "lowered"} by ${Math.abs(c.adjust)}%` : ""}. <button type="button" onClick={() => { const h = document.getElementById("assumed")!; h.focus({ preventScroll: true }); h.scrollIntoView(); }} className="link -my-3.5 py-3.5 split:hidden">Change this</button></p>
        {age >= OLD_PRICES && <div className="mt-4"><Notice tone="warn" title={`These prices are ${age} months old`}><p>Building prices have probably gone up since {e.priced}. Raise every price below until it matches what you hear near you.</p></Notice></div>}
        <dl className="nums mt-4 divide-y divide-hairline border-y border-hairline">
          {[["The buildings", range(e.house)], ["Per m² of floor", range(e.perM2)], ["The compound", range(e.compound)], ...(each ? [[isRooms(plan.brief) ? "Total for each room" : "Total for each flat", range(each)]] : [])].map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-4 py-2"><dt>{k}</dt><dd className="ml-auto whitespace-nowrap max-[14.5rem]:whitespace-normal font-semibold">{v}</dd></div>)}
        </dl>
        <div className="mt-4"><Notice tone="warn" title={NOT_A_QUOTE}><p>Prices published in Nigeria disagree widely, and they move every month. Use this to compare plans and to see if your budget is close. A quantity surveyor (QS) can price the real job.</p></Notice></div>
      </section>

      <section aria-labelledby="stages" className="split:col-start-2 split:row-span-2 split:row-start-1">
        <h2 id="stages" className="text-2xl">Build it in stages</h2>
        <p className="mt-1 text-muted">See how far your money goes before you start.</p>

        <div className="mt-4 rounded-sheet bg-page p-4">
          <label htmlFor="money" className="block text-lg font-bold tracking-tight">Money you have now</label>
          <div className="mt-2 flex min-h-13 items-center rounded-control bg-raised px-3 shadow-[inset_0_0_0_1px_var(--edge)] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-fg">
            <span aria-hidden="true" className="text-xl font-bold text-muted">₦</span>
            <input id="money" value={typed} onChange={(x) => setMoney(x.target.value)} inputMode="decimal" autoComplete="off" maxLength={20} placeholder="20" aria-invalid={bad} aria-describedby="money-help" className="nums min-h-13 min-w-0 flex-1 bg-transparent px-2 text-xl font-bold outline-none placeholder:font-normal placeholder:text-muted" />
            {inMillions && <span className="font-semibold text-muted">million</span>}
          </div>
          <p id="money-help" className={`mt-2 text-[0.9375rem] leading-snug ${bad ? "font-semibold text-fail" : "text-muted"}`}>{bad ? "We could not read that. Type 12.5 for ₦12.5 million, or the full amount." : "Only on this device. We leave it out of the PDF and the links you send."}</p>
          <div aria-live="polite" data-testid="reach">
            {says && <div className="nums mt-3 border-t border-hairline pt-3"><p className="text-lg font-bold leading-snug tracking-tight">{says.main}</p>{says.rest.map((t) => <p key={t} className="mt-1 leading-snug">{t}</p>)}</div>}
          </div>
        </div>

        {jobs && <div className="mt-3"><Tick checked={c.firstJobs} onChange={(v) => setChoices({ firstJobs: v })} label={`Do the ${jobs} first`} hint={jobs === "borehole" ? "You will need water for the work" : jobs === "fence" ? "It keeps the land safe while you save" : "The land is safe while you save, and there is water for the work"} /></div>}

        <ol className="nums mt-2 divide-y divide-hairline border-y border-hairline" data-testid="stages">
          {ps.map((p, i) => <Stage key={p.key} p={p} n={i + 1} top={e.total.high} has={far?.stages[i]} extra={c.run === "builder" ? "Builder's costs and surprises" : "Running the site, and surprises"} />)}
        </ol>
        <dl className="nums">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b-2 border-fg py-3 text-lg font-bold"><dt>Total</dt><dd className="ml-auto text-right">{range(e.total)}</dd></div>
          {[[running, range(e.running)], ["Kept aside for surprises, 15%", range(e.contingency)]].map(([k, v]) => <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-hairline py-2.5"><dt><span className="text-muted">Includes: </span>{k}</dt><dd className="ml-auto whitespace-nowrap max-[14.5rem]:whitespace-normal font-semibold">{v}</dd></div>)}
        </dl>
        <p className="mt-3 text-[0.9375rem] text-muted">This is the usual order, and your builder may change it. Amounts are measured from this plan. &quot;Unverified price&quot; means we worked it out from other figures or set our own allowance. <Link href="/prices/" className="link reach">See every price and its source</Link></p>
        <div className="mt-4"><Notice tone="warn" title="Before you stop between stages"><p>Rain damages open walls and bare steel. Ask your engineer how to protect the work until you continue.</p></Notice></div>

        <h3 className="mt-8 text-xl">Not counted here</h3>
        <p className="mt-1 text-muted">The first three come before the groundwork.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">{notCounted(e).map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      <section aria-labelledby="assumed" className="[&_button]:scroll-mt-20 [&_input]:scroll-mt-20">
        <h2 id="assumed" tabIndex={-1} className="scroll-mt-4 text-2xl outline-none">Change what we assumed</h2>
        <p aria-hidden="true" className="nums sticky top-0 z-10 -mx-1 bg-white px-1 py-2 text-xl font-bold tracking-tight shadow-[0_8px_8px_-4px_white]">{range(e.total)}</p>
        <p className="text-muted">The same choices apply to every plan you open on this device.</p>
        <div className="mt-4 space-y-6">
          <Choice legend="Finish" name="finish" value={c.finish} options={FINISHES.map((f) => ({ value: f, label: FINISH_INFO[f].name }))} onChange={(finish) => setChoices({ finish })} hint={FINISH_INFO[c.finish].hint} />
          <Choice legend="The land" name="ground" value={e.ground} options={[{ value: "firm", label: "Firm and dry" }, { value: "wet", label: "Wet or sand-filled" }]} onChange={(g) => setChoices({ ground: g === usualGround(plan.brief.ruleSet) ? null : g })} hint="Wet land nearly doubles the groundwork. A soil test tells you which you have." />
          <Choice legend="Who runs the work" name="run" value={c.run} options={[{ value: "builder", label: "A builder" }, { value: "own", label: "We hire the workers" }]} onChange={(run) => setChoices({ run })} />
          <Tick checked={c.fence} onChange={(fence) => setChoices({ fence })} label="Include the fence and main gate" hint="Untick this if your land is already fenced" />
          <div role="group" aria-labelledby="adjust-label">
            <p id="adjust-label" className="font-semibold">Raise or lower every price</p>
            <p className="mb-2 text-[0.95rem] text-muted">For when prices near you are different, or have moved since {e.priced}.</p>
            <div className="flex items-center gap-2">
              <Button className="w-14 text-xl max-[17rem]:w-[48px] max-[17rem]:shrink-0 max-[17rem]:px-0" aria-label={`Lower prices by ${ADJUST.step}%`} disabled={c.adjust <= ADJUST.min} onClick={() => setChoices({ adjust: c.adjust - ADJUST.step })}>−</Button>
              <output className="nums min-w-16 text-center sm:min-w-24 text-xl font-bold" aria-live="polite">{c.adjust > 0 ? "+" : c.adjust < 0 ? "−" : ""}{Math.abs(c.adjust)}%</output>
              <Button className="w-14 text-xl max-[17rem]:w-[48px] max-[17rem]:shrink-0 max-[17rem]:px-0" aria-label={`Raise prices by ${ADJUST.step}%`} disabled={c.adjust >= ADJUST.max} onClick={() => setChoices({ adjust: c.adjust + ADJUST.step })}>+</Button>
            </div>
          </div>
          {changed && <Button onClick={() => setChoices({ ...DEFAULTS, firstJobs: c.firstJobs })}>Go back to our assumptions</Button>}
        </div>
      </section>
    </div>
  );
}
