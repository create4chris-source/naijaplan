"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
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
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" id="open-file" tabIndex={-1} aria-label="Project file" onChange={(e) => void openFile(e.target.files?.[0])} />
        <Button onClick={() => input.current?.click()}><Icon name="folder" />Open a project file</Button>
        <Link href="/design/" className={buttonClass("main")}>Start a new plan</Link>
      </div>
      {error && <Notice tone="bad" role="alert" title="We could not open that file">{error}</Notice>}
      {gone && <div role="status" className="flex items-center justify-between gap-3 border-[1.5px] border-ink bg-sheet py-1 pl-4 pr-1"><p>Deleted {gone.name}.</p><Button look="quiet" onClick={() => { saveProject(gone); setGone(null); changed(); }}>Undo</Button></div>}
      {/* Holds the space until the saved plans have been read, so the page does not jump. */}
      {list === null && <div aria-hidden="true" className="h-[8.4rem]" />}
      {list?.length === 0 && <div className="border-[1.5px] border-dashed border-soft p-6"><p className="font-head text-xl font-semibold">Nothing saved yet</p><p className="mt-1 max-w-prose">Open any plan and press &quot;Save here&quot;. It will wait for you on this page.</p></div>}
      {!!list?.length && (
        <ul className="divide-y divide-rule border-y-[1.5px] border-ink">
          {list.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <Link href={`/design/#saved=${p.id}`} className="min-w-0 flex-1 py-2 no-underline hover:underline"><span className="block truncate font-head text-xl font-semibold">{p.name}</span><span className="nums block text-[0.95rem] text-soft">{houseText(p.plan.brief)} on {plotText(p.plan.brief)}, {p.plan.concept.name.toLowerCase()}. Saved {new Date(p.savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></Link>
              <Button look="quiet" aria-label={`Delete ${p.name}`} className="px-3" onClick={() => { removeProject(p.id); setGone(p); changed(); }}><Icon name="bin" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
