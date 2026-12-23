import type { Metadata } from "next";
import { RULE_KEYS, RULE_SETS, type Rule, type RuleKey } from "@/rules";
import { Footer, Header, Main, REPO } from "@/components/Shell";

export const metadata: Metadata = { title: "Planning rules we use", description: "Every setback, coverage and room size figure in NaijaPlan, with its source, date and status." };
const LABEL: Record<RuleKey, string> = {
  setbackFront: "Front setback", setbackSide: "Side setback", setbackRear: "Rear setback", maxCoverage: "Most of the plot you may cover", parkingPerDwelling: "Parking for one home", minHabitableArea: "Smallest main room",
  minHabitableSide: "Shortest side of a main room", minKitchenArea: "Smallest kitchen", minCeiling: "Lowest ceiling", softLandscaping: "Kept for planting", utilityGap: "Gap from house to outbuildings", wellToSoakaway: "Borehole to soakaway",
};
const show = (r: Rule) => (r.unit === "ratio" ? `${Math.round(r.value * 100)}%` : r.unit === "m2" ? `${r.value} m²` : r.unit === "spaces" ? `${r.value} spaces` : `${r.value} m`);

export default function Page() {
  return (
    <>
      <Header />
      <Main className="py-6">
        <h1 className="text-4xl">Planning rules we use</h1>
        <div className="mt-3 max-w-prose space-y-3">
          <p>&quot;Verified&quot; means we found the figure quoted from the state regulation. We read quoted extracts, not the full official PDF, so confirm it with your planning office before you spend money. &quot;Unverified&quot; means it is only an assumption.</p>
          <p>Do you work with these rules? <a className="font-semibold underline" href={`${REPO}/blob/main/CONTRIBUTING.md`}>Correct a figure or add your state</a>. You do not need to write code.</p>
        </div>
        {RULE_SETS.map((s) => (
          <section key={s.id} className="mt-10" aria-labelledby={s.id}>
            <h2 id={s.id} className="text-2xl">{s.id === "other" ? "All other states and Abuja" : s.label}</h2>
            <p className="mt-1 max-w-prose text-soft">{s.note}</p>
            <ul className="mt-3 divide-y divide-rule border-y-[1.5px] border-ink">
              {RULE_KEYS.map((k) => { const r = s.rules[k]; return (
                <li key={k} className="grid gap-x-6 gap-y-0.5 py-3 md:grid-cols-[15rem_7rem_7rem_1fr]">
                  <h3 className="text-lg leading-snug">{LABEL[k]}</h3><p className="nums font-semibold">{show(r)}</p>
                  <p className={`font-semibold ${r.status === "verified" ? "text-roof" : "text-amber"}`}>{r.status === "verified" ? "Verified" : "Unverified"}</p>
                  <p className="text-[0.95rem] text-soft">{r.note} <a className="underline" href={r.url} rel="noreferrer" target="_blank">{r.source}</a>, checked {r.checked}.</p>
                </li>
              ); })}
            </ul>
          </section>
        ))}
      </Main>
      <Footer />
    </>
  );
}
