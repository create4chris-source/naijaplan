"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Brief } from "@/engine/model";
import { decodeBrief, encodeBrief, normalise } from "@/lib/share";
import { listProjects } from "@/lib/projects";
import { useEngine } from "@/lib/useEngine";
import { BriefForm } from "./BriefForm";
import { START } from "./BriefForm.defaults";
import { PlanScreen } from "./PlanScreen";
import { Results, Working } from "./Results";
import { Button, Notice } from "./ui";
import { Icon } from "./icons";
import { Main } from "./Shell";

const DRAFT = "naijaplan.draft.v1";
const subscribe = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
const readHash = () => window.location.hash.slice(1);

type Where = { at: "form"; step: number; seed: Brief | null } | { at: "results" | "plan"; brief: Brief; key: string | null; older: boolean } | { at: "saved"; id: string } | { at: "bad" };
function parse(hash: string): Where {
  const q = new Map(hash.split("&").filter(Boolean).map((p) => { const i = p.indexOf("="); return i < 0 ? [p, ""] : [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }) as [string, string][]);
  if (q.has("plan")) { const d = decodeBrief(q.get("plan")!); if (!d) return { at: "bad" }; const key = q.get("o") ?? null; return { at: key ? "plan" : "results", brief: d.brief, key, older: d.olderEngine }; }
  if (q.has("saved")) return { at: "saved", id: q.get("saved")! };
  const seed = q.has("from") ? (decodeBrief(q.get("from")!)?.brief ?? null) : null;
  return { at: "form", step: Math.min(2, Math.max(0, Number(q.get("step") ?? 1) - 1 || 0)), seed };
}
function readDraft(): { brief: Brief; confirmed: boolean } {
  try { const x = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as { code: string; confirmed: boolean } | null; const d = x && decodeBrief(x.code); if (d) return { brief: d.brief, confirmed: x.confirmed === true }; } catch { /* no draft */ }
  return { brief: START, confirmed: false };
}

const noop = () => {};

/** The first step is part of the page itself, so it shows before the script arrives on a slow connection. */
export function Designer() {
  // The address after # decides what is on screen, so Back, refresh and shared links all work.
  const hash = useSyncExternalStore(subscribe, readHash, () => null);
  return hash === null ? <Main className="first-form py-6"><BriefForm brief={START} set={noop} confirmed={false} setConfirmed={noop} step={0} setStep={noop} onDone={noop} /></Main> : <Loaded hash={hash} />;
}

function Loaded({ hash }: { hash: string }) {
  let where: Where;
  try { where = parse(hash); } catch { where = { at: "bad" }; }
  const seed = where.at === "form" ? where.seed : null;
  const [form, setForm] = useState(() => (seed ? { brief: seed, confirmed: false } : readDraft()));
  const [seen, setSeen] = useState(hash);
  if (seen !== hash) { setSeen(hash); if (seed) setForm({ brief: seed, confirmed: false }); }
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ code: encodeBrief(form.brief), confirmed: form.confirmed })); } catch { /* the form still works without storage */ } }, [form]);

  // The seed has been used, so a refresh must not undo later edits.
  useEffect(() => { if (seed) window.history.replaceState(window.history.state, "", "#step=1"); }, [seed]);

  const active = where.at === "results" || where.at === "plan" ? where.brief : null;
  const [engine, retry] = useEngine(active);
  const go = useCallback((h: string) => { window.location.hash = h; }, []);
  const code = active && encodeBrief(active);
  const screen = `${where.at}${"key" in where ? where.key : ""}${code ?? ""}`;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [screen]);
  const saved = useMemo(() => (where.at === "saved" ? listProjects().find((p) => p.id === where.id) ?? null : null), [where]);
  const mine = !!active && encodeBrief(form.brief) === code;

  if (where.at === "form") return <Main className="py-6"><BriefForm brief={form.brief} set={(brief) => setForm((x) => ({ brief, confirmed: x.brief.plot.width === brief.plot.width && x.brief.plot.depth === brief.plot.depth ? x.confirmed : false }))} confirmed={form.confirmed} setConfirmed={(confirmed) => setForm((x) => ({ ...x, confirmed }))} step={where.step} setStep={(n) => go(`step=${n + 1}`)} onDone={() => go(`plan=${encodeBrief(normalise(form.brief))}`)} /></Main>;
  if (where.at === "bad") return <Main className="py-10"><Notice tone="bad" role="alert" title="This link is broken"><p>Part of the address is missing or was changed. Ask the sender for a fresh link, or start your own plan.</p><Button look="main" onClick={() => go("step=1")}>Start a plan</Button></Notice></Main>;
  if (where.at === "saved") return saved
    ? <Main className="py-6"><PlanScreen key={saved.id} plan={saved.plan} initialName={saved.name} savedId={saved.id} olderEngine={false} others={<Button look="quiet" className="-ml-3" onClick={() => go(`plan=${encodeBrief(saved.plan.brief)}`)}>See other options<Icon name="next" /></Button>} /></Main>
    : <Main className="py-10"><Notice tone="warn" role="alert" title="We cannot find that project"><p>It may have been deleted, or saved on another device. If you have the project file, open it from the Saved page.</p><Button look="main" onClick={() => go("step=1")}>Start a new plan</Button></Notice></Main>;

  const edit = (step: number) => { setForm((x) => ({ brief: where.brief, confirmed: mine && x.confirmed })); go(`step=${step + 1}`); };
  if (engine.status === "idle" || engine.status === "working") return <Main className="py-6"><Working /></Main>;
  if (engine.status === "error") return <Main className="py-10"><Notice tone="bad" role="alert" title="Something went wrong while drawing"><p>Your details are safe. Try again, and if it keeps failing, change one choice and draw again.</p><div className="flex flex-wrap gap-2"><Button look="main" onClick={retry}>Try again</Button><Button onClick={() => edit(0)}>Change my details</Button></div></Notice></Main>;
  const r = engine.result, plan = where.at === "plan" && r.ok ? r.plans.find((p) => p.concept.key === where.key) : null;
  if (plan) return (
    <Main className="py-6">
      <a href={`#plan=${code}`} className="-ml-2 mb-2 inline-flex min-h-12 items-center gap-1 px-2 font-semibold underline-offset-4 hover:underline"><Icon name="back" />{r.ok && r.plans.length > 1 ? `All ${r.plans.length} plans` : "Back"}</a>
      <PlanScreen key={plan.id + code} plan={plan} initialName={`${where.brief.bedrooms}-bedroom ${where.brief.houseType}`} olderEngine={where.older} others={null} />
    </Main>
  );
  return <Main className="py-6"><Results brief={where.brief} result={r} confirmed={!mine || form.confirmed} olderEngine={where.older} optionHref={(k) => `#plan=${code}&o=${k}`} onEdit={edit} onTry={(b) => { setForm((x) => ({ ...x, brief: normalise(b) })); go(`plan=${encodeBrief(b)}`); }} /></Main>;
}
