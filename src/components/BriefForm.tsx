"use client";
import { useEffect, useRef, useState } from "react";
import { BEDS, FT, homes, isRooms, ROOMS_FEATURES, shopDepth, type Brief, type Feature } from "@/engine/model";
import { askedText, feetText, SIZE_CHOICES, SIZED_NAMES, SIZED_ROOMS, wanted, type SizedRoom } from "@/engine/sizes";
import { belowPublished, effectiveRules, getRuleSet, published, rulesFor, sharedOn, STATE_OPTIONS } from "@/rules";
import { fromUnit, toUnit } from "@/lib/share";
import { toHouse, toRooms } from "@/lib/retype";
import { FEATURE_GROUPS, FEATURE_INFO, houseText, nb, plotOther, plotText, plural, stateText } from "@/lib/words";
import { Button, Choice, More, Notice, Select, Tick, Tile } from "./ui";
import { Icon } from "./icons";
import { LEAST } from "@/engine/rooms";
import { cornersOf, landArea } from "@/engine/plot";
import { facingLine, PlotSketch, zoneLine, zoneOf } from "./PlotSketch";

const PRESETS = [[50, 100], [60, 120], [100, 100]] as const;
const STEPS = ["Your land", "Your house", "Extras"] as const;
const NORTH = [["0", "Top of the page"], ["45", "Top right"], ["90", "Right"], ["135", "Bottom right"], ["180", "Bottom"], ["225", "Bottom left"], ["270", "Left"], ["315", "Top left"]] as const;
const LEGEND = "mb-2.5 block text-lg font-bold leading-snug tracking-tight";
const MIN = { width: 4, depth: 6 }, MAX = { width: 200, depth: 300 };

/** A number box that lets you clear it and retype, and only reports sensible values. */
function NumberBox({ id, label, value, suffix, min, max, note, wrong, onChange }: { id: string; label: string; value: number; suffix: string; min: number; max: number; note?: string; /** The number is allowed by itself, but not together with the others. */ wrong?: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value)), [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); if (Number(text) !== value) setText(String(value)); }
  const n = Number(text.replace(",", ".")), out = !text.trim() || !Number.isFinite(n) || n < min - 1e-9 || n > max + 1e-9, bad = out || !!wrong;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <div className={`flex items-center rounded-control bg-raised focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-fg ${bad ? "shadow-[inset_0_0_0_2px_var(--color-fail)]" : "shadow-[inset_0_0_0_1px_var(--edge)]"}`}>
        <input id={id} inputMode="decimal" autoComplete="off" value={text} aria-invalid={bad} aria-describedby={`${id}-note`}
          onChange={(e) => { const t = e.target.value; setText(t); const v = Number(t.replace(",", ".")), wrong = !t.trim() || !Number.isFinite(v) || v < min - 1e-9 || v > max + 1e-9; if (!wrong) { const r = Math.round(v * 100) / 100; setSeen(r); onChange(r); } }}
          className="nums min-h-13 w-full min-w-0 bg-transparent px-3 text-lg font-semibold outline-none" />
        <span className="pr-3 text-muted">{suffix}</span>
      </div>
      <p id={`${id}-note`} className={`mt-1 text-[0.9375rem] ${bad ? "font-semibold text-fail" : "text-muted"}`}>{out ? `Enter a number from ${min} to ${max}.` : wrong ?? note}</p>
    </div>
  );
}

