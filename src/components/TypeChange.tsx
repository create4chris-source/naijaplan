"use client";
import { useId, useMemo, useState } from "react";
import { storeySheet } from "@/draw/storey";
import { mainBuilding } from "@/engine/geometry";
import type { Plan } from "@/engine/model";
import { ask, examples, type Reply } from "@/lib/ask";
import { encodeBrief } from "@/lib/share";
import { nb } from "@/lib/words";
import type { Panel } from "./Bench";
import { Furniture, Switch, short } from "./drawbar";
import { Button } from "./ui";
import { Viewer2D } from "./Viewer2D";

/** Type: say what should change in a sentence. The reader is in src/lib/ask.ts, and it runs on the phone. */
export function TypeChange({ plan, level, setLevel, loose, setLoose, take, undo, said, say, typed, type }: Panel) {
  const id = useId(), [reply, setReply] = useState<{ r: Reply; way: number; about: Plan } | null>(null), [count, setCount] = useState(0), [busy, setBusy] = useState(false);
  const main = mainBuilding(plan), s = main.storeys[level]!, r = reply?.r;
  const done = r?.kind === "done" ? r.ways[reply!.way]! : null, showing = done?.plan === plan && done.level === level ? done : null;
  const drawing = useMemo(() => storeySheet(plan, main, s, true, loose, showing?.door ? { door: showing.door } : showing?.room ? { room: showing.room } : undefined), [plan, main, s, loose, showing]);
  // An answer about a plan that has since been undone is out of date.
  const live = r && (r.kind === "done" ? done?.plan === plan : reply!.about === plan) ? r : null;

  const show = (x: Extract<Reply, { kind: "done" }>, way: number, n: number) => {
    const d = x.ways[way]!;
    setReply({ r: x, way, about: plan }); setLevel(d.level); take(d.plan, `type ${n}`); say([d.says, x.but && `The rest did not work. ${x.but}`].filter(Boolean).join(" "));
  };
  const send = (text: string) => {
    if (!text.trim() || busy) return;
    (document.activeElement as HTMLElement | null)?.blur(); // puts the keyboard away, so the drawing can be seen
    // Some requests try many walls. On a slow phone that takes a moment, so the screen says so first.
    setBusy(true); say("Working it out…");
    setTimeout(() => { setBusy(false); answer(text); }, 30);
  };
  const answer = (text: string) => {
    const x = ask(text, plan);
    if (x.kind === "done") { setCount(count + 1); show(x, 0, count + 1); return; }
    setReply({ r: x, way: 0, about: plan });
    if (x.kind === "undo") { if (undo) { undo(); say("The last change is undone."); } else { type(null); say("There is nothing to undo."); } return; }
    // A saved plan has no address of its own to come back to with its changes.
    say(x.kind === "redraw" && plan.edits && window.location.hash.startsWith("#saved") ? `${x.says} Press Done and save this plan first, or changes you have not saved are lost.` : x.says);
  };
  const pill = "min-h-12 px-3 text-[0.9375rem]";
  return (
    <>
      <div className="min-h-0">
        <Viewer2D key={level} drawing={drawing} extra={<Furniture on={loose} set={setLoose} />}
          tools={main.storeys.length > 1 && <Switch label="Which floor" value={String(level)} options={main.storeys.map((q) => ({ id: String(q.level), label: q.name, short: short(q.name) }))} onChange={(v) => setLevel(Number(v))} />} />
      </div>
      <div className="h-[17.5rem] space-y-3 overflow-y-auto overscroll-contain border-t border-hairline px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 beside:h-auto beside:min-h-0 beside:border-l beside:border-t-0 beside:p-6">
        <form onSubmit={(e) => { e.preventDefault(); send(typed ?? ""); }}>
          <label htmlFor={`${id}-t`} className="mb-1.5 block font-semibold">What should change?</label>
          <div className="flex gap-2">
            <input id={`${id}-t`} value={typed ?? ""} name="change" placeholder="Kitchen 1 ft wider…" enterKeyHint="go" autoComplete="off" maxLength={200} onChange={(e) => type(e.target.value)} className="min-h-12 min-w-0 flex-1 rounded-control bg-raised px-3 shadow-[inset_0_0_0_1px_var(--edge)] placeholder:text-muted" />
            <Button type="submit">Change</Button>
          </div>
        </form>
        <p role="status" className="nums text-[0.9375rem] leading-snug text-muted">{nb(said || "Name a room or a door and say what you want. We read a short list of words, so keep it simple.")}</p>
        {live?.kind === "choose" && <div role="group" aria-label={live.says} className="flex flex-wrap gap-2">{live.choices.map((c) => <Button key={c.text} onClick={() => send(c.text)} className={pill}>{c.label}</Button>)}</div>}
        {live?.kind === "done" && live.ways.length > 1 && <Button onClick={() => show(live, (reply!.way + 1) % live.ways.length, count)} className={pill}>Try another way</Button>}
        {live?.kind === "redraw" && <Button onClick={() => { window.location.hash = `plan=${encodeBrief(live.brief)}`; }} className={pill}>Draw new plans</Button>}
        {!live && !said && <div role="group" aria-label="Examples" className="flex flex-wrap gap-2">{examples(plan).map((t) => <Button key={t} onClick={() => send(t)} className={pill}>{t}</Button>)}</div>}
      </div>
    </>
  );
}
