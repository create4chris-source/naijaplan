"use client";
import { useId, useMemo, useState } from "react";
import { storeySheet } from "@/draw/storey";
import { fromCorner, placeable, placeDoor, resetDoors, slide, standing, stretches, toWall, type Slide } from "@/engine/doors";
import { doorLabel, type Moved } from "@/engine/edit";
import { mainBuilding } from "@/engine/geometry";
import type { Plan, Storey } from "@/engine/model";
import { feet, nb, readLength } from "@/lib/words";
import type { Panel } from "./Bench";
import { Furniture, Switch, short } from "./drawbar";
import { Icon } from "./icons";
import { Button, Select } from "./ui";
import { Viewer2D } from "./Viewer2D";

const middle = (s: string) => s.replace(/^\w/, (c) => c.toLowerCase());
const roomName = (s: Storey, id: string | null) => { const r = s.rooms.find((q) => q.id === id); return !r ? "outside" : /\d/.test(r.name) ? r.name : `the ${middle(r.name)}`; };
/** The door people see first: one that can swing, since that shows what the screen does. */
const start = (s: Storey) => { const all = placeable(s); return (all.find((d) => d.kind === "door") ?? all[0])?.id ?? ""; };

/** Everything on the screen, worked out from the plan and the door that is picked. `reach` is where one tap would take it each way. */
function look(plan: Plan, level: number, picked: string, loose: boolean) {
  const main = mainBuilding(plan), s = main.storeys[level]!, doors = placeable(s), door = doors.find((d) => d.id === picked) ?? doors[0] ?? null;
  const drawing = storeySheet(plan, main, s, true, loose, door ? { door: door.id } : undefined);
  if (!door) return { main, s, doors, door, drawing, now: null, away: 0, side: [], reach: null };
  const now = standing(s, door);
  return { main, s, doors, door, drawing, now, away: fromCorner(s, door), side: [...new Set(stretches(s, door).map((x) => x.side))], reach: { back: slide(plan, level, door.id, -1), on: slide(plan, level, door.id, 1) } };
}

