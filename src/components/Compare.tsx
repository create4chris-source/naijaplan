"use client";
import { useMemo, type ReactNode } from "react";
import type { Plan } from "@/engine/model";
import { checkPlan, countChecks } from "@/engine/checks";
import { facts, mainRooms } from "@/lib/schedule";
import { useChoices } from "@/lib/costChoices";
import { houseText, nb, plotText, plural, sqm, stateText } from "@/lib/words";
import { costText } from "./Cost";

export const CheckCount = ({ plan }: { plan: Plan }) => {
  const c = useMemo(() => countChecks(checkPlan(plan)), [plan]);
  return <><span className="whitespace-nowrap">{c.pass} pass</span>{c.warning > 0 && <>, <span className="whitespace-nowrap">{plural(c.warning, "warning")}</span></>}{c.fail > 0 && <>, <span className="whitespace-nowrap text-fail">{c.fail} fail</span></>}</>;
};

export interface CompareItem { id: string; name: string; /** Shown under the name, when names alone may be the same. */ idea?: string; plan: Plan; href: string }

/** One table for two or three plans, so the cards and the saved list can stay short. */
export function Compare({ items }: { items: CompareItem[] }) {
  const choices = useChoices(), all = items.map(({ plan }) => ({ p: plan, f: facts(plan), cost: costText(plan, choices), rooms: mainRooms(plan) }));
  const differ = (get: (p: Plan) => string) => new Set(all.map((x) => get(x.p))).size > 1, oneBasis = new Set(all.map((x) => x.cost.basis)).size === 1;
  // What the plans share, or what their names already say, is left out. Three from one brief all sit on the same plot.
  const about = ([["House", (p) => houseText(p.brief)], ["Plot", (p) => plotText(p.brief)], ["Rules", (p) => stateText(p.brief)]] as [string, (p: Plan) => string][]).filter(([k, get]) => differ(get) && !(k === "House" && items.every((x) => x.name === houseText(x.plan.brief))));
  const rows: [string, ReactNode[]][] = [
    ...about.map(([k, get]): [string, ReactNode[]] => [k, all.map((x) => nb(get(x.p)))]),
    ["Built-up area", all.map((x) => sqm(x.f.builtUp))], ["Plot covered", all.map((x) => `${(x.f.coverage * 100).toFixed(0)}%`)],
    ...all[0]!.rooms.map((r, i): [string, ReactNode[]] => [r.label, all.map((x) => x.rooms[i]!.size ?? "None")]).filter(([, v]) => v.some((x) => x !== "None")),
    ["Checks", all.map((x) => <CheckCount key="c" plan={x.p} />)],
    ["Rough building cost", all.map((x) => <span key="r"><span data-testid="compare-cost">{x.cost.range}</span>{!oneBasis && <span className="mt-0.5 block font-normal text-muted">{x.cost.basis}</span>}</span>)],
  ];
  return (
    <>
      <table className="nums w-full table-fixed border-collapse text-left text-[0.9375rem] leading-snug">
        <thead><tr className="align-bottom"><td className="w-[22%]" />{items.map((x) => <th key={x.id} scope="col" className="px-1 pb-3 text-[0.875rem] font-bold [overflow-wrap:anywhere] md:px-1.5 md:text-[0.9375rem]">{x.name}{x.idea && <span className="mt-0.5 block font-normal text-muted">{x.idea}</span>}<a href={x.href} className="link mt-1 flex min-h-12 items-center font-semibold">Open<span className="sr-only"> {x.name}</span></a></th>)}</tr></thead>
        <tbody>{rows.map(([k, v]) => <tr key={k} className="border-t border-hairline align-top"><th scope="row" className="py-3 pr-1.5 font-normal text-muted">{k}</th>{v.map((x, i) => <td key={i} className="px-1 py-3 font-semibold md:px-1.5">{x}</td>)}</tr>)}</tbody>
      </table>
      <p className="mt-3 text-[0.9375rem] text-muted">Rooms are measured inside the walls, in metres. {oneBasis ? `${all[0]!.cost.basis}. ` : ""}Costs are a rough guide, not a quotation.</p>
    </>
  );
}