type Four = Extract<Brief["plot"], { kind: "quad" }>;
const LONGEST = { ft: 980, m: MAX.depth } as const;
/** Four lengths and one more fact, because four lengths alone fit many shapes. The area at the end is how people catch a wrong number. */
function FourSides({ plot, set }: { plot: Four; set: (p: Four) => void }) {
  const u = plot.unit, { sides } = plot, corners = cornersOf(plot), across = typeof sides.corner === "number", other = u === "ft" ? "m" : "ft";
  const area = corners && landArea({ kind: "quad", width: 0, depth: 0, corners, margins: { front: 0, rear: 0, left: 0, right: 0 } });
  const box = (id: string, label: string, v: number, put: (n: number) => Four, wrong?: string) => <NumberBox key={id + u} id={id} label={label} value={toUnit(v, u)} suffix={u} min={u === "ft" ? 14 : MIN.width} max={LONGEST[u]} note={`${toUnit(v, other)} ${other}`} wrong={wrong} onChange={(n) => set(put(fromUnit(n, u)))} />;
  const no = corners ? undefined : "Does not meet the others.";
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-3 text-[0.95rem] text-muted">Left and right are as you see them from the road.</p>
        <div className="grid grid-cols-2 gap-3">
          {box("plot-w", "Along the road", plot.width, (width) => ({ ...plot, width }))}
          {box("plot-b", "Back", sides.back, (back) => ({ ...plot, sides: { ...sides, back } }), across ? undefined : no)}
          {box("plot-d", "Left side", plot.depth, (depth) => ({ ...plot, depth }))}
          {box("plot-r", "Right side", sides.right, (right) => ({ ...plot, sides: { ...sides, right } }))}
        </div>
      </div>
      <div>
        <Choice legend="Which corner at the road is square?" name="corner" value={across ? "none" : sides.corner as string} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "none", label: "Neither" }]}
          onChange={(v) => {
            if (v !== "none") { set({ ...plot, sides: { ...sides, corner: v as "left" | "right" } }); return; }
            // Start from the shape they already have, or from a plain rectangle.
            const [a, , c] = corners ?? [], d = a && c ? Math.hypot(c.x - a.x, c.y) : Math.hypot(plot.width, sides.right);
            set({ ...plot, sides: { ...sides, corner: fromUnit(toUnit(d, u), u) } });
          }} />
        {across && <div className="mt-4 max-w-72">{box("plot-x", "Front left to back right", sides.corner as number, (corner) => ({ ...plot, sides: { ...sides, corner } }), no)}</div>}
        <More label="How to tell if a corner is square" className="mt-1"><p>On the land, measure 3 m from the corner along one side and 4 m along the other. If the two marks are 5 m apart, the corner is square. If neither corner is, measure straight across the plot from the front left corner to the back right one.</p></More>
        <More label="More than four corners, or a curved side?" className="mt-1"><p>We cannot draw that yet. Type the largest four-sided piece that lies fully inside your boundary, and show your architect the whole survey plan.</p></More>
      </div>
      <div role="status">{area
        ? <p className="nums">That makes <strong>{Math.round(area)} m²</strong>. Your survey plan gives the area too. If the two are far apart, one of these numbers is wrong.</p>
        : <Notice tone="bad" title="These four sides cannot meet"><p>No plot has these lengths with {across ? "that distance across" : `a square corner on the ${sides.corner}`}. Check each number against your survey plan.</p></Notice>}</div>
    </div>
  );
}

function RulesBox({ brief, set }: { brief: Brief; set: (b: Brief) => void }) {
  // The figures for open sides. A shared side has no gap, but that is not a figure anyone typed.
  const rules = rulesFor(brief), now = effectiveRules({ ...brief, attached: undefined }), s = now.setbacks, all = Object.values(rules.rules).slice(0, 4);
  const sure = all.every((r) => r.status === "verified"), quoted = !sure && all.every(published), edited = !!brief.ruleOverrides, calm = sure && !edited, below = belowPublished(rules, s, now.maxCoverage);
  const change = (k: Partial<typeof s>, cover = now.maxCoverage) => set({ ...brief, ruleOverrides: { setbacks: { ...s, ...k }, maxCoverage: cover } });
  const box = (id: string, label: string, v: number, k: "front" | "rear" | "left" | "right") => <NumberBox id={id} label={label} value={v} suffix="m" min={0} max={30} onChange={(n) => change({ [k]: n })} />;
  return (
    <div className={`rounded-sheet p-4 ${calm ? "bg-raised shadow-rest" : "bg-warning-tint"}`}>
      <p className={`flex gap-2 font-semibold leading-snug ${calm ? "text-pass" : "text-warning"}`}><Icon name={calm ? "tick" : "warn"} size={20} /><span>{edited ? "Using the figures you typed" : sure ? `Figures from ${rules.regulation}` : quoted ? `Partly checked: figures quoted from ${rules.regulation}` : rules.id === "other" ? `Unverified: we have no confirmed figures for ${rules.label}` : "Partly unverified"}</span></p>
      <p className="nums mt-2">Setbacks: {s.front} m front, {s.rear} m back, {brief.attached ? (brief.attached === "both" ? "none at the sides, where you share the walls" : `${effectiveRules(brief).setbacks[brief.attached === "left" ? "right" : "left"]} m on the ${brief.attached === "left" ? "right" : "left"}, none on the ${brief.attached}, where you share the wall`) : s.left === s.right ? `${s.left} m each side` : `${s.left} m left, ${s.right} m right`}. Buildings may cover {Math.round(now.maxCoverage * 100)}% of the plot.</p>
      {calm ? <More label="What could change this" className="mt-1"><p>{rules.note}</p></More> : <p className="mt-1.5 text-[0.95rem]">{rules.note}</p>}
      {/* Always here, so it is read out when it appears. */}
      <p role="status" className="font-semibold text-fail">{below.length > 0 && <span className="mt-2 block">Your figures allow more than {rules.regulation}, which ask for {below.join(", ")}. The plans will fail those checks. Use your figures only if the planning office agreed to them in writing.</span>}</p>
      <details open={edited || undefined}>
        <summary className="link inline-flex min-h-12 items-center">Change these figures</summary>
        <p className="mb-3">Got the real figures from your planning office or estate? Type them here.</p>
        <div className="grid grid-cols-2 gap-3">{box("sb-front", "Front", s.front, "front")}{box("sb-rear", "Back", s.rear, "rear")}{!sharedOn(brief, "left") && box("sb-left", "Left", s.left, "left")}{!sharedOn(brief, "right") && box("sb-right", "Right", s.right, "right")}
          <NumberBox id="sb-cover" label="Coverage limit" value={Math.round(now.maxCoverage * 1000) / 10} suffix="%" min={5} max={100} onChange={(n) => change({}, n / 100)} />
        </div>
        {edited && <Button className="mt-3" onClick={() => { const next = { ...brief }; delete next.ruleOverrides; set(next); }}>Go back to our figures</Button>}
      </details>
    </div>
  );
}

