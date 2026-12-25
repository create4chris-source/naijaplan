import type { Metadata } from "next";
import { EXTRA_KEYS, RULE_KEYS, RULE_SETS, STATUS_WORD, type ExtraKey, type Rule, type RuleKey, type RuleSet } from "@/rules";
import { Badge, Contact, Footer, Header, Main, REPO } from "@/components/Shell";
import { Icon } from "@/components/icons";

export const metadata: Metadata = { title: "Planning rules we use", description: "Every setback, coverage and room size figure in NaijaPlan, with its source, date and status." };
const LABEL: Record<RuleKey | ExtraKey, string> = {
  setbackFront: "Front setback", setbackSide: "Side setback", setbackRear: "Rear setback", maxCoverage: "Most of the plot you may cover", parkingPerDwelling: "Parking for one home", minHabitableArea: "Smallest main room",
  minHabitableSide: "Shortest side of a main room", minKitchenArea: "Smallest kitchen", minCeiling: "Lowest ceiling", softLandscaping: "Kept for planting", utilityGap: "Gap from house to outbuildings", wellToSoakaway: "Borehole to soakaway",
  setbackSideWide: "Side setback, the wider side", parkingInFront: "Cars counted in front of the house", minKitchenSide: "Shortest side of a kitchen", minHallWidth: "Narrowest hall", minTread: "Depth of each stair", minBathArea: "Smallest bathroom", minWcArea: "Smallest toilet on its own",
  flatKitchenArea: "Smallest kitchen in a flat", flatKitchenSide: "Shortest side of a kitchen in a flat", flatHallWidth: "Narrowest hall in a flat", secondStair: "Homes upstairs that call for a second staircase", homesPerHectare: "Homes on a hectare", homesPerPlot: "Homes on a plot", tenementCars: "Parking for each floor of single rooms", apartToilet: "Toilet and shower in separate rooms, where a home has one of each",
  mixedFront: "Front setback with a shop", mixedSide: "Side setback with a shop", mixedRear: "Rear setback with a shop", mixedCoverage: "Most of the plot you may cover with a shop", shopArea: "Largest shop on a home street", shopPerCar: "Shop floor for each car space",
  minStoreArea: "Smallest store", minStoreSide: "Shortest side of a store", toiletsBungalow: "Toilets in a bungalow", toiletsDuplex: "Toilets in a duplex", minPlotArea: "Smallest plot for a home", drainGap: "Septic tank and soakaway to buildings and fence", crossVentilation: "Main rooms with cross-ventilation", minBathSide: "Shortest side of a bathroom", roomsPerBath: "Main rooms for each toilet and bathroom", stores: "Stores a home must have",
};
const keysOf = (s: RuleSet) => [...RULE_KEYS, ...EXTRA_KEYS.filter((k) => s.rules[k])];
const show = (r: Rule) => (r.unit === "ratio" ? `${Math.round(r.value * 100)}%` : r.unit === "m2" ? `${r.value} m²` : r.unit === "spaces" ? (r.value ? `${r.value} spaces` : "None") : r.unit === "toilets" || r.unit === "count" ? `${r.value}` : `${r.value} m`);
/** "11 of 12 partly checked". A set never mixes figures read in full with quoted ones. */
const tally = (s: RuleSet) => { const all = keysOf(s).map((k) => s.rules[k]!), n = (w: Rule["status"]) => all.filter((r) => r.status === w).length; return n("quoted") ? `${n("quoted")} of ${all.length} partly checked` : `${n("verified")} of ${all.length} verified`; };

export default function Page() {
  return (
    <>
      <Header />
      <Main className="py-5 lg:py-10">
        <h1 className="text-[1.75rem] md:text-4xl">Planning rules we use</h1>
        <div className="mt-3 max-w-prose space-y-3">
          <p><strong>Verified</strong> means we read the figure in the state regulation itself. <strong>Partly checked</strong> means we read it as a quote from the regulation, not in the full document. That is the case for Lagos. <strong>Unverified</strong> means it is only an assumption. Confirm every figure with your planning office before you spend money.</p>
          <p><a className="link reach" href={`${REPO}/blob/main/CONTRIBUTING.md`}>Correct a figure or add your state</a>. No code needed.</p>
          <Contact text="Hello NaijaPlan. One of your planning rules looks wrong. State, figure and page: ">Send us a correction on WhatsApp</Contact>
        </div>
        {RULE_SETS.map((s, i) => (
          <details key={s.id} open={i === 0} className="mt-4 rounded-sheet bg-raised px-4 shadow-rest first-of-type:mt-7 md:px-6">
            <summary className="flex min-h-18 items-center gap-3 py-3"><span className="min-w-0 flex-1"><h2 className="text-[min(1.25rem,8vw)] md:text-2xl">{s.id === "other" ? "All other states and Abuja" : s.label}</h2><span className="nums text-[0.9375rem] text-muted">{tally(s)}</span></span><span className="turn"><Icon name="down" /></span></summary>
            <p className="mt-1 max-w-prose text-muted">{s.note}</p>
            <ul className="mt-3 divide-y divide-hairline border-t border-hairline">
              {keysOf(s).map((k) => { const r = s.rules[k]!; return (
                <li key={k} className="grid grid-cols-[1fr_auto] items-center max-[17rem]:grid-cols-1 gap-x-6 gap-y-1 py-4 md:grid-cols-[1fr_6rem_8rem] md:items-baseline lg:grid-cols-[15rem_6rem_8rem_1fr]">
                  <h3 className="text-base leading-snug tracking-normal">{LABEL[k]}</h3><p className="nums text-right text-lg font-bold max-[17rem]:text-left md:text-left">{show(r)}</p>
                  <Badge ok={r.status === "verified"} yes="Verified" no={STATUS_WORD[r.status]} />
                  <p className="col-span-full text-[0.9375rem] leading-relaxed text-muted lg:col-span-1">{r.note} <a className="reach underline" href={r.url} rel="noreferrer" target="_blank" aria-label={`Source for ${LABEL[k].toLowerCase()}: ${r.source}`}>{r.status === "unverified" ? r.source : "Source"}</a>, checked {r.checked}.</p>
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
