"use client";
import { useEffect, useId, useRef, useState } from "react";
import { original } from "@/engine/edit";
import type { Plan } from "@/engine/model";
import { Button } from "./ui";
import { Switch } from "./drawbar";
import { Icon } from "./icons";
import { Doors } from "./MoveDoors";
import { Walls } from "./MoveWalls";
import { TypeChange } from "./TypeChange";

/** What the three sides share. `undo` is null when there is nothing to undo. `take` keeps a change; the same `what` twice in a row is one step for Undo. */
export interface Panel {
  plan: Plan; level: number; setLevel: (n: number) => void; loose: boolean; setLoose: (v: boolean) => void;
  take: (p: Plan, what?: string) => void; undo: (() => void) | null; said: string | null; say: (t: string | null) => void; typed: string | null; type: (t: string | null) => void;
}

/** Fills the screen while a plan is changed by hand: the drawing, and under it the one thing being changed. */
export function Bench({ plan, level: from, loose, setLoose, onChange, onDone }: { plan: Plan; level: number; loose: boolean; setLoose: (v: boolean) => void; onChange: (p: Plan) => void; onDone: (changed: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  const [mode, setMode] = useState<"walls" | "doors" | "type">("walls"), [level, setLevel] = useState(from), [first] = useState(plan), [last, setLast] = useState<string | null>(null);
  /** Undo on a plan that was changed on another day goes back to our first drawing. */
  const [past, setPast] = useState<Plan[]>(() => (plan.edits ? [original(plan)] : [])), [said, say] = useState<string | null>(null), [typed, type] = useState<string | null>(null);
  useEffect(() => {
    const d = box.current!, page = document.documentElement.style, was = page.overflow;
    if (!d.open) d.showModal();
    page.overflow = "hidden"; // a finger on the drawing must not scroll the page behind it
    return () => { page.overflow = was; };
  }, []);

  // Tapping the same wall or door again adds to the last step, so Undo goes back one thing at a time and not one tap at a time.
  const take = (p: Plan, what?: string) => { if (!what || what !== last) setPast([...past, plan]); setLast(what ?? null); type(null); onChange(p); };
  const undo = () => { const was = past[past.length - 1]; if (!was) return; setPast(past.slice(0, -1)); setLast(null); say(null); type(null); onChange(was); };
  const panel: Panel = { plan, level, setLevel, loose, setLoose, take, undo: past.length ? undo : null, said, say, typed, type };
  return (
    <dialog ref={box} className="bench" aria-labelledby={`${id}-t`} onClose={() => onDone(plan !== first)}>
      {/* With large text the parts do not fit on one screen, so the drawing keeps half of it and the rest scrolls. */}
      <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] max-[19rem]:grid-rows-[auto_55svh_auto] max-[19rem]:overflow-y-auto beside:grid-cols-[minmax(0,1fr)_min(24rem,55%)] beside:grid-rows-[auto_minmax(0,1fr)]">
        <header className="flex items-center gap-1 border-b border-hairline px-3 py-1.5 max-[22.4rem]:px-2 max-[19rem]:sticky max-[19rem]:top-0 max-[19rem]:z-10 max-[19rem]:flex-wrap max-[19rem]:bg-raised beside:col-span-2 beside:px-6">
          <h2 id={`${id}-t`} className="sr-only">Change this plan</h2>
          <div className="min-w-0 max-[19rem]:order-last max-[19rem]:basis-full"><Switch label="How to change it" value={mode} options={[{ id: "walls", label: "Walls" }, { id: "doors", label: "Doors" }, { id: "type", label: "Type" }]} onChange={(m) => { setMode(m); say(null); type(null); }} /></div>
          <span className="flex-1" />
          <Button look="quiet" onClick={undo} disabled={!past.length} className="px-3"><Icon name="undo" /><span className="max-[26rem]:sr-only">Undo</span></Button>
          <Button look="main" onClick={() => box.current?.close()}>Done</Button>
        </header>
        {mode === "walls" ? <Walls {...panel} /> : mode === "doors" ? <Doors {...panel} /> : <TypeChange {...panel} />}
      </div>
    </dialog>
  );
}
