"use client";
import { useEffect, useRef, useState } from "react";
import { FT, type Brief, type Feature } from "@/engine/model";
import { effectiveRules, getRuleSet, STATE_OPTIONS } from "@/rules";
import { fromUnit, toUnit } from "@/lib/share";
import { FEATURE_GROUPS, FEATURE_INFO, houseText, plotOther, plotText, plural, stateText } from "@/lib/words";
import { Button, Choice, Notice, Tick } from "./ui";
import { Icon } from "./icons";
import { facingLine, PlotSketch, zoneLine, zoneOf } from "./PlotSketch";

const PRESETS = [[50, 100], [60, 120], [100, 100]] as const;
const STEPS = ["Your land", "Your house", "Extras"] as const;
const NORTH = [["0", "Top of the page"], ["45", "Top right"], ["90", "Right"], ["135", "Bottom right"], ["180", "Bottom"], ["225", "Bottom left"], ["270", "Left"], ["315", "Top left"]] as const;
const MIN = { width: 4, depth: 6 }, MAX = { width: 200, depth: 300 };

/** A number box that lets you clear it and retype, and only reports sensible values. */
function NumberBox({ id, label, value, suffix, min, max, note, onChange }: { id: string; label: string; value: number; suffix: string; min: number; max: number; note?: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value)), [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); if (Number(text) !== value) setText(String(value)); }
  const n = Number(text.replace(",", ".")), bad = !text.trim() || !Number.isFinite(n) || n < min - 1e-9 || n > max + 1e-9;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <div className={`flex items-center rounded-control border-[1.5px] bg-raised focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-fg ${bad ? "border-fail" : "border-edge"}`}>
        <input id={id} inputMode="decimal" autoComplete="off" value={text} aria-invalid={bad} aria-describedby={`${id}-note`}
          onChange={(e) => { const t = e.target.value; setText(t); const v = Number(t.replace(",", ".")), wrong = !t.trim() || !Number.isFinite(v) || v < min - 1e-9 || v > max + 1e-9; if (!wrong) { const r = Math.round(v * 100) / 100; setSeen(r); onChange(r); } }}
          className="nums min-h-12 w-full min-w-0 bg-transparent px-3 text-lg outline-none" />
        <span className="pr-3 text-muted">{suffix}</span>
      </div>
      <p id={`${id}-note`} className={`mt-1 text-[0.95rem] ${bad ? "text-fail" : "text-muted"}`}>{bad ? `Enter a number from ${min} to ${max}.` : note}</p>
    </div>
  );
}

function RulesBox({ brief, set }: { brief: Brief; set: (b: Brief) => void }) {
  const rules = getRuleSet(brief.ruleSet), now = effectiveRules(brief), s = now.setbacks, all = Object.values(rules.rules).slice(0, 4);
  const sure = all.every((r) => r.status === "verified"), edited = !!brief.ruleOverrides;
  const change = (k: Partial<typeof s>, cover = now.maxCoverage) => set({ ...brief, ruleOverrides: { setbacks: { ...s, ...k }, maxCoverage: cover } });
  const box = (id: string, label: string, v: number, k: "front" | "rear" | "left" | "right") => <NumberBox id={id} label={label} value={v} suffix="m" min={0} max={30} onChange={(n) => change({ [k]: n })} />;
  return (
    <div className={`rounded-control border-[1.5px] p-4 ${sure && !edited ? "border-hairline bg-raised" : "border-warning bg-warning-tint"}`}>
      <p className="font-semibold">{edited ? "Using the figures you typed" : sure ? "Figures from the 2019 Lagos regulations" : rules.id === "other" ? `Unverified: we have no confirmed figures for ${rules.label}` : "Partly unverified"}</p>
      <p className="nums mt-1">Setbacks: {s.front} m front, {s.rear} m back, {s.left === s.right ? `${s.left} m each side` : `${s.left} m left, ${s.right} m right`}. Buildings may cover {Math.round(now.maxCoverage * 100)}% of the plot.</p>
      <p className="mt-1 text-[0.95rem] text-muted">{rules.note}</p>
      <details className="mt-2" open={edited || undefined}>
        <summary className="flex min-h-12 items-center font-semibold underline underline-offset-4">Change these figures</summary>
        <p className="mb-3 text-[0.95rem]">Got the real figures from your planning office or estate? Type them here.</p>
        <div className="grid grid-cols-2 gap-3">{box("sb-front", "Front", s.front, "front")}{box("sb-rear", "Back", s.rear, "rear")}{box("sb-left", "Left", s.left, "left")}{box("sb-right", "Right", s.right, "right")}
          <NumberBox id="sb-cover" label="Coverage limit" value={Math.round(now.maxCoverage * 1000) / 10} suffix="%" min={5} max={100} onChange={(n) => change({}, n / 100)} />
        </div>
        {edited && <Button className="mt-3" onClick={() => { const next = { ...brief }; delete next.ruleOverrides; set(next); }}>Go back to our figures</Button>}
      </details>
    </div>
  );
}

