"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Brief, Plan } from "@/engine/model";
import { houseText } from "@/lib/words";
import { moveWalls } from "@/engine/edit";
import { cornersOf } from "@/engine/plot";
import { decodeBrief, decodeDoors, decodeMoves, encodeBrief, normalise, type Changes } from "@/lib/share";
import { listProjects } from "@/lib/projects";
import { useEngine } from "@/lib/useEngine";
import { BriefForm } from "./BriefForm";
import { START } from "./BriefForm.defaults";
import { PlanScreen } from "./PlanScreen";
import { Results, Working } from "./Results";
import { Button, Notice } from "./ui";
import { Main } from "./Shell";

const DRAFT = "naijaplan.draft.v1";
const subscribe = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
const readHash = () => window.location.hash.slice(1);

type Where = { at: "form"; step: number; seed: Brief | null } | { at: "results" | "plan"; brief: Brief; key: string | null; by: Required<Changes>; older: boolean } | { at: "saved"; id: string } | { at: "bad" };
function parse(hash: string): Where {
  const q = new Map(hash.split("&").filter(Boolean).map((p) => { const i = p.indexOf("="); return i < 0 ? [p, ""] : [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }) as [string, string][]);
  if (q.has("plan")) { const d = decodeBrief(q.get("plan")!); if (!d) return { at: "bad" }; const key = q.get("o") ?? null, moves = key && q.has("m") ? decodeMoves(q.get("m")!) : [], doors = key && q.has("d") ? decodeDoors(q.get("d")!) : []; if (!moves || !doors) return { at: "bad" }; return { at: key ? "plan" : "results", brief: d.brief, key, by: { moves, doors }, older: d.olderEngine }; }
  if (q.has("saved")) return { at: "saved", id: q.get("saved")! };
  const seed = q.has("from") ? (decodeBrief(q.get("from")!)?.brief ?? null) : null;
  return { at: "form", step: Math.min(2, Math.max(0, Number(q.get("step") ?? 1) - 1 || 0)), seed };
}
function readDraft(): { brief: Brief; confirmed: boolean } {
  try { const x = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as { code: string; confirmed: boolean } | null; const d = x && decodeBrief(x.code); if (d) return { brief: d.brief, confirmed: x.confirmed === true }; } catch { /* no draft */ }
  return { brief: START, confirmed: false };
}

const noop = () => {};

/** The plan with the walls and doors a link asks for. When they no longer fit, the plan as drawn, and a word about it. */
function withMoves(plan: Plan, { moves, doors }: Required<Changes>): { plan: Plan; lost: boolean } {
  if (!moves.length && !doors.length) return { plan, lost: false };
  try { const r = moveWalls(plan, moves, doors); if (r.ok) return { plan: r.plan, lost: false }; } catch { /* fall through to the plan as drawn */ }
  return { plan, lost: true };
}

/** The first step is part of the page itself, so it shows before the script arrives on a slow connection. It is locked until then: a choice made that early would be lost without a word. */
export function Designer() {
  // The address after # decides what is on screen, so Back, refresh and shared links all work.
  const hash = useSyncExternalStore(subscribe, readHash, () => null);
  return hash === null ? <Main className="first-form py-6"><fieldset disabled className="contents"><BriefForm brief={START} set={noop} confirmed={false} setConfirmed={noop} step={0} setStep={noop} onDone={noop} /></fieldset></Main> : <Loaded hash={hash} />;
}

function Loaded({ hash }: { hash: string }) {
  let where: Where;
  try { where = parse(hash); } catch { where = { at: "bad" }; }
  const seed = where.at === "form" ? where.seed : null;
  const [form, setForm] = useState(() => (seed ? { brief: seed, confirmed: false } : readDraft()));
  const [seen, setSeen] = useState(hash);
  if (seen !== hash) { setSeen(hash); if (seed) setForm({ brief: seed, confirmed: false }); }
  // Four sides that cannot meet are not kept: the last plot that made sense is.
  useEffect(() => { try { if (form.brief.plot.kind === "rect" || cornersOf(form.brief.plot)) localStorage.setItem(DRAFT, JSON.stringify({ code: encodeBrief(form.brief), confirmed: form.confirmed })); } catch { /* the form still works without storage */ } }, [form]);

  // The seed has been used, so a refresh must not undo later edits.
  useEffect(() => { if (seed) window.history.replaceState(window.history.state, "", "#step=1"); }, [seed]);

  // The plan screen writes moved walls into the address as people work. Only a real visit should load them again.
  const [visit, setVisit] = useState(0);
  useEffect(() => { const f = () => setVisit((n) => n + 1); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);

  const active = where.at === "results" || where.at === "plan" ? where.brief : null;
  const [engine, retry] = useEngine(active);
  const go = useCallback((h: string) => { window.location.hash = h; }, []);
  const code = active && encodeBrief(active);
  const screen = `${where.at}${"key" in where ? where.key : ""}${code ?? ""}`;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [screen]);
  const saved = useMemo(() => (where.at === "saved" ? listProjects().find((p) => p.id === where.id) ?? null : null), [where]);
  const mine = !!active && encodeBrief(form.brief) === code;

  if (where.at === "form") return <Main className="py-6"><BriefForm brief={form.brief} set={(brief) => setForm((x) => ({ brief, confirmed: JSON.stringify(x.brief.plot) === JSON.stringify(brief.plot) ? x.confirmed : false }))} confirmed={form.confirmed} setConfirmed={(confirmed) => setForm((x) => ({ ...x, confirmed }))} step={where.step} setStep={(n) => go(`step=${n + 1}`)} onDone={() => go(`plan=${encodeBrief(normalise(form.brief))}`)} /></Main>;
  if (where.at === "bad") return <Main className="py-10"><Notice tone="bad" role="alert" title="This link is broken"><p>Part of the address is missing or was changed. Ask the sender for a fresh link, or start your own plan.</p><Button look="main" onClick={() => go("step=1")}>Start a plan</Button></Notice></Main>;
  if (where.at === "saved") return saved
    ? <Main className="pb-6 pt-1 lg:pt-4"><PlanScreen key={saved.id} plan={saved.plan} initialName={saved.name} savedId={saved.id} olderEngine={false} back={{ href: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/saved/`, label: "Back to saved plans" }} others={<Button onClick={() => go(`plan=${encodeBrief(saved.plan.brief)}`)}>See other options</Button>} /></Main>
    : <Main className="py-10"><Notice tone="warn" role="alert" title="We cannot find that project"><p>It may have been deleted, or saved on another device. If you have the project file, open it from the Saved page.</p><Button look="main" onClick={() => go("step=1")}>Start a new plan</Button></Notice></Main>;

  const edit = (step: number) => { setForm((x) => ({ brief: where.brief, confirmed: mine && x.confirmed })); go(`step=${step + 1}`); };
  if (engine.status === "idle" || engine.status === "working") return <Main className="py-5"><Working /></Main>;
  if (engine.status === "error") return <Main className="py-10"><Notice tone="bad" role="alert" title="Something went wrong while drawing"><p>Your details are safe. Try again, and if it keeps failing, change one choice and draw again.</p><div className="flex flex-wrap gap-2"><Button look="main" onClick={retry}>Try again</Button><Button onClick={() => edit(0)}>Change my details</Button></div></Notice></Main>;
  const r = engine.result, drawn = where.at === "plan" && r.ok ? r.plans.find((p) => p.concept.key === where.key) : null;
  if (drawn) { const { plan, lost } = withMoves(drawn, where.by); return (
    <Main className="pb-6 pt-1 lg:pt-4">
      <PlanScreen key={`${plan.id}${code}${visit}`} plan={plan} lostWalls={lost} initialName={houseText({ ...where.brief, attached: undefined })} olderEngine={where.older} back={{ href: `#plan=${code}`, label: r.ok && r.plans.length > 1 ? `Back to all ${r.plans.length} plans` : "Back" }} />
    </Main>
  ); }
  return <Main className="py-4 lg:py-8"><Results brief={where.brief} result={r} confirmed={!mine || form.confirmed} olderEngine={where.older} optionHref={(k) => `#plan=${code}&o=${k}`} onEdit={edit} onTry={(b) => { setForm((x) => ({ ...x, brief: normalise(b) })); go(`plan=${encodeBrief(b)}`); }} /></Main>;
}
