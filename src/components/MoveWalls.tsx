"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { storeySheet } from "@/draw/storey";
import { furthest, movable, moveWalls, original, roomLabel, runWalls, tidy, type Side, type WallSide } from "@/engine/edit";
import { builtUpArea, clearRect, mainBuilding } from "@/engine/geometry";
import type { Plan, Room, Storey } from "@/engine/model";
import { feet, nb, readLength } from "@/lib/words";
import { Button, Choice, Select } from "./ui";
import { Furniture, Switch, short } from "./drawbar";
import { Icon } from "./icons";
import { Viewer2D } from "./Viewer2D";

const STEP = 10;
const FIRST = ["living", "kitchen", "dining", "master", "bedroom"];
const SIDE_NAME: Record<Side, string> = { left: "Left", right: "Right", front: "Front", back: "Back" };
const size = (s: Storey, r: Room) => { const c = clearRect(s, r); return `${c.w.toFixed(2)} x ${c.h.toFixed(2)} m`; };
const wide = (side: Side) => side === "left" || side === "right";

interface Pick { level: number; room: string; side: Side | null }

/** The room people are most likely to want first, and one of its walls that can go outwards. */
function start(p: Plan, level: number, want?: string): Pick {
  const b = mainBuilding(p), open = b.storeys[level]!.rooms.filter((r) => movable(b, level, r.id).length);
  const room = open.find((r) => r.id === want) ?? FIRST.flatMap((t) => open.filter((r) => r.type === t))[0] ?? open[0];
  if (!room) return { level, room: "", side: null };
  // Plain inside walls first, because they change the least. Then walls beside the stairs, then the outside.
  const cost = (w: WallSide) => (w.outside ? 2 : w.beyond.some((r) => r.type === "stair") ? 1 : 0);
  const sides = movable(b, level, room.id).sort((x, y) => cost(x) - cost(y)).map((m) => m.side), moves = p.edits?.moves ?? [];
  return { level, room: room.id, side: sides.find((side) => moveWalls(p, [...moves, { level, room: room.id, side, by: STEP }]).ok) ?? sides[0] ?? null };
}

/** Everything on the screen, worked out from the plan and what is picked. `reach` is how far one tap would go each way, and what is in the way. */
function look(plan: Plan, pick: Pick, loose: boolean) {
  const main = mainBuilding(plan), s = main.storeys[pick.level]!, room = s.rooms.find((r) => r.id === pick.room), sides = movable(main, pick.level, pick.room), moves = plan.edits?.moves ?? [];
  const side = sides.some((x) => x.side === pick.side) ? pick.side : null, clear = room && clearRect(s, room);
  const drawing = storeySheet(plan, main, s, true, loose, { room: pick.room, walls: side ? runWalls(main, pick.level, pick.room, side) : [] });
  const to = (by: number) => furthest(plan, moves, { level: pick.level, room: pick.room, side: side!, by });
  return { main, s, room, sides, side, moves, drawing, now: clear && side ? (wide(side) ? clear.w : clear.h) : 0, reach: side ? { out: to(STEP), in: to(-STEP) } : null };
}