/** Optional. Closed until someone wants it, so the short path through the form stays short. */
function RoomSizes({ brief, set }: { brief: Brief; set: (b: Brief) => void }) {
  const [open, setOpen] = useState(() => !!askedText(brief)), n = Object.keys(wanted(brief)).length;
  const pick = (r: SizedRoom, v: string) => {
    const roomSizes = { ...brief.roomSizes };
    if (v) { const [a, b] = v.split("x").map(Number); roomSizes[r] = [a!, b!]; } else delete roomSizes[r];
    set({ ...brief, roomSizes: Object.keys(roomSizes).length ? roomSizes : undefined });
  };
  return (
    <fieldset className="col-span-full">
      <legend className="mb-1 flex w-full items-baseline justify-between gap-3 text-lg font-bold tracking-tight">Room sizes<span className="nums text-[0.9375rem] font-normal tracking-normal text-muted">{n ? `${n} chosen` : "Our usual sizes"}</span></legend>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="link inline-flex min-h-12 items-center">Ask for bigger rooms</summary>
        <p className="mb-4 max-w-prose text-muted">We draw each room at least this big, measured inside the walls. Bigger rooms need more land, so fewer plans may fit.</p>
        <div className="grid gap-x-12 gap-y-4 split:grid-cols-2">
          {SIZED_ROOMS.filter((r) => r !== "bedroom" || brief.bedrooms > 1).map((r) => (
            <div key={r}>
              <label htmlFor={`size-${r}`} className="mb-1 block font-semibold">{SIZED_NAMES[r]}</label>
              <Select id={`size-${r}`} value={brief.roomSizes?.[r]?.join("x") ?? ""} onChange={(v) => pick(r, v)}>
                <option value="">Our usual size</option>
                {SIZE_CHOICES[r].map((c) => <option key={c.join("x")} value={c.join("x")}>{feetText(c)} ({c.map((f) => (f * FT).toFixed(1)).join(" x ")} m)</option>)}
              </Select>
            </div>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

/** Small pictures for the choices that are easier to see than to read. */
const Side = ({ side }: { side: Brief["roadSide"] }) => <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" className="mx-auto mb-1" fill="none" stroke="currentColor"><rect x="7" y="7" width="18" height="18" strokeWidth="1.5" /><path d={{ top: "M4 3h24", bottom: "M4 29h24", left: "M3 4v24", right: "M29 4v24" }[side]} strokeWidth="4" /></svg>;
const Walls = ({ on }: { on: "none" | "left" | "right" | "both" }) => (
  <svg viewBox="0 0 60 30" height="30" aria-hidden="true" className="mx-auto mb-1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M20 27V13L30 5L40 13V27Z" fill="currentColor" fillOpacity="0.25" />
    {(on === "left" || on === "both") && <path d="M4 27V13L12 6L20 13" strokeDasharray="2.5 2" />}{(on === "right" || on === "both") && <path d="M40 13L48 6L56 13V27" strokeDasharray="2.5 2" />}
    <path d="M2 27H58" />
  </svg>
);
const Front = ({ floors, flats, rooms }: { floors: 1 | 2; flats?: boolean; rooms?: boolean }) => (
  <svg viewBox="0 0 96 60" height="64" aria-hidden="true" className="mx-auto mb-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    {rooms ? <path d="M5 34L12 22H84L91 34ZM10 34V56M86 34V56M35 34V56M61 34V56M15 56V42H22V56M26 42H31V48H26ZM40 56V42H47V56M51 42H57V48H51ZM66 56V42H73V56M77 42H82V48H77Z" /> : flats ? <path d="M14 18L26 5H70L82 18ZM18 18V56H78V18M18 37H52M52 18V56M52 37H60L78 25M52 56L78 37M60 37L78 43M24 43H32V50H24ZM38 56V43H46V56M24 24H32V31H24ZM38 37V24H46V37" /> : floors === 1 ? <><path d="M6 34L22 18H74L90 34ZM12 34V56H84V34M42 56V41H54V56M20 41H33V49H20ZM63 41H76V49H63Z" /></> : <path d="M18 18L30 5H66L78 18ZM23 18V56H73V18M23 37H73M42 56V43H54V56M29 43H37V50H29ZM59 43H67V50H59ZM29 24H37V31H29ZM44 24H52V31H44ZM59 24H67V31H59Z" />}
    <path d="M2 56H94" />
  </svg>
);

/** What is left to build on, in words and to scale, beside the choices that change it. */
function Land({ brief, tight }: { brief: Brief; tight: boolean }) {
  const { w, h, land } = zoneOf(brief), room = w > 0 && h > 0;
  return (
    <div className="grid grid-cols-[minmax(0,11rem)_1fr] items-center gap-2 rounded-sheet bg-raised py-2 pr-4 max-[17rem]:grid-cols-1 max-[17rem]:px-4 shadow-rest two:hidden">
      <PlotSketch brief={brief} as="bare" className="h-44 w-full" />
      <div aria-live="polite">
        <p className="text-[0.9375rem] leading-snug text-muted">{!land ? "These four sides do not meet." : room ? "Room for the house, inside the dashed line" : "The setbacks use up the whole plot."}</p>
        {room && <p className={`nums mt-1 text-xl font-bold leading-tight tracking-tight ${tight ? "text-fail" : ""}`}>{w.toFixed(2)} x {h.toFixed(2)} m</p>}
      </div>
    </div>
  );
}

export function BriefForm({ brief, set, confirmed, setConfirmed, step, setStep, onDone }: { brief: Brief; set: (b: Brief) => void; confirmed: boolean; setConfirmed: (v: boolean) => void; step: number; setStep: (n: number) => void; onDone: () => void }) {
  const unit = brief.plot.unit, w = toUnit(brief.plot.width, unit), d = toUnit(brief.plot.depth, unit);
  const preset = brief.plot.kind === "quad" ? -1 : PRESETS.findIndex(([a, b]) => Math.abs(brief.plot.width - a * FT) < 0.01 && Math.abs(brief.plot.depth - b * FT) < 0.01);
  const [custom, setCustom] = useState(preset < 0), form = useRef<HTMLFormElement>(null);
  const head = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } window.scrollTo({ top: 0 }); head.current?.focus({ preventScroll: true }); }, [step]);
  /** Move on, unless a number needs fixing: then go to that number. */
  const leave = (next: () => void) => { const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid=true]"); if (wrong) wrong.focus(); else next(); };
  const size = (width: number, depth: number, u = unit) => set({ ...brief, plot: { kind: "rect", width, depth, unit: u } });
  const four = brief.plot.kind === "quad" ? brief.plot : null;
  const plot = (p: Brief["plot"]) => { const next = { ...brief, plot: p }; if (p.kind === "quad") delete next.attached; set(next); };
  /** The same figures in the other unit, rounded the way the boxes show them. */
  const swap = (u: "ft" | "m") => { const to = (n: number) => fromUnit(toUnit(n, u), u); if (four) plot({ ...four, unit: u, width: to(four.width), depth: to(four.depth), sides: { back: to(four.sides.back), right: to(four.sides.right), corner: typeof four.sides.corner === "number" ? to(four.sides.corner) : four.sides.corner } }); else size(to(brief.plot.width), to(brief.plot.depth), u); };
  const zone = zoneOf(brief), narrow = zone.w < LEAST.width[brief.houseType], tight = narrow || zone.h < LEAST.depth[brief.houseType], bungalowOnly = zone.w >= LEAST.width.bungalow && zone.h >= LEAST.depth.bungalow;
  const rooms = isRooms(brief), flats = brief.houseType === "flats", [min, max] = BEDS[brief.houseType], [freed, setFreed] = useState(false), [house, setHouse] = useState<Brief | null>(null);
  const shop = shopDepth(brief), noRoom = zone.h - shop < LEAST.depth[brief.houseType], mixed = rulesFor(brief).rules, wider = shop && mixed.mixedFront ? mixed : null;
  const beds = (n: number) => set({ ...brief, bedrooms: n, ensuites: Math.min(brief.ensuites, n) });
  /** Each flat has cars of its own. We have no flats with a blank side, so a shared wall goes, and the form says so. */
  const change = (to: Brief["houseType"]) => {
    if (to === "selfcontain") { if (rooms) return; setHouse(brief); setFreed(!!brief.attached); set(toRooms(brief)); return; }
    // The bedrooms, en-suites and extras they had before come back with the house.
    if (rooms) { const next = toHouse(brief, to, house), [lo, hi] = BEDS[to], n = Math.min(hi, Math.max(lo, next.bedrooms)); setFreed(false); set({ ...next, bedrooms: n, ensuites: Math.min(next.ensuites, n) }); return; }
    swapHouse(to);
  };
  const swapHouse = (houseType: Brief["houseType"]) => {
    const [lo, hi] = BEDS[houseType], bedrooms = Math.min(hi, Math.max(lo, brief.bedrooms)), was = homes(brief), now = homes({ houseType, bedrooms }), next = { ...brief, houseType, bedrooms, ensuites: Math.min(brief.ensuites, bedrooms), parking: Math.min(4, Math.ceil((brief.parking * now) / was)) };
    if (now > 1) { setFreed(!!next.attached); delete next.attached; } else setFreed(false);
    set(next);
  };
  const flip = (f: Feature, on: boolean) => set({ ...brief, features: on ? [...brief.features, f] : brief.features.filter((x) => x !== f) });
  const count = (n: number) => brief.features.filter((f) => FEATURE_GROUPS[n]!.items.includes(f)).length;

  return (
    <div className="grid gap-8 pb-28 two:grid-cols-[minmax(0,1fr)_clamp(17rem,31.25vw,20rem)] lg:gap-16 two:pb-16">
      <form className="min-w-0" ref={form} noValidate onSubmit={(e) => { e.preventDefault(); leave(() => { if (step < 2) setStep(step + 1); else onDone(); }); }}>
        <ol className="mb-5 flex gap-2 two:mb-8 two:max-w-md" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="min-w-0 flex-1">
              <button type="button" onClick={() => leave(() => setStep(i))} aria-current={i === step ? "step" : undefined} className={`press-tone relative flex min-h-12 w-full items-center text-left text-[0.9375rem] leading-tight max-[14.5rem]:text-[0.8125rem] before:absolute before:inset-x-0 before:top-0 before:h-1 before:rounded-control ${i <= step ? "before:bg-fg" : "before:bg-hairline"} ${i === step ? "font-bold" : "text-muted"}`}>{s}</button>
            </li>
          ))}
        </ol>
        <h1 ref={head} tabIndex={-1} className="mb-4 text-[1.75rem] outline-none md:text-4xl two:mb-7">{["Tell us about your land", "What house do you want?", "What else do you need?"][step]}</h1>

        {step === 0 && (
          <div className="space-y-9">
            <div className="space-y-4">
              <Land brief={brief} tight={tight} />
              <Choice big legend="Plot size" name="plot" cols="grid-cols-2 max-[17rem]:grid-cols-1 sm:grid-cols-4" value={custom ? -1 : preset} onChange={(v) => { if (v < 0) { setCustom(true); return; } setCustom(false); const [a, b] = PRESETS[v]!; size(a * FT, b * FT, "ft"); }}
                options={[...PRESETS.map(([a, b], i) => ({ value: i as number, label: `${a} x ${b} ft`, sub: `${(a * FT).toFixed(2)} x ${(b * FT).toFixed(2)} m` })), { value: -1, label: "Another size", sub: "or uneven sides" }]} />
              {custom && (
                <div className="space-y-5 pt-2">
                  <Choice legend="Measured in" name="unit" value={unit} options={[{ value: "ft", label: "Feet" }, { value: "m", label: "Metres" }]} onChange={swap} />
                  <Choice legend="Are all four corners square?" name="shape" value={four ? "no" : "yes"} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No, the sides differ" }]}
                    onChange={(v) => (v === "yes" ? size(brief.plot.width, brief.plot.depth) : plot({ ...brief.plot, kind: "quad", sides: { back: brief.plot.width, right: brief.plot.depth, corner: "left" } }))} />
                  {four ? <FourSides plot={four} set={plot} /> : <div className="grid grid-cols-2 gap-3">
                    <NumberBox key={`w${unit}`} id="plot-w" label="Along the road" value={w} suffix={unit} min={unit === "ft" ? 14 : MIN.width} max={unit === "ft" ? 650 : MAX.width} note={`${toUnit(brief.plot.width, unit === "ft" ? "m" : "ft")} ${unit === "ft" ? "m" : "ft"}`} onChange={(n) => size(fromUnit(n, unit), brief.plot.depth)} />
                    <NumberBox key={`d${unit}`} id="plot-d" label="Front to back" value={d} suffix={unit} min={unit === "ft" ? 20 : MIN.depth} max={unit === "ft" ? 980 : MAX.depth} note={`${toUnit(brief.plot.depth, unit === "ft" ? "m" : "ft")} ${unit === "ft" ? "m" : "ft"}`} onChange={(n) => size(brief.plot.width, fromUnit(n, unit))} />
                  </div>}
                </div>
              )}
              {tight && zone.land && <Notice tone="bad" role="status" title={rooms ? `Too ${narrow ? "narrow" : "shallow"} for self-contain rooms` : narrow && flats ? "Too narrow for two flats" : narrow ? `Too narrow for a ${brief.attached ? "house" : "detached house"}` : bungalowOnly ? (flats ? "Too shallow for two flats" : "Too shallow for a duplex") : `Too shallow for a ${brief.attached ? "house" : "detached house"}`}><p>After the setbacks, {Math.max(0, zone.w).toFixed(2)} x {Math.max(0, zone.h).toFixed(2)} m is left to build on. {rooms ? nb(`A row of rooms is at least ${LEAST.width.selfcontain} m deep with its walkway, and more in some states. You can still go on, and we will explain your choices.`) : bungalowOnly ? (flats ? nb(`Two flats need about ${Math.round(LEAST.width.flats)} x ${LEAST.depth.flats} m. A home for one family can still fit.`) : "A bungalow that runs along the road can still fit.") : "You can still go on, and we will explain your choices."}</p>{!brief.attached && !four && !flats && !rooms && <><p className="mt-2">Will the house share a side wall with a neighbour&apos;s? Many small plots are built that way, and it leaves more room.</p><Button className="mt-3" onClick={() => { const first = document.querySelector<HTMLInputElement>("input[name=walls]"); first?.focus({ preventScroll: true }); first?.closest("fieldset")?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}>Tell us about shared walls</Button></>}</Notice>}
              <div>
                <Tick checked={confirmed} onChange={setConfirmed} label="I have checked this against my survey plan" />
                <More className="pl-10"><p>&quot;One plot&quot; is not a fixed size. It changes by state and by estate, so use the figures on your survey plan.</p></More>
              </div>
            </div>
            <div>
              <Choice legend="On your survey plan, which side is the road?" name="road" cols="grid-cols-4 max-[19rem]:grid-cols-2" value={brief.roadSide} onChange={(roadSide) => set({ ...brief, roadSide })} options={([["bottom", "Bottom"], ["top", "Top"], ["left", "Left"], ["right", "Right"]] as const).map(([value, label]) => ({ value, label, art: <Side side={value} /> }))} />
              <More label="On a corner, or beside a drain or power line?" className="mt-1"><p>Pick the side your gate will be on. We know about one road only. A second road, a drain, a canal or a power line can push the house further back than we draw it. Ask the planning office how far, then type that distance under &quot;Change these figures&quot; below.</p></More>
            </div>
            {!four && !flats && !rooms && <div>
              <Choice legend="Does the house share a side wall with a neighbour's?" name="walls" cols="grid-cols-2 max-[17rem]:grid-cols-1 sm:grid-cols-4" value={brief.attached ?? "none"} onChange={(v) => { const next = { ...brief }; if (v === "none") delete next.attached; else next.attached = v; set(next); }}
                options={([["none", "No", "It stands alone"], ["left", "On the left", "Semi-detached"], ["right", "On the right", "Semi-detached"], ["both", "On both sides", "Terrace"]] as const).map(([value, label, sub]) => ({ value, label, sub, art: <Walls on={value} /> }))} />
              <p className="mt-2 text-[0.95rem] text-muted">Left and right are as you see them from the road.</p>
              {brief.attached && <div className="mt-3"><Notice tone="warn" title="Ask before you plan on this"><p>Not every street allows it. Ask the planning office first, and get the neighbour&apos;s agreement in writing. A shared side has no windows, so rooms get their light from the front{brief.attached === "both" ? " and the back" : ", the back and the open side"} only.</p></Notice></div>}
            </div>}
            <div>
              <label htmlFor="north" className={LEGEND}>Where does the north arrow point?</label>
              <Select id="north" value={brief.northKnown ? String(brief.north) : ""} onChange={(v) => set({ ...brief, northKnown: v !== "", north: Number(v || 0) })}>
                <option value="">I am not sure</option>
                {NORTH.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                {brief.northKnown && !NORTH.some(([v]) => v === String(brief.north)) && <option value={brief.north}>{brief.north} degrees from the top</option>}
              </Select>
              <p className="mt-2 text-[0.95rem] text-muted">{facingLine(brief)}</p>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="state" className={LEGEND}>Where is the land?</label>
                <Select id="state" value={brief.ruleSet} onChange={(v) => { const next = { ...brief, ruleSet: v }; delete next.ruleOverrides; set(next); }}>
                  {([["We have figures for these", false], ["No checked figures yet", true]] as const).map(([label, loose]) => <optgroup key={label} label={label}>{STATE_OPTIONS.filter((s) => s.value.startsWith("other:") === loose).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</optgroup>)}
                </Select>
              </div>
              <RulesBox key={brief.ruleSet} brief={brief} set={set} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-9">
            <Choice big legend="House type" name="type" value={brief.houseType} cols="grid-cols-2 max-[17rem]:grid-cols-1 sm:grid-cols-4" onChange={change}
              options={[{ value: "bungalow", label: "Bungalow", sub: "All on one floor", art: <Front floors={1} /> }, { value: "duplex", label: "Duplex", sub: "Two floors, one family", art: <Front floors={2} /> }, { value: "flats", label: "Two flats", sub: "One up, one down", art: <Front floors={2} flats /> }, { value: "selfcontain", label: "Self-contain", sub: "A row of rooms to let", art: <Front floors={1} rooms /> }]} />
            {(flats || rooms) && freed && <Notice tone="warn" role="status" title="The shared side wall is off"><p>We draw {rooms ? "rooms to let" : "flats"} with open ground on both sides. The house no longer stands against your neighbour&apos;s.</p></Notice>}
            {rooms && <>
              <Choice big legend="How many rooms?" name="rooms" cols="grid-cols-4 max-[17rem]:grid-cols-2 sm:grid-cols-7" value={brief.bedrooms} onChange={(n) => beds(n)} options={Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: <span className="text-xl">{min + i}</span> }))} />
              <p className="-mt-6 text-muted">Each one is a home of its own, with its own front door, kitchen and bathroom. They all stand on the ground floor.</p>
              <Notice tone="warn" title="Ask before you plan rooms to let"><p>Many streets and estates allow one or two homes on a plot, not a row of them. Ask the planning office first.</p></Notice>
            </>}
            {!rooms && <Choice big legend={flats ? "Bedrooms in each flat" : "Bedrooms"} name="beds" value={brief.bedrooms} onChange={(n) => beds(n)} options={Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: <span className="text-xl">{min + i}</span> }))} />}
            {!rooms && <div>
              <Choice big legend={flats ? "In each flat, how many bedrooms have their own bathroom?" : "How many bedrooms have their own bathroom?"} name="ens" value={brief.ensuites} onChange={(ensuites) => set({ ...brief, ensuites })} options={Array.from({ length: brief.bedrooms + 1 }, (_, i) => ({ value: i, label: i === 0 ? "None" : i === brief.bedrooms ? (i === 1 ? "1" : "All") : String(i) }))} />
              <More label="Who gets one" className="mt-1"><p>The master bedroom gets the first one. Bedrooms without one share a bathroom.</p></More>
            </div>}
            <Choice big legend={rooms ? "Cars to park inside the compound, for all the rooms" : flats ? "Cars to park inside the compound, for both flats" : "Cars to park inside the compound"} name="cars" value={brief.parking} onChange={(parking) => set({ ...brief, parking })} options={[0, 1, 2, 3, 4].map((n) => ({ value: n, label: n ? String(n) : "None" }))} />
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-x-12 gap-y-9 split:grid-cols-2">
            {FEATURE_GROUPS.map((g, i) => ({ ...g, i, items: rooms ? g.items.filter((f) => ROOMS_FEATURES.has(f)) : g.items })).filter((g) => g.items.length).map(({ i, ...g }) => (
              <fieldset key={g.title}>
                <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-lg font-bold tracking-tight">{flats && i === 0 ? "Rooms in each flat" : g.title}<span className="nums text-[0.9375rem] font-normal tracking-normal text-muted">{count(i)} chosen</span></legend>
                <div className="grid grid-cols-2 gap-2 max-[19rem]:grid-cols-1">{g.items.map((f) => <Tile key={f} checked={brief.features.includes(f)} onChange={(on) => flip(f, on)} label={FEATURE_INFO[f].name} />)}</div>
                <More label="What these are" className="mt-1"><dl className="space-y-2">{g.items.map((f) => <div key={f}><dt className="font-semibold">{FEATURE_INFO[f].name}</dt><dd className="text-muted">{FEATURE_INFO[f].hint}</dd></div>)}</dl></More>
                {/* Always here, so it is read out when it appears. */}
                {g.items.includes("shop") && <div role="status">{shop > 0 && <div className="mt-3"><Notice tone={noRoom ? "bad" : "warn"} title={noRoom ? "Not enough depth for a shop" : "Ask before you plan a shop"}>
                  <p>{noRoom ? `The shop and the gap behind it take ${shop.toFixed(1)} m, which leaves ${Math.max(0, zone.h - shop).toFixed(1)} m for the house. You can still go on, and we will explain your choices.` : `Many streets and estates do not allow one, so ask the planning office first. The house moves ${shop.toFixed(1)} m further from the road.`}</p>
                  {wider && !brief.ruleOverrides && <p>{getRuleSet(brief.ruleSet).state} asks for more open ground when a home has a shop: {wider.setbackFront.value} m in front and {wider.setbackSide.value} m at the sides and back.</p>}
                </Notice></div>}</div>}
              </fieldset>
            ))}
            {!rooms && <RoomSizes brief={brief} set={set} />}
          </div>
        )}

        <div className="dock fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 bg-raised px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-over low:pb-[max(0.375rem,env(safe-area-inset-bottom))] low:pt-1.5 two:static two:mt-10 two:bg-transparent two:p-0 two:shadow-none">
          {step > 0 ? <Button onClick={() => leave(() => setStep(step - 1))} aria-label="Back one step" className="w-12 shrink-0 px-0"><Icon name="back" /></Button> : <PlotSketch brief={brief} as="mini" className="-ml-1 size-12 shrink-0 max-[17rem]:hidden two:hidden" />}
          <p className="nums min-w-0 flex-1 text-[0.875rem] leading-snug text-muted max-[17rem]:sr-only two:hidden" aria-live="polite"><strong className="block truncate text-[0.9375rem] font-bold text-fg">{!four ? plotText(brief) : zone.land ? `${Math.round(landArea(zone.land))} m² plot` : "Check the sides"}</strong><span className="block truncate"><span className="sr-only">{houseText(brief)}{rooms ? "" : `, ${brief.ensuites || "no"} en-suite${brief.ensuites === 1 ? "" : "s"}`}</span><span aria-hidden="true">{rooms ? `${brief.bedrooms} self-contain rooms` : flats ? `Two ${brief.bedrooms}-bed flats` : `${brief.bedrooms}-bed ${brief.houseType}`}</span></span></p>
          <Button type="submit" look="main" className="shrink-0 px-4 max-[17rem]:flex-1 max-[17rem]:shrink max-[17rem]:px-2 two:min-w-64">{step === 0 ? "Next: your house" : step === 1 ? "Next: extras" : "Draw my plans"}</Button>
        </div>
      </form>

      <aside aria-label="Your choices so far" className="hidden two:block">
        <div className="sticky top-6 overflow-hidden rounded-sheet bg-white shadow-sheet">
          <div className="px-4 pb-3 pt-4"><PlotSketch brief={brief} className="w-full" /><p className="nums mt-1 text-[0.9375rem] leading-snug text-muted">{zoneLine(brief)}</p></div>
          <dl className="nums divide-y divide-hairline border-t border-hairline px-4 text-[0.9375rem]" aria-live="polite">
            {[["Plot", <>{plotText(brief)}<br /><span className="font-normal text-muted">{plotOther(brief)}</span></>], ["Rules", stateText(brief)], ["House", houseText(brief)], ...(rooms ? [] : [["En-suites", brief.ensuites || "None"]]), ["Parking", plural(brief.parking, "car")], ["Extras", brief.features.length ? brief.features.map((f) => FEATURE_INFO[f].name).join(", ") : "None"], ...(rooms ? [] : [["Room sizes", askedText(brief) ?? "Our usual sizes"]])].map(([k, v]) => (
              <div key={k as string} className="grid grid-cols-[5.5rem_1fr] gap-2 py-2.5"><dt className="text-muted">{k}</dt><dd className="font-semibold leading-snug first-letter:uppercase">{v}</dd></div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  );
}
