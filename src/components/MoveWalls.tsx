"use client";
import { useId, useMemo, useState } from "react";
import { storeySheet } from "@/draw/storey";
import { furthest, movable, moveWalls, roomLabel, runWalls, type Side, type WallSide } from "@/engine/edit";
import { builtUpArea, clearRect, mainBuilding } from "@/engine/geometry";
import type { Plan, Room, Storey } from "@/engine/model";
import { feet, nb, readLength } from "@/lib/words";
import { Button, Choice, Select } from "./ui";
import type { Panel } from "./Bench";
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

/** Walls: one room, one of its walls and one size. */
export function Walls({ plan, level, setLevel, loose, setLoose, take, said, say, typed, type }: Panel) {
  const id = useId(), [pick, setPick] = useState<Pick>(() => start(plan, level));
  const { main, s, room, sides, side, moves, drawing, now, reach } = useMemo(() => look(plan, pick, loose), [plan, pick, loose]);

  const choose = (p: Pick) => { setPick(p); setLevel(p.level); say(null); type(null); };
  const go = (r: ReturnType<typeof furthest>) => {
    type(null);
    if (!r.plan) { say(r.why); return; }
    const t = mainBuilding(r.plan).storeys[pick.level]!, others = t.rooms.filter((q) => q.id !== pick.room && size(t, q) !== size(s, s.rooms.find((x) => x.id === q.id)!));
    const now = others.slice(0, others.length > 2 ? 1 : 2).map((q) => `${roomLabel(t, q)} is now ${size(t, q).replace(/ /g, "\u00a0")}.`).join(" ");
    const was = Math.round(builtUpArea(plan)), is = Math.round(builtUpArea(r.plan)), house = is === was ? "" : ` ${r.plan.buildings.length > 1 ? "All the buildings together are" : "The house is"} now ${is} m².`;
    say(r.why ? (r.end ? `As far as it goes. ${r.why}` : r.why) : `${others.length > 2 ? `${now} ${others.length - 1} other rooms changed too.` : now}${house}`.trim() || null);
    take(r.plan, `wall ${pick.level} ${pick.room} ${side}`);
  };
  const commit = () => {
    if (typed === null || !side) return;
    const want = readLength(typed);
    if (want === null || want > 60) { say("Type a size in metres, such as 3.60, or in feet, such as 12 ft."); return; }
    const by = Math.round((want - now) * 100);
    if (by) go(furthest(plan, moves, { level: pick.level, room: pick.room, side, by })); else type(null);
  };
  const reset = () => { const r = moveWalls(plan, []); if (r.ok) { say("Every wall is back where we drew it."); take(r.plan); } };
  const tap = (x: number, y: number) => {
    const r = s.rooms.find(({ shape: q }) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
    if (!r) return;
    const can = movable(main, pick.level, r.id), q = r.shape, gap: Record<Side, number> = { left: x - q.x, right: q.x + q.w - x, front: y - q.y, back: q.y + q.h - y };
    if (!can.length) { say(`${r.name === "Stairs" ? "The stairs stay" : `${roomLabel(s, r)} stays`} where ${r.name === "Stairs" ? "they are" : "it is"}. Tap another room.`); return; }
    const near = can.map((c) => c.side).sort((a, b) => gap[a] - gap[b])[0]!;
    // Close to a wall means that wall. Anywhere else means the room.
    choose(gap[near] < 0.7 ? { level: pick.level, room: r.id, side: near } : r.id === pick.room ? pick : start(plan, pick.level, r.id));
  };
  const stop = reach && !reach.out.plan ? reach.out.why : null;
  const step = (way: "in" | "out", label: string) => {
    const r = reach?.[way], dead = !r?.plan;
    return <button type="button" aria-label={label} aria-disabled={dead} onClick={() => r && go(r)} className={`press grid h-12 w-[48px] shrink-0 touch-manipulation place-items-center rounded-control ${dead ? "text-line shadow-[inset_0_0_0_1px_var(--hairline)]" : "bg-fg text-page"}`}><Icon name={way === "out" ? "plus" : "minus"} /></button>;
  };
  return (
    <>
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
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-n`} className="min-w-0 grow basis-[5.25rem] leading-tight"><span className="block font-semibold">{wide(side) ? "Width" : "Depth"}</span><span className="nums block text-[0.9375rem] text-muted">{nb(feet(now))}</span></label>
            <div className="flex max-w-full items-center gap-2">{step("in", `Make the ${wide(side) ? "width" : "depth"} smaller`)}
            <span className="relative w-28 min-w-0"><input id={`${id}-n`} value={typed ?? now.toFixed(2)} name="size" spellCheck={false} inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} className="nums min-h-12 w-full rounded-control bg-raised px-2 pr-7 text-center text-lg font-semibold shadow-[inset_0_0_0_1px_var(--edge)]" /><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">m</span></span>
            {step("out", `Make the ${wide(side) ? "width" : "depth"} larger`)}</div>
          </div>
        )}
        {/* Always three lines tall, so the drawing above does not jump. */}
        <p role="status" className="nums min-h-16 text-[0.9375rem] leading-snug text-muted">{nb(said || (stop ? `This wall is as far out as it goes. ${stop}` : (sides.find((x) => x.side === side)?.outside ? "This wall is on the outside, so moving it makes the house larger or smaller." : "Tap a room on the drawing, or close to one of its walls.")))}</p>
        {moves.length > 0 && <Button onClick={reset} className="w-full not-beside:hidden">Put every wall back</Button>}
      </div>
    </>
  );
}