/** Fills the screen while walls are being moved: the drawing, and under it one room, one wall and one size. */
export function MoveWalls({ plan, level, loose, setLoose, onChange, onDone }: { plan: Plan; level: number; loose: boolean; setLoose: (v: boolean) => void; onChange: (p: Plan) => void; onDone: (changed: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  const [pick, setPick] = useState<Pick>(() => start(plan, level)), [first] = useState(plan), /** Undo on a plan that was changed on another day goes back to our first drawing. */ [past, setPast] = useState<Plan[]>(() => (plan.edits ? [original(plan)] : [])), [said, setSaid] = useState<string | null>(null), [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    const d = box.current!, page = document.documentElement.style, was = page.overflow;
    if (!d.open) d.showModal();
    page.overflow = "hidden"; // a finger on the drawing must not scroll the page behind it
    return () => { page.overflow = was; };
  }, []);

  const { main, s, room, sides, side, moves, drawing, now, reach } = useMemo(() => look(plan, pick, loose), [plan, pick, loose]);

  const choose = (p: Pick) => { setPick(p); setSaid(null); setTyped(null); };
  const show = (next: Plan) => { onChange(next); setTyped(null); };
  const take = (r: ReturnType<typeof furthest>) => {
    setTyped(null);
    if (!r.plan) { setSaid(r.why); return; }
    // Tapping the same wall again adds to the last step, so Undo goes back a wall at a time and not a tap at a time.
    const before = tidy(moves).length, after = r.plan.edits?.moves.length ?? 0;
    if (after > before || plan === first) setPast([...past, plan]);
    const t = mainBuilding(r.plan).storeys[pick.level]!, others = t.rooms.filter((q) => q.id !== pick.room && size(t, q) !== size(s, s.rooms.find((x) => x.id === q.id)!));
    const now = others.slice(0, others.length > 2 ? 1 : 2).map((q) => `${roomLabel(t, q)} is now ${size(t, q).replace(/ /g, "\u00a0")}.`).join(" ");
    const was = Math.round(builtUpArea(plan)), is = Math.round(builtUpArea(r.plan)), house = is === was ? "" : ` The house is now ${is} m².`;
    setSaid(r.why ? (r.end ? `As far as it goes. ${r.why}` : r.why) : `${others.length > 2 ? `${now} ${others.length - 1} other rooms changed too.` : now}${house}`.trim() || null);
    show(r.plan);
  };
  const commit = () => {
    if (typed === null || !side) return;
    const want = readLength(typed);
    if (want === null || want > 60) { setSaid("Type a size in metres, such as 3.60, or in feet, such as 12 ft."); return; }
    const by = Math.round((want - now) * 100);
    if (by) take(furthest(plan, moves, { level: pick.level, room: pick.room, side, by })); else setTyped(null);
  };
  const undo = () => { const last = past[past.length - 1]; if (!last) return; setPast(past.slice(0, -1)); setSaid(null); show(last); };
  const reset = () => { const r = moveWalls(plan, []); if (r.ok) { setPast([...past, plan]); setSaid("Every wall is back where we drew it."); show(r.plan); } };
  const tap = (x: number, y: number) => {
    const r = s.rooms.find(({ shape: q }) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
    if (!r) return;
    const can = movable(main, pick.level, r.id), q = r.shape, gap: Record<Side, number> = { left: x - q.x, right: q.x + q.w - x, front: y - q.y, back: q.y + q.h - y };
    if (!can.length) { setSaid(`${r.name === "Stairs" ? "The stairs stay" : `${roomLabel(s, r)} stays`} where ${r.name === "Stairs" ? "they are" : "it is"}. Tap another room.`); return; }
    const near = can.map((c) => c.side).sort((a, b) => gap[a] - gap[b])[0]!;
    // Close to a wall means that wall. Anywhere else means the room.
    choose(gap[near] < 0.7 ? { level: pick.level, room: r.id, side: near } : r.id === pick.room ? pick : start(plan, pick.level, r.id));
  };
  const stop = reach && !reach.out.plan ? reach.out.why : null;
  const step = (way: "in" | "out", label: string) => {
    const r = reach?.[way], dead = !r?.plan;
    return <button type="button" aria-label={label} aria-disabled={dead} onClick={() => r && take(r)} className={`press grid size-12 shrink-0 touch-manipulation place-items-center rounded-control ${dead ? "text-line shadow-[inset_0_0_0_1px_var(--hairline)]" : "bg-fg text-page"}`}><Icon name={way === "out" ? "plus" : "minus"} /></button>;
  };
  return (
    <dialog ref={box} className="bench" aria-labelledby={`${id}-t`} onClose={() => onDone(plan !== first)}>
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] beside:grid-cols-[minmax(0,1fr)_24rem] beside:grid-rows-[auto_minmax(0,1fr)]">
        <header className="flex items-center gap-1 border-b border-hairline py-1.5 pl-4 pr-3 beside:col-span-2 beside:px-6">
          <h2 id={`${id}-t`} className="flex-1 text-xl">Move walls</h2>
          <Button look="quiet" onClick={undo} disabled={!past.length} className="px-3"><Icon name="undo" />Undo</Button>
          <Button look="main" onClick={() => box.current?.close()}>Done</Button>
        </header>
        <div className="min-h-0">
          <Viewer2D key={pick.level} drawing={drawing} onTap={tap} extra={<Furniture on={loose} set={setLoose} />}
            tools={main.storeys.length > 1 && <Switch label="Which floor" value={String(pick.level)} options={main.storeys.map((q) => ({ id: String(q.level), label: q.name, short: short(q.name) }))} onChange={(v) => choose(start(plan, Number(v)))} />} />
        </div>
        <div className="space-y-3 overflow-y-auto overscroll-contain border-t border-hairline px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 beside:border-l beside:border-t-0 beside:p-6">
          <div>
            <label htmlFor={`${id}-r`} className="sr-only beside:not-sr-only beside:mb-1.5 beside:block beside:font-semibold">Room</label>
            <Select id={`${id}-r`} value={pick.room} onChange={(v) => choose(start(plan, pick.level, v))}>
              {s.rooms.filter((r) => movable(main, pick.level, r.id).length).map((r) => <option key={r.id} value={r.id}>{roomLabel(s, r)}, {size(s, r)}</option>)}
            </Select>
          </div>
          <Choice bare big legend="Wall to move" name={`${id}-w`} value={side ?? ""} onChange={(v) => choose({ ...pick, side: v as Side })}
            options={sides.map((x) => ({ value: x.side as string, label: `${SIDE_NAME[x.side]} wall`, sub: !x.beyond.length ? "Outside" : x.beyond.length > 2 ? `${x.beyond[0]!.name} and ${x.beyond.length - 1} more` : x.beyond.map((r) => r.name).join(", ") }))} />
          {side && room && (
            <div className="flex items-center gap-2">
              <label htmlFor={`${id}-n`} className="min-w-0 flex-1 leading-tight"><span className="block font-semibold">{wide(side) ? "Width" : "Depth"}</span><span className="nums block text-[0.9375rem] text-muted">{nb(feet(now))}</span></label>
              {step("in", `Make the ${wide(side) ? "width" : "depth"} smaller`)}
              <span className="relative w-28 shrink-0"><input id={`${id}-n`} value={typed ?? now.toFixed(2)} name="size" spellCheck={false} inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} className="nums min-h-12 w-full rounded-control bg-raised px-2 pr-7 text-center text-lg font-semibold shadow-[inset_0_0_0_1px_var(--edge)]" /><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">m</span></span>
              {step("out", `Make the ${wide(side) ? "width" : "depth"} larger`)}
            </div>
          )}
          {/* Always three lines tall, so the drawing above does not jump. */}
          <p role="status" className="nums min-h-16 text-[0.9375rem] leading-snug text-muted">{nb(said || (stop ? `This wall is as far out as it goes. ${stop}` : (sides.find((x) => x.side === side)?.outside ? "This wall is on the outside, so moving it makes the house larger or smaller." : "Tap a room on the drawing, or close to one of its walls.")))}</p>
          {moves.length > 0 && <Button onClick={reset} className="w-full not-beside:hidden">Put every wall back</Button>}
        </div>
      </div>
    </dialog>
  );
}
