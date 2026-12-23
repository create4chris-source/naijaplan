"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { storeySheet } from "@/draw/storey";
import { DRAW_FONT, toSvg } from "@/draw/svg";
import type { Plan } from "@/engine/model";
import { listProjects, newId, readProjectFile, removeProject, saveProject, type Project } from "@/lib/projects";
import { houseText, plotText } from "@/lib/words";
import { Button, Notice } from "./ui";
import { buttonClass } from "./buttons";
import { Icon } from "./icons";

let version = 0, snap: { v: number; list: Project[] } | null = null;
const listeners = new Set<() => void>();
const changed = () => { version++; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); if (!listeners.size) snap = null; }; };
const read = () => { if (!snap || snap.v !== version) snap = { v: version, list: listProjects() }; return snap.list; };

export function SavedList() {
  const list = useSyncExternalStore<Project[] | null>(subscribe, read, () => null), router = useRouter();
  const [error, setError] = useState<string | null>(null), [gone, setGone] = useState<Project | null>(null), input = useRef<HTMLInputElement>(null);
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
      {gone && <div role="status" className="toast flex items-center justify-between gap-3 rounded-sheet bg-fg py-1 pl-4 pr-1 text-page"><p className="min-w-0 truncate">Deleted {gone.name}.</p><button type="button" className="press min-h-12 px-4 font-bold underline underline-offset-4" onClick={() => { saveProject(gone); setGone(null); changed(); }}>Undo</button></div>}
      {/* Holds the space until the saved plans have been read, so the page does not jump. */}
      {list === null && <div aria-hidden="true" className="h-[8.5rem]" />}
      {list?.length === 0 && <div className="flex min-h-[8.5rem] items-center gap-5 rounded-sheet bg-raised p-5 shadow-rest"><svg viewBox="0 0 120 150" aria-hidden="true" className="h-24 shrink-0 text-line" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="9 7"><path d="M10 10h100v130H10zM10 60h55M65 10v90M65 100h45" /></svg><div><p className="text-xl font-bold tracking-tight">Nothing saved yet</p><p className="mt-1 text-muted">Open any plan and press &quot;Save here&quot;.</p></div></div>}
      {!!list?.length && (
        <ul className="space-y-3">
          {list.map((p) => (
            <li key={p.id} className="flex items-center overflow-hidden rounded-sheet bg-raised pr-1 shadow-rest">
              <Link href={`/design/#saved=${p.id}`} className="press-tone flex min-w-0 flex-1 items-center gap-4 p-3 no-underline hover:bg-hover"><Thumb plan={p.plan} /><span className="min-w-0"><span className="block truncate text-lg font-bold leading-snug tracking-tight">{p.name}</span><span className="nums block text-[0.9375rem] leading-snug text-muted">{houseText(p.plan.brief)} on {plotText(p.plan.brief)}</span><span className="nums block text-[0.9375rem] leading-snug text-muted">Saved {new Date(p.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></span></Link>
              <Button look="quiet" aria-label={`Delete ${p.name}`} className="w-12 shrink-0 px-0" onClick={() => { removeProject(p.id); setGone(p); changed(); }}><Icon name="bin" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The plan itself is the easiest thing to recognise in a list. */
function Thumb({ plan }: { plan: Plan }) {
  const svg = useMemo(() => toSvg(storeySheet(plan, plan.buildings[0]!, plan.buildings[0]!.storeys[0]!, true), { font: DRAW_FONT }), [plan]);
  return <span aria-hidden="true" className="h-20 w-16 shrink-0 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}
