"use client";
import { Component, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import type { Plan } from "@/engine/model";
import { checkPlan, type Check } from "@/engine/checks";
import { storeySheet } from "@/draw/storey";
import { siteSheet } from "@/draw/site";
import { facts, schedule } from "@/lib/schedule";
import { newId, saveProject, toFile } from "@/lib/projects";
import { useChoices } from "@/lib/costChoices";
import { check3d, checkForUpdate } from "@/lib/offline";
import { shareUrl } from "@/lib/share";
import { DISCLAIMER, houseText, nb, plotOther, plotText, sqft, sqm, stateText } from "@/lib/words";
import { Button, Notice } from "./ui";
import { buttonClass } from "./buttons";
import { Icon, type IconName } from "./icons";
import { Viewer2D } from "./Viewer2D";
import { Cost, costText } from "./Cost";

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

interface View3DProps { plan: Plan; roof: boolean; level: number; onFail: () => void }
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

/** A row of small buttons where one is on. */
function Switch<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 overflow-x-auto rounded-sm border-[1.5px] border-ink bg-sheet">
      {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={`press min-h-12 flex-1 whitespace-nowrap border-l-[1.5px] border-ink px-3 text-[0.98rem] font-semibold first:border-l-0 focus-visible:-outline-offset-4 ${o.id === value ? "bg-ink text-white" : "hover:bg-trace-deep"}`}>{o.label}</button>)}
    </div>
  );
}

const STATUS: Record<Check["status"], { icon: IconName; label: string; look: string }> = {
  pass: { icon: "tick", label: "Pass", look: "bg-roof-tint text-roof" }, warning: { icon: "warn", label: "Warning", look: "bg-amber-tint text-amber" }, fail: { icon: "fail", label: "Fail", look: "bg-oxide-tint text-oxide-deep" },
};
const RULE_WORD = { verified: "Verified figure", unverified: "Unverified figure", edited: "Figure you typed" };