export function BriefForm({ brief, set, confirmed, setConfirmed, step, setStep, onDone }: { brief: Brief; set: (b: Brief) => void; confirmed: boolean; setConfirmed: (v: boolean) => void; step: number; setStep: (n: number) => void; onDone: () => void }) {
  const unit = brief.plot.unit, w = toUnit(brief.plot.width, unit), d = toUnit(brief.plot.depth, unit);
  const preset = PRESETS.findIndex(([a, b]) => Math.abs(brief.plot.width - a * FT) < 0.01 && Math.abs(brief.plot.depth - b * FT) < 0.01);
  const [custom, setCustom] = useState(preset < 0), form = useRef<HTMLFormElement>(null);
  const head = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } window.scrollTo({ top: 0 }); head.current?.focus({ preventScroll: true }); }, [step]);
  /** Move on, unless a number needs fixing: then go to that number. */
  const leave = (next: () => void) => { const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid=true]"); if (wrong) wrong.focus(); else next(); };
  const size = (width: number, depth: number, u = unit) => set({ ...brief, plot: { kind: "rect", width, depth, unit: u } });
  const zone = zoneOf(brief), tight = zone.w < 5.33 || zone.h < 7;
  const max = brief.houseType === "bungalow" ? 4 : 5, min = brief.houseType === "bungalow" ? 1 : 3;
  const beds = (n: number, type = brief.houseType) => set({ ...brief, houseType: type, bedrooms: n, ensuites: Math.min(brief.ensuites, n) });
  const flip = (f: Feature, on: boolean) => set({ ...brief, features: on ? [...brief.features, f] : brief.features.filter((x) => x !== f) });
  const count = (n: number) => brief.features.filter((f) => FEATURE_GROUPS[n]!.items.includes(f)).length;

  return (
    <div className="grid gap-8 pb-36 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12 lg:pb-16">
      <form className="min-w-0" ref={form} noValidate onSubmit={(e) => { e.preventDefault(); leave(() => { if (step < 2) setStep(step + 1); else onDone(); }); }}>
        <ol className="mb-6 flex gap-1.5" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="min-w-0 flex-1">
              <button type="button" onClick={() => leave(() => setStep(i))} aria-current={i === step ? "step" : undefined} className={`press flex min-h-12 w-full items-center border-t-[3px] pt-1 text-left text-[0.95rem] leading-tight ${i === step ? "border-fg font-semibold" : i < step ? "border-fg text-muted" : "border-hairline text-muted"}`}>{s}</button>
            </li>
          ))}
        </ol>
        <h1 ref={head} tabIndex={-1} className="mb-5 text-3xl outline-none">{["Tell us about your land", "What house do you want?", "What else do you need?"][step]}</h1>

        {step === 0 && (
          <div className="space-y-7">
            <Choice legend="Plot size" name="plot" cols="grid-cols-2 sm:grid-cols-4" value={custom ? -1 : preset} onChange={(v) => { if (v < 0) { setCustom(true); return; } setCustom(false); const [a, b] = PRESETS[v]!; size(a * FT, b * FT, "ft"); }}
              options={[...PRESETS.map(([a, b], i) => ({ value: i as number, label: `${a} x ${b} ft`, sub: `${(a * FT).toFixed(2)} x ${(b * FT).toFixed(2)} m` })), { value: -1, label: "Another size", sub: "feet or metres" }]} />
            {custom && (
              <div className="space-y-4">
                <Choice legend="Measured in" name="unit" value={unit} options={[{ value: "ft", label: "Feet" }, { value: "m", label: "Metres" }]} onChange={(u) => size(fromUnit(toUnit(brief.plot.width, u), u), fromUnit(toUnit(brief.plot.depth, u), u), u)} />
                <div className="grid grid-cols-2 gap-3">
                  <NumberBox key={`w${unit}`} id="plot-w" label="Along the road" value={w} suffix={unit} min={unit === "ft" ? 14 : MIN.width} max={unit === "ft" ? 650 : MAX.width} note={`${toUnit(brief.plot.width, unit === "ft" ? "m" : "ft")} ${unit === "ft" ? "m" : "ft"}`} onChange={(n) => size(fromUnit(n, unit), brief.plot.depth)} />
                  <NumberBox key={`d${unit}`} id="plot-d" label="Front to back" value={d} suffix={unit} min={unit === "ft" ? 20 : MIN.depth} max={unit === "ft" ? 980 : MAX.depth} note={`${toUnit(brief.plot.depth, unit === "ft" ? "m" : "ft")} ${unit === "ft" ? "m" : "ft"}`} onChange={(n) => size(brief.plot.width, fromUnit(n, unit))} />
                </div>
              </div>
            )}
            <div>
              <Tick checked={confirmed} onChange={setConfirmed} label="I have checked this against my survey plan" hint={'"One plot" is not a fixed size. It changes by state and by estate, so use the figures on your survey plan.'} />
            </div>
            <div className="lg:hidden"><PlotSketch brief={brief} className="mx-auto w-full max-w-72" /><p className="nums text-center text-[0.95rem] text-muted">{zoneLine(brief)}</p></div>
            {tight && <Notice tone="bad" role="status" title={zone.w < 5.33 ? "Too narrow for a detached house" : "Too shallow for a detached house"}><p>After the setbacks, {Math.max(0, zone.w).toFixed(2)} x {Math.max(0, zone.h).toFixed(2)} m is left to build on. You can still go on, and we will explain your choices.</p></Notice>}
            <Choice legend="On your survey plan, which side is the road?" name="road" cols="grid-cols-4" value={brief.roadSide} onChange={(roadSide) => set({ ...brief, roadSide })} options={[{ value: "bottom", label: "Bottom" }, { value: "top", label: "Top" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
            <div>
              <label htmlFor="north" className="mb-1 block font-semibold">Where does the north arrow point?</label>
              <select id="north" value={brief.northKnown ? String(brief.north) : ""} onChange={(e) => set({ ...brief, northKnown: e.target.value !== "", north: Number(e.target.value || 0) })} className="min-h-12 w-full rounded-control border-[1.5px] border-edge bg-raised px-3 text-fg">
                <option value="">I am not sure</option>
                {NORTH.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                {brief.northKnown && !NORTH.some(([v]) => v === String(brief.north)) && <option value={brief.north}>{brief.north} degrees from the top</option>}
              </select>
              <p className="mt-1 text-[0.95rem] text-muted">{facingLine(brief)}</p>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="state" className="mb-1 block font-semibold">Where is the land?</label>
                <select id="state" value={brief.ruleSet} onChange={(e) => { const next = { ...brief, ruleSet: e.target.value }; delete next.ruleOverrides; set(next); }} className="min-h-12 w-full rounded-control border-[1.5px] border-edge bg-raised px-3 text-fg">
                  {STATE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <RulesBox key={brief.ruleSet} brief={brief} set={set} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-7">
            <Choice legend="House type" name="type" value={brief.houseType} onChange={(t) => beds(t === "bungalow" ? Math.min(4, brief.bedrooms) : Math.max(3, brief.bedrooms), t)}
              options={[{ value: "bungalow", label: "Bungalow", sub: "All on one floor" }, { value: "duplex", label: "Duplex", sub: "Two floors, one family" }]} />
            <Choice legend="Bedrooms" name="beds" value={brief.bedrooms} onChange={(n) => beds(n)} options={Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: String(min + i) }))} />
            <Choice legend="How many bedrooms have their own bathroom?" hint="The master bedroom gets the first one. Bedrooms without one share a bathroom." name="ens" value={brief.ensuites} onChange={(ensuites) => set({ ...brief, ensuites })} options={Array.from({ length: brief.bedrooms + 1 }, (_, i) => ({ value: i, label: i === 0 ? "None" : i === brief.bedrooms ? (i === 1 ? "1" : "All") : String(i) }))} />
            <Choice legend="Cars to park inside the compound" name="cars" value={brief.parking} onChange={(parking) => set({ ...brief, parking })} options={[0, 1, 2, 3, 4].map((n) => ({ value: n, label: n ? String(n) : "None" }))} />
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
            {FEATURE_GROUPS.map((g, i) => (
              <fieldset key={g.title}>
                <legend className="mb-1 w-full border-b-[1.5px] border-fg pb-1 text-xl font-semibold">{g.title} <span className="nums font-sans text-base font-normal text-muted">{count(i)} chosen</span></legend>
                <div className="divide-y divide-hairline">{g.items.map((f) => <Tick key={f} checked={brief.features.includes(f)} onChange={(on) => flip(f, on)} label={FEATURE_INFO[f].name} hint={FEATURE_INFO[f].hint} />)}</div>
              </fieldset>
            ))}
          </div>
        )}

        <div className="fixed inset-x-0 bottom-0 z-20 border-t-[1.5px] border-fg bg-raised px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 lg:static lg:mt-10 lg:border-0 lg:bg-transparent lg:p-0">
          <p className="nums mb-2 truncate text-[0.95rem] text-muted lg:hidden" aria-live="polite"><strong className="font-semibold text-fg">{plotText(brief)}</strong>, {houseText(brief)}, {brief.ensuites || "no"} en-suite{brief.ensuites === 1 ? "" : "s"}</p>
          <div className="flex gap-2">
            {step > 0 && <Button onClick={() => leave(() => setStep(step - 1))} aria-label="Back one step" className="px-3 lg:px-4"><Icon name="back" /></Button>}
            <Button type="submit" look="main" className="flex-1 text-lg lg:min-w-64 lg:flex-none">{step === 0 ? "Next: your house" : step === 1 ? "Next: extras" : "Draw my plans"}</Button>
          </div>
        </div>
      </form>

      <aside aria-label="Your choices so far" className="hidden lg:block">
        <div className="sticky top-6 border-[1.5px] border-fg bg-raised shadow-sheet">
          <div className="bg-hover p-3"><PlotSketch brief={brief} className="w-full" /><p className="nums text-[0.95rem] text-muted">{zoneLine(brief)}</p></div>
          <dl className="nums divide-y divide-hairline border-t-[1.5px] border-fg text-[0.95rem]" aria-live="polite">
            {[["Plot", <>{plotText(brief)}<br /><span className="text-muted">{plotOther(brief)}</span></>], ["Rules", stateText(brief)], ["House", houseText(brief)], ["En-suites", brief.ensuites || "None"], ["Parking", plural(brief.parking, "car")], ["Extras", brief.features.length ? brief.features.map((f) => FEATURE_INFO[f].name).join(", ") : "None"]].map(([k, v]) => (
              <div key={k as string} className="grid grid-cols-[5.5rem_1fr] gap-2 px-3 py-2"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  );
}
