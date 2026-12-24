import type { Metadata } from "next";
import { RULE_KEYS, RULE_SETS, type Rule, type RuleKey } from "@/rules";
import { Badge, Footer, Header, Main, REPO } from "@/components/Shell";
import { Icon } from "@/components/icons";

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
      <Main className="py-5 lg:py-10">
        <h1 className="text-[1.75rem] md:text-4xl">Planning rules we use</h1>
        <div className="mt-3 max-w-prose space-y-3">
          <p><strong>Verified</strong> means the figure comes from the state regulation. For Ekiti we read the document itself. For Lagos we read quoted extracts, not the full PDF. Confirm every figure with your planning office before you spend money. <strong>Unverified</strong> means it is only an assumption.</p>
          <p><a className="link" href={`${REPO}/blob/main/CONTRIBUTING.md`}>Correct a figure or add your state</a>. No code needed.</p>
        </div>
        {RULE_SETS.map((s, i) => (
          <details key={s.id} open={i === 0} className="mt-4 rounded-sheet bg-raised px-4 shadow-rest first-of-type:mt-7 md:px-6">
            <summary className="flex min-h-18 items-center gap-3 py-3"><span className="min-w-0 flex-1"><h2 className="text-xl md:text-2xl">{s.id === "other" ? "All other states and Abuja" : s.label}</h2><span className="nums text-[0.9375rem] text-muted">{RULE_KEYS.filter((k) => s.rules[k].status === "verified").length} of {RULE_KEYS.length} verified</span></span><span className="turn"><Icon name="down" /></span></summary>
            <p className="mt-1 max-w-prose text-muted">{s.note}</p>
            <ul className="mt-3 divide-y divide-hairline border-t border-hairline">
              {RULE_KEYS.map((k) => { const r = s.rules[k]; return (
                <li key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-4 md:grid-cols-[1fr_6rem_8rem] md:items-baseline lg:grid-cols-[15rem_6rem_8rem_1fr]">
                  <h3 className="text-base leading-snug tracking-normal">{LABEL[k]}</h3><p className="nums text-right text-lg font-bold md:text-left">{show(r)}</p>
                  <Badge ok={r.status === "verified"} yes="Verified" no="Unverified" />
                  <p className="col-span-full text-[0.9375rem] leading-relaxed text-muted lg:col-span-1">{r.note} <a className="underline" href={r.url} rel="noreferrer" target="_blank" aria-label={`Source for ${LABEL[k].toLowerCase()}: ${r.source}`}>{r.status === "verified" ? "Source" : r.source}</a>, checked {r.checked}.</p>
                </li>
              ); })}
            </ul>
          </details>
        ))}
      </Main>
      <Footer />
    </>
  );
}
