"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { storeySheet } from "@/draw/storey";
import { DRAW_FONT, toSvg } from "@/draw/svg";
import type { Plan } from "@/engine/model";
import { dropUnreadable, listProjects, newId, readProjectFile, removeProject, saveProject, unreadable, type Project } from "@/lib/projects";
import { houseText, plotText } from "@/lib/words";
import { Compare } from "./Compare";
import { Button, Notice, Sheet } from "./ui";
import { buttonClass } from "./buttons";
import { Icon } from "./icons";

let version = 0, snap: { v: number; list: Project[]; lost: number } | null = null;
const listeners = new Set<() => void>();
const MOST = 3;
const ROW = "press-tone flex min-w-0 flex-1 items-center gap-4 p-3 no-underline hover:bg-hover";
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); if (!listeners.size) snap = null; }; };
const read = () => { if (!snap || snap.v !== version) snap = { v: version, list: listProjects(), lost: unreadable() }; return snap; };

export function SavedList() {
  const all = useSyncExternalStore(subscribe, read, () => null), list = all?.list ?? null, lost = all?.lost ?? 0, router = useRouter();
  const [error, setError] = useState<string | null>(null), [gone, setGone] = useState<Project | null>(null), input = useRef<HTMLInputElement>(null);
  /** Null while the list is a list. An array of ids while plans are being ticked for comparison. */
  const [ticked, setTicked] = useState<string[] | null>(null), [show, setShow] = useState(false);
  const chosen = (ticked ?? []).flatMap((id) => list?.find((p) => p.id === id) ?? []), full = chosen.length >= MOST;
  const openFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    if (f.size > 3_000_000) { setError("This file is too big to be a NaijaPlan project."); return; }
    const r = await readProjectFile(await f.text());
    if (input.current) input.current.value = "";
    if (!r.ok) { setError(r.why); return; }
    const id = newId();
    saveProject({ id, name: r.name, savedAt: new Date().toISOString(), plan: r.plan });
    router.push(`/design/#saved=${id}`);
  };
  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap gap-2">
        <Link href="/design/" className={buttonClass("main", "max-sm:flex-1")}>Start a new plan</Link>
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" id="open-file" tabIndex={-1} aria-label="Project file" onChange={(e) => void openFile(e.target.files?.[0])} />
        <Button className="max-sm:flex-1" onClick={() => input.current?.click()}><Icon name="folder" />Open a file</Button>
      </div>
      {error && <Notice tone="bad" role="alert" title="We could not open that file">{error}</Notice>}
      {lost > 0 && <Notice tone="warn" title={lost === 1 ? "One saved plan cannot be opened" : `${lost} saved plans cannot be opened`}><p>{lost === 1 ? "It is" : "They are"} damaged, or saved by a newer NaijaPlan. Reload this page once to get the newest version. We have not deleted anything.</p><Button onClick={() => { if (window.confirm("Delete what cannot be opened? This cannot be undone.")) { dropUnreadable(); changed(); } }}>Delete {lost === 1 ? "it" : "them"}</Button></Notice>}
      {gone && <div role="status" className="toast flex items-center justify-between gap-3 rounded-sheet bg-fg py-1 pl-4 pr-1 text-page"><p className="min-w-0 truncate">Deleted {gone.name}.</p><button type="button" className="press min-h-12 px-4 font-bold underline underline-offset-4" onClick={() => { saveProject(gone); setGone(null); changed(); }}>Undo</button></div>}
      {/* Holds the space until the saved plans have been read, so the page does not jump. */}
      {list === null && <div aria-hidden="true" className="h-[8.5rem]" />}
      {list?.length === 0 && !lost && <div className="flex min-h-[8.5rem] items-center gap-5 max-[17rem]:flex-col max-[17rem]:items-start rounded-sheet bg-raised p-5 shadow-rest"><svg viewBox="0 0 120 150" aria-hidden="true" className="h-24 shrink-0 text-line" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="9 7"><path d="M10 10h100v130H10zM10 60h55M65 10v90M65 100h45" /></svg><div><p className="text-xl font-bold tracking-tight">Nothing saved yet</p><p className="mt-1 text-muted">Open any plan and press &quot;Save here&quot;.</p></div></div>}
      {!!list && list.length > 1 && (
        <div className="flex min-h-12 items-center justify-between gap-3">
          <p className="text-muted" aria-live="polite">{!ticked ? `${list.length} plans` : chosen.length < 2 ? "Tick two or three plans" : full ? "Three ticked, the most that fit" : "Two ticked"}</p>
          {ticked ? <Button onClick={() => setTicked(null)}>Cancel</Button> : <Button onClick={() => { setTicked([]); setGone(null); }}><Icon name="table" />Compare plans</Button>}
        </div>
      )}
      {!!list?.length && (
        <ul className="space-y-3">
          {list.map((p) => (
            <li key={p.id} className={`flex items-center overflow-hidden rounded-sheet bg-raised shadow-rest ${ticked ? "" : "pr-1"}`}>
              {ticked ? <Pick p={p} on={ticked.includes(p.id)} off={full && !ticked.includes(p.id)} flip={() => setTicked(ticked.includes(p.id) ? ticked.filter((x) => x !== p.id) : [...ticked, p.id])} /> : <>
              <Link href={`/design/#saved=${p.id}`} className={ROW}><Thumb plan={p.plan} /><About p={p} /></Link>
              <Button look="quiet" aria-label={`Delete ${p.name}`} className="w-12 shrink-0 px-0" onClick={() => { removeProject(p.id); setGone(p); changed(); }}><Icon name="bin" /></Button>
              </>}
            </li>
          ))}
        </ul>
      )}
      {ticked && (
        <div className="dock sticky bottom-0 z-10 -mx-4 bg-raised px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-over sm:mx-0 sm:rounded-sheet sm:pb-3">
          <Button look="main" className="w-full" disabled={chosen.length < 2} onClick={() => setShow(true)}>{chosen.length < 2 ? "Compare" : `Compare ${chosen.length} plans`}</Button>
        </div>
      )}
      <Sheet open={show && chosen.length > 1} onClose={() => setShow(false)} title={`Compare ${chosen.length} saved plans`}>
        {show && chosen.length > 1 && <Compare items={chosen.map((p) => ({ id: p.id, name: p.name, idea: p.plan.concept.name, plan: p.plan, href: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/design/#saved=${p.id}` }))} />}
      </Sheet>
    </div>
  );
}

const About = ({ p }: { p: Project }) => <span className="min-w-0"><span className="block truncate text-lg font-bold leading-snug tracking-tight">{p.name}</span><span className="nums block text-[0.9375rem] leading-snug text-muted">{houseText(p.plan.brief)} on {plotText(p.plan.brief)}</span><span className="nums block text-[0.9375rem] leading-snug text-muted">Saved {new Date(p.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></span>;

/** The whole row is the checkbox, so it is as easy to hit as the link it replaces. */
function Pick({ p, on, off, flip }: { p: Project; on: boolean; off: boolean; flip: () => void }) {
  return (
    <label className={`${ROW} relative has-[:focus-visible]:outline-3 has-[:focus-visible]:-outline-offset-3 has-[:focus-visible]:outline-fg ${off ? "text-muted" : "cursor-pointer"}`}>
      <input type="checkbox" checked={on} disabled={off} onChange={flip} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default" />
      <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-control ${on ? "bg-fg text-page" : off ? "shadow-[inset_0_0_0_1.5px_var(--hairline)]" : "bg-raised shadow-[inset_0_0_0_1.5px_var(--edge)]"}`}>{on && <Icon name="tick" size={18} />}</span>
      <Thumb plan={p.plan} /><About p={p} />
    </label>
  );
}

/** The plan itself is the easiest thing to recognise in a list. */
function Thumb({ plan }: { plan: Plan }) {
  const svg = useMemo(() => toSvg(storeySheet(plan, plan.buildings[0]!, plan.buildings[0]!.storeys[0]!, true), { font: DRAW_FONT }), [plan]);
  return <span aria-hidden="true" className="h-20 w-16 shrink-0 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}