/** Doors: one door, how far it is from the corner, and which way it opens. */
export function Doors({ plan, level, setLevel, loose, setLoose, take, said, say, typed, type }: Panel) {
  const id = useId(), [picked, setPicked] = useState(() => start(mainBuilding(plan).storeys[level]!));
  const { main, s, doors, door, drawing, now, away, side, reach } = useMemo(() => look(plan, level, picked, loose), [plan, level, picked, loose]);
  const choose = (d: string) => { setPicked(d); say(null); type(null); };
  const go = (r: Moved | Slide) => {
    type(null);
    const next = "ok" in r ? (r.ok ? r.plan : null) : r.plan, why = "why" in r ? r.why : null;
    if (!next || !door) { say(why); return; }
    const t = mainBuilding(next).storeys[level]!, shifted = t.doors.filter((d) => d.id !== door.id).filter((d) => { const was = s.doors.find((q) => q.id === d.id)!; return d.at.x !== was.at.x || d.at.y !== was.at.y || d.swing?.into !== was.swing?.into; });
    say([why, shifted.length === 1 ? `${doorLabel(t, shifted[0]!)} moved over to make room.` : shifted.length ? `${shifted.length} other doors moved over to make room.` : null].filter(Boolean).join(" ") || null);
    take(next, `door ${level} ${door.id}`);
  };
  const commit = () => {
    if (typed === null || !door || !now) return;
    const want = readLength(typed);
    if (want === null || want > 60) { say("Type a distance in metres, such as 0.60, or in feet, such as 2 ft."); return; }
    const by = Math.round((want - away) * 100);
    if (!by) { type(null); return; }
    const on = stretches(s, door).filter((x) => x.side === now.side), at = Math.min(Math.max(now.at + by, Math.min(...on.map((x) => x.from))), Math.max(...on.map((x) => x.to)));
    const r = placeDoor(plan, { ...now, at });
    go(r.ok && at !== now.at + by ? { plan: r.plan, why: "That is as far as the wall goes." } : r);
  };
  const tap = (x: number, y: number) => {
    const near = doors.map((d) => ({ d, far: Math.hypot(d.at.x - x, d.at.y - y) - d.width / 2 })).sort((a, b) => a.far - b.far)[0];
    if (near && near.far < 0.9) choose(near.d.id); else say("Tap a door on the drawing, or pick one from the list.");
  };
  const flat = door?.axis === "x", ways = flat ? (["left", "right"] as const) : (["down", "up"] as const);
  const step = (r: Slide | undefined, way: (typeof ways)[number]) => <button type="button" aria-label={`Move the door ${way}`} aria-disabled={!r?.plan} onClick={() => r && go(r)} className={`press grid h-12 w-[48px] shrink-0 touch-manipulation place-items-center rounded-control ${r?.plan ? "bg-fg text-page" : "text-line shadow-[inset_0_0_0_1px_var(--hairline)]"}`}><Icon name={({ left: "back", right: "next", down: "down", up: "up" } as const)[way]} /></button>;
  const other = now && side.length > 1 ? side[(side.indexOf(now.side) + 1) % side.length]! : null, into = now && now.into !== null && door && !door.between.includes(null) ? door.between[now.into ? 0 : 1] : null;
  return (
    <>
      <div className="min-h-0">
        <Viewer2D key={level} drawing={drawing} onTap={tap} extra={<Furniture on={loose} set={setLoose} />}
          tools={main.storeys.length > 1 && <Switch label="Which floor" value={String(level)} options={main.storeys.map((q) => ({ id: String(q.level), label: q.name, short: short(q.name) }))} onChange={(v) => { setLevel(Number(v)); choose(start(main.storeys[Number(v)]!)); }} />} />
      </div>
      {/* As tall for every door, so the drawing above does not jump. */}
      <div className="min-h-[17.5rem] space-y-3 overflow-y-auto overscroll-contain border-t border-hairline px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 beside:min-h-0 beside:border-l beside:border-t-0 beside:p-6">
        <div>
          <label htmlFor={`${id}-d`} className="sr-only beside:not-sr-only beside:mb-1.5 beside:block beside:font-semibold">Door</label>
          <Select id={`${id}-d`} value={door?.id ?? ""} onChange={choose}>{doors.map((d) => <option key={d.id} value={d.id}>{doorLabel(s, d)}</option>)}</Select>
        </div>
        {door && now && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={`${id}-n`} className="min-w-0 grow basis-[5.25rem] leading-tight"><span className="block font-semibold">{flat ? "From left" : "From front"}<span className="sr-only"> wall</span></span><span className="nums block text-[0.9375rem] text-muted">{nb(feet(away))}</span></label>
              <div className="flex max-w-full items-center gap-2">{step(reach?.back, ways[0])}
              <span className="relative w-28 min-w-0"><input id={`${id}-n`} value={typed ?? away.toFixed(2)} name="distance" spellCheck={false} inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} className="nums min-h-12 w-full rounded-control bg-raised px-2 pr-7 text-center text-lg font-semibold shadow-[inset_0_0_0_1px_var(--edge)]" /><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">m</span></span>
              {step(reach?.on, ways[1])}</div>
            </div>
            {(now.hinge || other) && (
              <div className="grid grid-cols-2 gap-2 max-[19rem]:grid-cols-1">
                {now.hinge && <Button onClick={() => go(placeDoor(plan, { ...now, hinge: now.hinge === "start" ? "end" : "start" }))} className="px-2">Swap hinge side</Button>}
                {into && <Button onClick={() => go(placeDoor(plan, { ...now, into: now.into ? 0 : 1 }))} className="px-2">Open other way</Button>}
                {other && <Button onClick={() => go(toWall(plan, level, door.id, other))} className="px-2">Put on {other} wall</Button>}
              </div>
            )}
          </>
        )}
        <p role="status" className="nums min-h-16 text-[0.9375rem] leading-snug text-muted">{nb(said || (door?.swing && !door.between.includes(null) ? `This door opens into ${roomName(s, door.swing.into)}.` : "Tap a door on the drawing, or pick one from the list."))}</p>
        {!!plan.edits?.doors?.length && <Button onClick={() => { const r = resetDoors(plan); if (r.ok) { say("Every door is back where we drew it."); take(r.plan); } }} className="w-full not-beside:hidden">Put every door back</Button>}
      </div>
    </>
  );
}
