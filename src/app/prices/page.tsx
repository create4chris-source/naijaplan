import type { Metadata } from "next";
import { FINISH_INFO, FINISHES, PRICE_KEYS, PRICES, STAGE_INFO, type Factor, type Price } from "@/cost/prices";
import { naira } from "@/cost/estimate";
import { Badge, Contact, Footer, Header, Main } from "@/components/Shell";

export const metadata: Metadata = { title: "Building prices we use", description: "Every price behind the rough building cost in NaijaPlan, with its source, date and status." };

const exact = (n: number) => `₦${n.toLocaleString("en-GB")}`;
const PER = { m2: "per m²", m: "per metre", each: "each" } as const;
const span = ([a, b]: readonly [number, number]) => (b === 0 ? "left out" : a === b ? exact(a) : `${exact(a)} to ${exact(b)}`);
const rates = (p: Price) => {
  const same = FINISHES.every((f) => span(p.rate[f]) === span(p.rate.basic));
  return same ? [["", span(p.rate.basic)]] : FINISHES.map((f) => [FINISH_INFO[f].name, span(p.rate[f])]);
};
const day = (d: string) => { const [y, m, dd] = d.split("-"); return m ? new Date(Date.UTC(+y!, +m - 1, +(dd ?? 1))).toLocaleDateString("en-GB", { timeZone: "UTC", ...(dd ? { day: "numeric" } : {}), month: "long", year: "numeric" }) : y!; };

const Status = ({ s }: { s: Price["status"] }) => <Badge ok={s === "sourced"} yes="Published" no="Unverified" />;
const Sources = ({ of }: { of: Pick<Price, "sources" | "note"> }) => (
  <div className="text-[0.95rem] text-muted"><p>{of.note}</p>{of.sources.length > 0 && <ul>{of.sources.map((q) => { const s = PRICES.sources[q.id]!; return <li key={q.id}><a className="flex min-h-12 w-fit max-w-full items-center leading-snug underline [overflow-wrap:anywhere]" href={s.url} rel="noreferrer" target="_blank">{s.name}</a>{day(s.date)}: {q.says}.</li>; })}</ul>}</div>
);
const pct = (f: Factor) => (f.low === f.high ? `${Math.round(f.low * 100)}%` : `${Math.round(f.low * 100)}% to ${Math.round(f.high * 100)}%`);
const row = "grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1.5 py-4 md:grid-cols-2 md:items-baseline lg:grid-cols-[14rem_14rem_8rem_1fr]";

export default function Page() {
  const extra: [string, string, Factor][] = [
    ["Wet or sand-filled land", `${PRICES.wetGround.high} times the groundwork`, PRICES.wetGround],
    ["Builder's costs, profit and VAT", pct(PRICES.builder), PRICES.builder],
    ["Running the site yourselves", pct(PRICES.own), PRICES.own],
    ["Kept aside for surprises", pct(PRICES.contingency), PRICES.contingency],
    ["Professional fees, not in the total", pct(PRICES.fees), PRICES.fees],
    ["Other places", PRICES.places.map((p) => `${p.label} ${Math.round(p.factor * 100)}%`).join(", "), PRICES.placesNote],
  ];
  return (
    <>
      <Header />
      <Main className="py-5 lg:py-10">
        <h1 className="text-[1.75rem] md:text-4xl">Building prices we use</h1>
        <div className="mt-3 max-w-prose space-y-3">
          <p>These are {PRICES.base} prices, collected for {PRICES.label} and last checked on {day(PRICES.checked)}. The rough cost of a plan is what the plan needs, times these prices.</p>
          <p><strong>Published</strong> means we found the price in a dated list or guide. We read them as search extracts, and most come from building companies and websites that sell something. None is an official figure. <strong>Unverified</strong> means we worked it out from other figures, or set our own allowance.</p>
          <p>Whole-house figures online disagree even more. For a standard finish we found from {naira(120000)} to {naira(640000)} per m². Adding up the work lands in the upper half of that.</p>
          <p>Are you a quantity surveyor or a builder? Tell us what you really pay.</p>
          <Contact text={"Hello NaijaPlan. I want to correct a building price.\n\nItem: \nPrice and unit: \nTown and date: "}>Correct a price</Contact>
        </div>
        {STAGE_INFO.map((s) => (
          <section key={s.key} aria-labelledby={s.key} className="mt-10">
            <h2 id={s.key} className="text-2xl">{s.name}</h2>
            <ul className="mt-3 divide-y divide-hairline rounded-sheet bg-raised px-4 shadow-rest md:px-6">
              {PRICE_KEYS.filter((k) => PRICES.items[k].stage === s.key).map((k) => { const p = PRICES.items[k]; return (
                <li key={k} className={row}><h3 className="text-base leading-snug tracking-normal">{p.label} <span className="text-[0.9375rem] font-normal text-muted">{PER[p.unit]}</span></h3><div className="nums font-semibold">{rates(p).map(([n, v]) => <p key={n}>{n && <span className="font-normal text-muted">{n}: </span>}{v}</p>)}</div><Status s={p.status} /><Sources of={p} /></li>
              ); })}
            </ul>
          </section>
        ))}
        <section aria-labelledby="added" className="mt-10">
          <h2 id="added" className="text-2xl">Added to the sum</h2>
          <ul className="mt-3 divide-y divide-hairline rounded-sheet bg-raised px-4 shadow-rest md:px-6">{extra.map(([n, v, f]) => <li key={n} className={row}><h3 className="text-base leading-snug tracking-normal">{n}</h3><p className="nums font-semibold">{v}</p><Status s={f.status} /><Sources of={f} /></li>)}</ul>
        </section>
      </Main>
      <Footer />
    </>
  );
}
