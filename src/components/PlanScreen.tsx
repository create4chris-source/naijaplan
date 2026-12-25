"use client";
import { Component, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { homes, shopDepth, type Plan } from "@/engine/model";
import { checkPlan, type Check } from "@/engine/checks";
import { storeySheet } from "@/draw/storey";
import { siteSheet } from "@/draw/site";
import { facts, schedule } from "@/lib/schedule";
import { newId, saveProject, toFile } from "@/lib/projects";
import { useChoices } from "@/lib/costChoices";
import { check3d, checkForUpdate } from "@/lib/offline";
import { planHash, shareUrl } from "@/lib/share";
import { houseText, nb, plotOther, plotText, plural, sqft, sqm, stateText } from "@/lib/words";
import { Button, More, Notice, Sheet } from "./ui";
import { Contact, Safety } from "./Shell";
import { buttonClass } from "./buttons";
import { Icon, type IconName } from "./icons";
import { Viewer2D } from "./Viewer2D";
import { Cost, costText } from "./Cost";
import { Bench } from "./Bench";
import { Furniture, Switch, short } from "./drawbar";

const origin = () => `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}`;
const fileName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "naijaplan";

function download(data: Blob, name: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(data);
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
function hasWebGL() {
  try { const c = document.createElement("canvas"), g = c.getContext("webgl2"); g?.getExtension("WEBGL_lose_context")?.loseContext(); return !!g; } catch { return false; }
}

class Guard extends Component<{ onFail: () => void; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch() { this.props.onFail(); }
  override render() { return this.state.bad ? null : this.props.children; }
}

interface View3DProps { plan: Plan; roof: boolean; level: number; loose: boolean; onFail: () => void }
/** The 3D code is large, so it is fetched on request. A dropped connection gets its own message and a retry. */
function Lazy3D(props: View3DProps) {
  const [View, setView] = useState<ComponentType<View3DProps> | null>(null), [round, setRound] = useState(0), [bad, setBad] = useState(false);
  useEffect(() => { let live = true; import("./Viewer3D").then((m) => { if (live) setView(() => m.default); void check3d(); }, () => { if (live) setBad(true); checkForUpdate(); }); return () => { live = false; }; }, [round]);
  if (View) return <Guard onFail={props.onFail}><View {...props} /></Guard>;
  return bad
    ? <div role="alert" className="grid h-full place-content-center justify-items-center gap-3 p-6 text-center"><p className="font-semibold">{navigator.onLine ? "The 3D view did not finish downloading. Check your data connection." : "The 3D view is not saved on this device yet. Open it once with a connection and it will work offline after that."}</p><Button onClick={() => { setBad(false); setRound(round + 1); }}>Try again</Button></div>
    : <div role="status" className="grid h-full place-items-center p-6 text-center font-semibold">Loading the 3D view. It is a bigger download, so we only fetch it when you ask.</div>;
}

type Tab = "plan" | "3d" | "checks" | "rooms" | "cost";
const TABS: { id: Tab; label: string }[] = [{ id: "plan", label: "Plan" }, { id: "3d", label: "3D" }, { id: "checks", label: "Checks" }, { id: "rooms", label: "Rooms" }, { id: "cost", label: "Cost" }];

const STATUS: Record<Check["status"], { icon: IconName; label: string; look: string }> = {
  pass: { icon: "tick", label: "Pass", look: "bg-pass-tint text-pass" }, warning: { icon: "warn", label: "Warning", look: "bg-warning-tint text-warning" }, fail: { icon: "fail", label: "Fail", look: "bg-fail-tint text-fail" },
};
const Status = ({ of }: { of: Check["status"] }) => <span className={`inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 text-[0.875rem] font-bold leading-none ${STATUS[of].look}`}><Icon name={STATUS[of].icon} size={16} />{STATUS[of].label}</span>;
const RULE_WORD = { verified: "Verified figure", quoted: "Partly checked figure", unverified: "Unverified figure", edited: "Figure you typed" };
const Source = ({ rule: r }: { rule: NonNullable<Check["rule"]> }) => <p>{r.source}. {r.note} Checked {r.checked}. {r.status !== "edited" && <a className="link break-all" href={r.url} rel="noreferrer" target="_blank">Open the source</a>}</p>;

/** What needs attention comes first and in full. Passes are a short list that opens. */
function Checks({ plan }: { plan: Plan }) {
  const all = useMemo(() => checkPlan(plan), [plan]);
  const open = [...all.filter((c) => c.status === "fail"), ...all.filter((c) => c.status === "warning")], passed = all.filter((c) => c.status === "pass");
  return (
    <div className="max-w-3xl">
      <h2 className="text-2xl">{open.length ? `${plural(open.length, "thing")} to look at` : "Nothing to sort out"}</h2>
      <p className="mt-1 text-muted">Early checks only. Passing them is not planning approval.</p>
      <ul className="mt-4 space-y-3">
        {open.map((c) => (
          <li key={c.id} className="rounded-sheet bg-page p-4">
            <div className="flex items-start justify-between gap-3"><h3 className="text-lg leading-snug">{c.label}</h3><Status of={c.status} /></div>
            <p className="nums mt-1.5">{nb(c.line)}</p>
            {c.rule && <More label={`${RULE_WORD[c.rule.status]}: see the source`} className="-mb-2 mt-1"><Source rule={c.rule} /></More>}
          </li>
        ))}
      </ul>
      {(["planning", "comfort"] as const).map((g) => {
        const list = passed.filter((c) => c.group === g);
        return !!list.length && (
          <section key={g} className="mt-8">
            <h2 className="text-xl">{g === "planning" ? "Planning rules passed" : "Living in it, passed"}</h2>
            {g === "planning" && list.some((c) => c.rule?.status === "quoted") && <p className="mt-1 text-warning"><strong>Partly checked.</strong> We read these figures as quotes from the regulation, not in the full document. Confirm them with the planning office.</p>}
            <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
              {list.map((c) => (
                <li key={c.id}>
                  <details>
                    <summary className="flex min-h-12 items-center gap-3 py-1"><h3 className="flex-1 text-base font-semibold tracking-normal">{c.label}</h3><Status of="pass" /><span className="turn text-muted"><Icon name="down" size={18} /></span></summary>
                    <div className="nums max-w-prose space-y-2 pb-4"><p>{nb(c.line)}</p>{c.rule && <div className="text-[0.9375rem] text-muted"><p className="font-semibold">{RULE_WORD[c.rule.status]}</p><Source rule={c.rule} /></div>}</div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const Facts = ({ rows }: { rows: [string, ReactNode][] }) => <dl className="nums divide-y divide-hairline border-y border-hairline">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-5 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold leading-snug">{v}</dd></div>)}</dl>;

function Rooms({ plan }: { plan: Plan }) {
  const f = facts(plan);
  return (
    <div className="max-w-3xl">
      <h2 className="text-2xl">Room sizes</h2>
      <p className="mt-1 text-muted">Clear sizes inside the walls, before plaster and tiles. Under each room is the furniture we drew in it, with a clear way left between the doors.</p>
      {schedule(plan).map((fl) => (
        <table key={fl.key} className="mt-6 w-full border-collapse text-left">
          <caption className="border-b-2 border-fg pb-1.5 text-left"><span className="flex items-baseline justify-between gap-3"><span className="text-lg font-bold tracking-tight">{fl.title}</span><span className="nums text-right text-[0.9375rem] text-muted">{sqm(fl.gross)} to the outside walls</span></span></caption>
          <thead className="sr-only"><tr><th scope="col">Room</th><th scope="col">Size</th><th scope="col">Area</th></tr></thead>
          <tbody>{fl.rows.map((r) => <tr key={r.id} className="border-b border-hairline"><th scope="row" className="py-2 pr-2 font-semibold leading-snug">{r.name}{r.fits && <span className="block text-[0.875rem] font-normal text-muted first-letter:uppercase">{nb(r.fits)}</span>}</th><td className="whitespace-nowrap py-2 pr-3 text-right text-[0.9375rem] text-muted">{r.size}</td><td className="whitespace-nowrap py-2 text-right font-semibold">{r.area.toFixed(1)} m²</td></tr>)}</tbody>
        </table>
      ))}
      <div className="mt-8"><Facts rows={[["Total built-up area, porches included", `${sqm(f.builtUp)} (${sqft(f.builtUp)})`], ["Ground covered by roofs", sqm(f.footprint)], ["Plot covered", `${(f.coverage * 100).toFixed(1)}% of ${sqm(f.plot)}`]]} /></div>
    </div>
  );
}

export function PlanScreen({ plan: given, initialName, savedId, back, others, olderEngine, lostWalls = false }: { plan: Plan; initialName: string; savedId?: string; back: { href: string; label: string }; others?: ReactNode; olderEngine: boolean; lostWalls?: boolean }) {
  const [plan, setPlan] = useState(given), [moving, setMoving] = useState(false);
  const [tab, setTab] = useState<Tab>("plan"), [byKey, setByKey] = useState(false), [name, setName] = useState(initialName), [msg, setMsg] = useState<{ bad?: boolean; text: string } | null>(null), [busy, setBusy] = useState<string | null>(null), [more, setMore] = useState(false);
  const [no3d, setNo3d] = useState(false), [roof, setRoof] = useState(true), [loose, setLoose] = useState(true), [id] = useState(() => savedId ?? newId());
  const main = plan.buildings[0]!;
  const sheets = useMemo(() => [
    ...main.storeys.map((s) => ({ id: `f${s.level}`, label: s.name, draw: () => storeySheet(plan, main, s, false, loose) })),
    ...plan.buildings.slice(1).map((b) => ({ id: b.id, label: b.kind === "bq" ? "BQ" : b.name, draw: () => storeySheet(plan, b, b.storeys[0]!, false, loose) })), { id: "site", label: "Site", draw: () => siteSheet(plan) },
  ], [plan, main, loose]);
  const [sheet, setSheet] = useState(sheets[0]!.id), [level, setLevel] = useState(main.storeys.length - 1);
  const drawing = useMemo(() => (sheets.find((s) => s.id === sheet) ?? sheets[0]!).draw(), [sheets, sheet]);
  const choices = useChoices(), cost = costText(plan, choices);
  const brief = plan.brief, f = facts(plan), title = name.trim() || "My house";

  const tabs = useRef<HTMLDivElement>(null);
  // Large text makes the row of tabs slide. Keep the open one in the middle.
  useEffect(() => { const row = tabs.current, t = document.getElementById(`tab-${tab}`); if (row && t && row.scrollWidth > row.clientWidth) row.scrollTo({ left: t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); }, [tab]);
  useEffect(() => { if (!msg || msg.bad) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  const act = async (what: string, fn: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(what); setMsg(null);
    try { const text = await fn(); if (text) setMsg({ text }); } catch { setMsg({ bad: true, text: `We could not make the ${what}. Check your data connection and try again.` }); }
    setBusy(null);
  };
  const pdf = () => act("PDF", async () => { const { planPdf } = await import("@/export/document"); download(new Blob([await planPdf(plan, { name: title, origin: origin(), date: new Date(), cost: choices, loose })], { type: "application/pdf" }), `${fileName(title)}.pdf`); return "PDF saved to your downloads."; });
  const png = () => act("image", async () => { const { planPng } = await import("@/export/png"); const s = sheets.find((x) => x.id === sheet)!; download(await planPng(drawing, { name: title, line: `${s.label === "Site" ? "Site plan" : s.label}: ${houseText(brief)} on ${plotText(brief)}` }), `${fileName(title)}-${fileName(s.label)}.png`); return `Image of the ${s.label === "Site" ? "site plan" : s.label === "BQ" ? "BQ" : s.label.toLowerCase()} saved to your downloads.`; });
  const file = () => act("project file", async () => { download(new Blob([JSON.stringify(toFile(title, plan))], { type: "application/json" }), `${fileName(title)}.naijaplan.json`); return "Project file saved. Open it again from the Saved page, on any device."; });
  const save = () => { const ok = saveProject({ id, name: title, savedAt: new Date().toISOString(), plan }); setMsg(ok ? { text: "Saved on this device. Find it on the Saved page." } : { bad: true, text: "Your browser is full or not letting us save. Download the project file instead." }); };
  const url = () => shareUrl(origin(), brief, plan.concept.key, plan.edits);
  const copy = () => act("link", async () => { await navigator.clipboard.writeText(url()); return "Link copied. Anyone who opens it sees this plan."; });
  const whatsapp = () => { if (!navigator.onLine) { setMsg({ bad: true, text: "WhatsApp needs a connection to open from here. Copy the link and send it when you are back online." }); return; } const t = `${title}: ${houseText(brief)} on ${plotText(brief)}, ${sqm(f.builtUp)}. See the plan: ${url()}\n\nConcept design only. Not for construction or approval.`; window.open(`https://wa.me/?text=${encodeURIComponent(t)}`, "_blank", "noopener"); };
  const moved = (plan.edits?.moves.length ?? 0) + (plan.edits?.doors?.length ?? 0);
  /** Keep the address in step, so a refresh or a copied address shows the walls and doors where they are now. */
  const change = (p: Plan) => { setPlan(p); if (!savedId) window.history.replaceState(window.history.state, "", planHash(p.brief, p.concept.key, p.edits)); };
  const doneMoving = (changed: boolean) => { setMoving(false); if (changed) setMsg({ text: "Plan changed. Press Save here to keep it." }); };
  const open3d = () => { if (!hasWebGL()) setNo3d(true); setTab("3d"); };
  const levels = main.storeys.map((s) => ({ id: String(s.level), label: s.name, short: short(s.name) }));
  const pick = (t: Tab, key = false) => { setByKey(key); if (t === "3d") open3d(); else setTab(t); };
  const on = TABS.findIndex((t) => t.id === tab), drawn = tab === "plan" || tab === "3d";
  /** The drawing fills what the title, the tabs, the notice and the bar leave free on the first screen. On a phone held sideways it fills the screen itself. */
  const LOW = "low:h-[calc(100svh-4rem)] low:min-h-60";
  const tall = `h-[calc(100svh-20.5rem)] min-h-88 pane:h-[calc(100svh-15.5rem)] pane:min-h-128 ${LOW}`, tallLess = `h-[calc(100svh-23.5rem)] min-h-88 pane:h-[calc(100svh-18.5rem)] pane:min-h-128 ${LOW}`;
  const floor = sheet.startsWith("f") ? Number(sheet.slice(1)) : null, movingAt = floor ?? 0;

  const extra = (label: string, sub: string, icon: IconName, fn: () => unknown, key: string) => (
    <li><button type="button" onClick={() => { setMore(false); void fn(); }} disabled={busy === key} className="press-tone flex min-h-16 w-full items-center gap-4 rounded-control px-2 text-left hover:bg-hover"><Icon name={icon} size={24} /><span><span className="block font-semibold">{label}</span><span className="block text-[0.9375rem] text-muted">{sub}</span></span></button></li>
  );
  return (
    <div className="pb-24 pane:pb-0">
      <div className="mb-2 flex items-center max-[14.5rem]:flex-wrap max-[14.5rem]:justify-between gap-1 pane:mb-4">
        <a href={back.href} aria-label={back.label} className="press -ml-3 grid size-12 shrink-0 place-items-center rounded-control hover:bg-hover"><Icon name="back" /></a>
        <div className="min-w-0 flex-1 max-[14.5rem]:order-last max-[14.5rem]:basis-full"><h1 className="truncate max-[21rem]:whitespace-normal text-xl leading-tight md:text-3xl low:text-xl">{plan.concept.name}</h1><p className="nums truncate max-[21rem]:whitespace-normal text-[0.9375rem] leading-snug text-muted">{brief.attached || brief.plot.kind === "quad" || homes(brief) > 1 || shopDepth(brief) ? `${plotText(brief)}, ${houseText(brief).replace("-bedroom", "-bed").replace(" and a", " +").replace(/^T/, "t")}` : `${houseText(brief)} on ${plotText(brief)}`}</p></div>
        <Button look="quiet" onClick={save} className="-mr-2 shrink-0 px-3" aria-label="Save here"><Icon name="save" /><span className="max-sm:hidden">Save here</span></Button>
      </div>
      {olderEngine && <div className="mb-3"><Notice tone="warn">This link was made with an earlier version of NaijaPlan, so this plan may differ from the one the sender saw.</Notice></div>}

      {lostWalls && <div className="mb-3"><Notice tone="warn">The walls or doors moved in this link no longer fit, so this is the plan before they were moved. Ask the sender for a fresh link or the project file.</Notice></div>}

      <div className="pane:grid pane:grid-cols-[minmax(0,1fr)_clamp(17rem,31.25vw,20rem)] pane:items-start pane:gap-[clamp(1.25rem,3vw,2rem)]">
        <div className="-mx-4 overflow-hidden bg-white shadow-sheet sm:mx-0 sm:rounded-sheet">
          {/* With large text the five names do not fit on a phone, so the row slides. */}
          <div ref={tabs} className="swipe border-b border-hairline"><div className="relative min-w-[19.5rem]">
            <div role="tablist" aria-label="Views of this plan" className="grid grid-cols-5" onKeyDown={(e) => { const n = e.key === "ArrowRight" ? on + 1 : e.key === "ArrowLeft" ? on - 1 : -9; if (n === -9) return; const t = TABS[(n + TABS.length) % TABS.length]!; pick(t.id, true); document.getElementById(`tab-${t.id}`)?.focus(); }}>
              {TABS.map((t) => <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls="panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => pick(t.id)} className={`press-tone min-h-12 font-semibold focus-visible:-outline-offset-4 ${tab === t.id ? "text-fg" : "text-muted hover:text-fg"}`}>{t.label}</button>)}
            </div>
            <span aria-hidden="true" className={`absolute bottom-0 left-0 h-[3px] w-1/5 bg-fg ${byKey ? "" : "tab-bar"}`} style={{ transform: `translateX(${on * 100}%)` }} />
          </div></div>
          {!drawn && <Safety className="px-4 py-3" />}
          <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === "plan" && <><div className={floor !== null ? tallLess : tall}><Viewer2D key={sheet} drawing={drawing} tools={<Switch label="Which drawing" value={sheet} options={sheets.map(({ id: i, label }) => ({ id: i, label, short: short(label) }))} onChange={setSheet} />} extra={sheet !== "site" && <Furniture on={loose} set={setLoose} />} /></div>
              {floor !== null && <button type="button" onClick={() => setMoving(true)} className="press-tone flex min-h-12 w-full items-center gap-2.5 border-t border-hairline px-4 text-left font-semibold hover:bg-hover focus-visible:-outline-offset-4"><Icon name="walls" /><span className="flex-1">Change this plan</span>{moved > 0 && <span className="text-[0.9375rem] font-normal text-muted">{plural(moved, "change")}</span>}<Icon name="next" size={18} /></button>}
            </>}
            {tab === "3d" && (no3d ? (
              <div className="space-y-4 p-4"><Notice tone="warn" role="alert" title="3D does not work on this device">Your browser could not start 3D graphics, so here is the floor plan instead. Everything else still works.</Notice><div className="h-[60svh]"><Viewer2D drawing={drawing} /></div></div>
            ) : (
              <>
                <div className={`flex flex-col ${tall}`}>
                  <div className="min-h-0 flex-1 bg-model-sky" data-testid="viewer3d"><Lazy3D plan={plan} roof={roof} level={level} loose={loose} onFail={() => setNo3d(true)} /></div>
                  <div className="flex items-center justify-between gap-2 p-1.5 max-[17rem]:flex-wrap">
                    <Switch label="Roof" value={roof ? "on" : "off"} options={[{ id: "on", label: "Roof on" }, { id: "off", label: "Roof off" }]} onChange={(v) => setRoof(v === "on")} />
                    <div className="flex items-center gap-1.5">
                      {!roof && levels.length > 1 && <Switch label="Floor" value={String(level)} options={levels} onChange={(v) => setLevel(Number(v))} />}
                      {!roof && <Furniture on={loose} set={setLoose} />}
                    </div>
                  </div>
                </div>
              </>
            ))}
            {tab === "checks" && <div className="p-4 pt-6 md:p-6"><Checks plan={plan} /></div>}
            {tab === "rooms" && <div className="p-4 pt-6 md:p-6"><Rooms plan={plan} /></div>}
            {tab === "cost" && <div className="p-4 pt-6 md:p-6"><Cost plan={plan} /></div>}
          </div>
          {drawn && <Safety className="px-4 py-3" />}
          {tab === "3d" && !no3d && <p className="px-4 py-3 text-[0.9375rem] text-muted">Drag to turn, pinch to zoom, two fingers to move. Supports for porches and covers are not shown, because an engineer must decide them.</p>}
        </div>

        <div className="mt-8 grid gap-8 md:grid-cols-2 pane:mt-0 pane:grid-cols-1">
          <section aria-labelledby="take">
            <h2 id="take" className="text-xl">Take it to your architect</h2>
            <label htmlFor="project-name" className="mb-1.5 mt-3 block font-semibold">Project name</label>
            <input id="project-name" value={name} maxLength={80} autoComplete="off" name="project" onChange={(e) => setName(e.target.value)} className="min-h-12 w-full rounded-control bg-raised px-3 shadow-[inset_0_0_0_1px_var(--edge)]" />
            {/* On phones these stay in reach at the bottom of the screen. */}
            <div className="dock fixed inset-x-0 bottom-0 z-20 flex gap-1.5 bg-raised pane:gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-over not-pane:sm:justify-end not-pane:low:pb-[max(0.375rem,env(safe-area-inset-bottom))] not-pane:low:pt-1.5 pane:static pane:mt-3 pane:grid pane:grid-cols-[1fr_auto] pane:bg-transparent pane:p-0 pane:shadow-none">
              <Button look="main" className="flex-1 whitespace-nowrap px-2.5 max-sm:px-1.5 max-sm:text-[0.9375rem] not-pane:sm:max-w-72 pane:col-span-2" onClick={pdf} disabled={busy === "PDF"}><span className="max-sm:hidden"><Icon name="file" /></span>{busy === "PDF" ? "Making…" : <span><span className="max-[14.5rem]:sr-only">Download </span>PDF</span>}</Button>
              <button type="button" onClick={whatsapp} aria-label="Share on WhatsApp" className={buttonClass("plain", "whitespace-nowrap px-2.5 max-sm:px-2 max-sm:gap-1 max-sm:text-[0.9375rem] max-[20rem]:w-12 max-[20rem]:shrink-0 max-[17rem]:w-[48px]")}><Icon name="chat" /><span className="max-[20rem]:hidden pane:hidden">WhatsApp</span><span className="not-pane:hidden">Share on WhatsApp</span></button>
              <Button onClick={() => setMore(true)} aria-label="More ways to save or send" className="w-12 shrink-0 px-0 max-[17rem]:w-[48px]"><Icon name="more" /></Button>
            </div>
            <div role={msg?.bad ? "alert" : "status"} className="pointer-events-none fixed inset-x-0 bottom-22 z-30 px-4 pane:static pane:mt-3 pane:px-0">
              {msg && <p key={msg.text} className={`toast pointer-events-auto mx-auto flex max-w-md items-start gap-2.5 rounded-sheet px-4 py-3 font-semibold leading-snug shadow-over pane:shadow-none ${msg.bad ? "bg-fail-tint text-fail" : "bg-pass-tint text-pass"}`}><Icon name={msg.bad ? "fail" : "tick"} /><span className="flex-1">{msg.text}</span>{msg.bad && <button type="button" aria-label="Close this message" className="-my-3 -mr-4 grid size-12 shrink-0 place-items-center" onClick={() => setMsg(null)}><Icon name="close" size={18} /></button>}</p>}
            </div>
            <Sheet open={more} onClose={() => setMore(false)} title="More ways to save or send">
              <ul className="-mx-2">
                {extra("Copy link", "Anyone who opens it sees this plan", "link", copy, "link")}
                {extra("Image", "A picture of the drawing you have open", "image", png, "image")}
                {extra("Project file", "Open it again on any device", "folder", file, "project file")}
              </ul>
            </Sheet>
          </section>
          <section aria-labelledby="about">
            <h2 id="about" className="text-xl">About this plan</h2>
            <p className="mb-3 mt-2">{plan.concept.idea}</p>
            <ul className="mb-4 space-y-2">{([["Best feature", plan.bestFeature, "tick", "text-pass"], ["Main compromise", plan.compromise, "minus", "text-warning"]] as const).map(([k, v, icon, tone]) => <li key={k} className="grid grid-cols-[1.375rem_1fr] gap-2"><span className={tone}><Icon name={icon} /></span><span><span className={`block font-semibold ${tone}`}>{k}</span>{nb(v)}</span></li>)}</ul>
            <Facts rows={[["Built-up area", <>{sqm(f.builtUp)} ({sqft(f.builtUp)})</>], ["Plot covered", `${(f.coverage * 100).toFixed(1)}%, limit ${Math.round(plan.maxCoverage * 100)}%`], [brief.plot.unit === "ft" ? "Plot in metres" : "Plot in feet", nb(plotOther(brief))], ["Rules", stateText(brief)], ["Rough building cost", <>{cost.range}<span className="block text-[0.875rem] font-normal text-muted">{cost.basis}</span></>]]} />
            {plan.notes.map((n) => <p key={n} className="mt-3 text-muted">{n}</p>)}
            {others && <div className="mt-4">{others}</div>}
            <Contact className="mt-4" text={`Hello NaijaPlan. I have a question about this plan, or I found a mistake in it: ${url()}`}>Ask about this plan on WhatsApp</Contact>
          </section>
        </div>
      </div>
      {moving && <Bench plan={plan} level={movingAt} loose={loose} setLoose={setLoose} onChange={change} onDone={doneMoving} />}
    </div>
  );
}