function Checks({ plan }: { plan: Plan }) {
  const all = useMemo(() => checkPlan(plan), [plan]);
  const group = (id: Check["group"], title: string, note: string) => (
    <section>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-1 text-soft">{note}</p>
      <ul className="mt-3 divide-y divide-rule border-y-[1.5px] border-ink">
        {all.filter((c) => c.group === id).map((c) => {
          const s = STATUS[c.status];
          return (
            <li key={c.id} className="py-3">
              <div className="flex items-start justify-between gap-3"><h3 className="text-lg">{c.label}</h3><span className={`inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-0.5 text-[0.95rem] font-semibold ${s.look}`}><Icon name={s.icon} size={17} />{s.label}</span></div>
              <p className="nums mt-0.5">{nb(c.line)}</p>
              {c.rule && (
                <details className="text-[0.95rem]"><summary className="flex min-h-10 items-center text-soft underline underline-offset-4">{RULE_WORD[c.rule.status]}: where it comes from</summary>
                  <p>{c.rule.source}. {c.rule.note} Checked {c.rule.checked}. {c.rule.status !== "edited" && <a className="break-all underline" href={c.rule.url} rel="noreferrer" target="_blank">Open the source</a>}</p>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
  return <div className="grid gap-10 md:grid-cols-2">{group("planning", "Planning rules", "Early checks only. Passing them is not planning approval.")}{group("comfort", "Living in it", "Air, sun, noise, visitors and pipes.")}</div>;
}

function Rooms({ plan }: { plan: Plan }) {
  const f = facts(plan);
  return (
    <div className="max-w-3xl">
      <h2 className="text-2xl">Room schedule</h2>
      <p className="mt-1 text-soft">Clear sizes inside the walls, before plaster and tiles.</p>
      {schedule(plan).map((fl) => (
        <table key={fl.key} className="mt-5 w-full border-collapse text-left">
          <caption className="border-b-[1.5px] border-ink pb-1 text-left"><span className="font-head text-lg font-semibold">{fl.title}</span> <span className="nums text-soft">{sqm(fl.gross)} to the outside walls</span></caption>
          <thead className="sr-only"><tr><th scope="col">Room</th><th scope="col">Size</th><th scope="col">Area</th></tr></thead>
          <tbody>{fl.rows.map((r) => <tr key={r.id} className="border-b border-rule"><th scope="row" className="py-1.5 pr-2 font-normal leading-snug">{r.name}</th><td className="whitespace-nowrap py-1.5 pr-3 text-right text-soft">{r.size}</td><td className="whitespace-nowrap py-1.5 text-right font-semibold">{r.area.toFixed(1)} m²</td></tr>)}</tbody>
        </table>
      ))}
      <dl className="nums mt-6 divide-y divide-rule border-y-[1.5px] border-ink">
        {[["Total built-up area, porches included", `${sqm(f.builtUp)} (${sqft(f.builtUp)})`], ["Ground covered by roofs", sqm(f.footprint)], ["Plot covered", `${(f.coverage * 100).toFixed(1)}% of ${sqm(f.plot)}`]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt>{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}
      </dl>
    </div>
  );
}

export function PlanScreen({ plan, initialName, savedId, others, olderEngine }: { plan: Plan; initialName: string; savedId?: string; others: ReactNode; olderEngine: boolean }) {
  const [tab, setTab] = useState<Tab>("plan"), [name, setName] = useState(initialName), [msg, setMsg] = useState<{ bad?: boolean; text: string } | null>(null), [busy, setBusy] = useState<string | null>(null);
  const [no3d, setNo3d] = useState(false), [roof, setRoof] = useState(true), [id] = useState(() => savedId ?? newId());
  const main = plan.buildings[0]!, bq = plan.buildings.find((b) => b.kind === "bq");
  const sheets = useMemo(() => [
    ...main.storeys.map((s) => ({ id: `f${s.level}`, label: s.name, draw: () => storeySheet(plan, main, s) })),
    ...(bq ? [{ id: "bq", label: "BQ", draw: () => storeySheet(plan, bq, bq.storeys[0]!) }] : []), { id: "site", label: "Site", draw: () => siteSheet(plan) },
  ], [plan, main, bq]);
  const [sheet, setSheet] = useState(sheets[0]!.id), [level, setLevel] = useState(main.storeys.length - 1);
  const drawing = useMemo(() => (sheets.find((s) => s.id === sheet) ?? sheets[0]!).draw(), [sheets, sheet]);
  const choices = useChoices(), cost = costText(plan, choices);
  const brief = plan.brief, f = facts(plan), title = name.trim() || "My house";

  useEffect(() => { if (!msg || msg.bad) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  const act = async (what: string, fn: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(what); setMsg(null);
    try { const text = await fn(); if (text) setMsg({ text }); } catch { setMsg({ bad: true, text: `We could not make the ${what}. Check your data connection and try again.` }); }
    setBusy(null);
  };
  const pdf = () => act("PDF", async () => { const { planPdf } = await import("@/export/document"); download(new Blob([await planPdf(plan, { name: title, origin: origin(), date: new Date(), cost: choices })], { type: "application/pdf" }), `${fileName(title)}.pdf`); return "PDF saved to your downloads."; });
  const png = () => act("image", async () => { const { planPng } = await import("@/export/png"); const s = sheets.find((x) => x.id === sheet)!; download(await planPng(drawing, { name: title, line: `${s.label === "Site" ? "Site plan" : s.label}: ${houseText(brief)} on ${plotText(brief)}` }), `${fileName(title)}-${fileName(s.label)}.png`); return `Image of the ${s.label === "Site" ? "site plan" : s.label === "BQ" ? "BQ" : s.label.toLowerCase()} saved to your downloads.`; });
  const file = () => act("project file", async () => { download(new Blob([JSON.stringify(toFile(title, plan))], { type: "application/json" }), `${fileName(title)}.naijaplan.json`); return "Project file saved. Open it again from the Saved page, on any device."; });
  const save = () => { const ok = saveProject({ id, name: title, savedAt: new Date().toISOString(), plan }); setMsg(ok ? { text: "Saved on this device. Find it on the Saved page." } : { bad: true, text: "Your browser is full or not letting us save. Download the project file instead." }); };
  const url = () => shareUrl(origin(), brief, plan.concept.key);
  const copy = () => act("link", async () => { await navigator.clipboard.writeText(url()); return "Link copied. Anyone who opens it sees this plan."; });
  const whatsapp = () => { if (!navigator.onLine) { setMsg({ bad: true, text: "WhatsApp needs a connection to open from here. Copy the link and send it when you are back online." }); return; } const t = `${title}: ${houseText(brief)} on ${plotText(brief)}, ${sqm(f.builtUp)}. See the plan: ${url()}\n\nConcept design only. Not for construction or approval.`; window.open(`https://wa.me/?text=${encodeURIComponent(t)}`, "_blank", "noopener"); };
  const open3d = () => { if (!hasWebGL()) setNo3d(true); setTab("3d"); };
  const levels = main.storeys.map((s) => ({ id: String(s.level), label: s.name }));

  const tool = (label: string, icon: IconName, fn: () => void, key?: string) => <Button onClick={fn} disabled={!!busy && busy === key}><Icon name={icon} />{busy && busy === key ? "Working…" : label}</Button>;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0"><h1 className="text-3xl">{plan.concept.name}</h1><p className="nums mt-1 text-soft">{houseText(brief)} on {plotText(brief)} ({nb(plotOther(brief))}), {stateText(brief)}</p></div>
        <div className="min-w-0">{others}</div>
      </div>
      {olderEngine && <div className="mb-4"><Notice tone="warn">This link was made with an earlier version of NaijaPlan, so this plan may differ from the one the sender saw.</Notice></div>}

      <div className="border-[1.5px] border-ink bg-sheet shadow-sheet">
        <div role="tablist" aria-label="Views of this plan" className="grid grid-cols-5 border-b-[1.5px] border-ink" onKeyDown={(e) => { const i = TABS.findIndex((t) => t.id === tab), n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -9; if (n === -9) return; const t = TABS[(n + TABS.length) % TABS.length]!; if (t.id === "3d") open3d(); else setTab(t.id); document.getElementById(`tab-${t.id}`)?.focus(); }}>
          {TABS.map((t) => <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls="panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => (t.id === "3d" ? open3d() : setTab(t.id))} className={`press min-h-12 border-l-[1.5px] border-ink font-semibold first:border-l-0 focus-visible:-outline-offset-4 ${tab === t.id ? "bg-ink text-white" : "hover:bg-trace-deep"}`}>{t.label}</button>)}
        </div>
        <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "plan" && <><div className="border-b border-rule p-2"><Switch label="Which drawing" value={sheet} options={sheets.map(({ id: i, label }) => ({ id: i, label }))} onChange={setSheet} /></div><div className="h-[min(72svh,46rem)] min-h-96"><Viewer2D key={sheet} drawing={drawing} /></div></>}
          {tab === "3d" && (no3d ? (
            <div className="space-y-4 p-4"><Notice tone="warn" role="alert" title="3D does not work on this device">Your browser could not start 3D graphics, so here is the floor plan instead. Everything else still works.</Notice><div className="h-[60svh] border border-rule"><Viewer2D drawing={drawing} /></div></div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 border-b border-rule p-2">
                <Switch label="Roof" value={roof ? "on" : "off"} options={[{ id: "on", label: "Roof on" }, { id: "off", label: "Roof off" }]} onChange={(v) => setRoof(v === "on")} />
                {!roof && levels.length > 1 && <Switch label="Floor" value={String(level)} options={levels} onChange={(v) => setLevel(Number(v))} />}
              </div>
              <div className="h-[min(68svh,42rem)] min-h-96 bg-[#d6e0e0]" data-testid="viewer3d">
                <Lazy3D plan={plan} roof={roof} level={level} onFail={() => setNo3d(true)} />
              </div>
              <p className="border-t border-rule px-3 py-2 text-[0.95rem] text-soft">Drag to turn, pinch to zoom, two fingers to move. Supports for porches and covers are not shown, because an engineer must decide them.</p>
            </>
          ))}
          {tab === "checks" && <div className="p-4 md:p-6"><Checks plan={plan} /></div>}
          {tab === "rooms" && <div className="p-4 md:p-6"><Rooms plan={plan} /></div>}
          {tab === "cost" && <div className="p-4 md:p-6"><Cost plan={plan} /></div>}
        </div>
        <p className="border-t-[1.5px] border-ink bg-oxide-tint px-4 py-3 font-semibold leading-snug text-oxide-deep">{DISCLAIMER}</p>
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <section aria-labelledby="about">
          <h2 id="about" className="text-2xl">About this plan</h2>
          <p className="mt-2">{plan.concept.idea}</p>
          <dl className="nums mt-3 divide-y divide-rule border-y-[1.5px] border-ink">
            {[["Best feature", nb(plan.bestFeature)], ["Main compromise", nb(plan.compromise)], ["Total built-up area", `${sqm(f.builtUp)} (${sqft(f.builtUp)})`], ["Plot covered", `${(f.coverage * 100).toFixed(1)}%, limit ${Math.round(plan.maxCoverage * 100)}%`], ["Rough building cost", `${cost.range}. ${cost.basis}`]].map(([k, v]) => <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 py-2.5"><dt className="text-soft">{k}</dt><dd className="font-semibold leading-snug">{v}</dd></div>)}
          </dl>
          {plan.notes.map((n) => <p key={n} className="mt-2 text-soft">{n}</p>)}
        </section>
        <section aria-labelledby="take">
          <h2 id="take" className="text-2xl">Take it to your architect</h2>
          <label htmlFor="project-name" className="mb-1 mt-3 block font-semibold">Project name</label>
          <input id="project-name" value={name} maxLength={80} autoComplete="off" name="project" onChange={(e) => setName(e.target.value)} className="min-h-12 w-full rounded-sm border-[1.5px] border-soft bg-sheet px-3" />
          <Button look="main" className="mt-3 w-full text-lg" onClick={pdf} disabled={busy === "PDF"}><Icon name="file" />{busy === "PDF" ? "Making the PDF…" : "Download PDF"}</Button>
          <button type="button" onClick={whatsapp} className={buttonClass("green", "mt-2 w-full")}><Icon name="chat" />Share on WhatsApp</button>
          <div className="mt-2 grid grid-cols-2 gap-2">{tool("Copy link", "link", copy, "link")}{tool("Save here", "save", save)}{tool("Image", "image", png, "image")}{tool("Project file", "folder", file, "project file")}</div>
          <p role={msg?.bad ? "alert" : "status"} className={`mt-3 min-h-6 font-semibold ${msg?.bad ? "text-oxide-deep" : "text-roof"}`}>{msg?.text}</p>
        </section>
      </div>
    </div>
  );
}
