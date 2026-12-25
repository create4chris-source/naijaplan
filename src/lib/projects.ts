/** Saved projects live on the device only. Files use the same shape, so a file can be reopened anywhere. */
import type { Plan } from "@/engine/model";

export interface Project { id: string; name: string; savedAt: string; plan: Plan }
export interface ProjectFile { app: "naijaplan"; fileVersion: 1; name: string; savedAt: string; plan: Plan }

const KEY = "naijaplan.projects.v1";
/** Used when the browser blocks storage, so opening a file still works for this visit. */
let memory: Project[] = [];

const isRect = (s: unknown) => { const r = s as Record<string, unknown> | null | undefined; return !!r && [r.x, r.y, r.w, r.h].every(Number.isFinite); };
const every = (x: unknown, ok: (v: never) => boolean) => Array.isArray(x) && x.every((v) => !!v && typeof v === "object" && ok(v as never));
/** Land with four unequal sides needs its corners and its sides as well. */
const whole = ({ plot, brief }: Plan) => (plot.kind !== "quad" && brief.plot.kind !== "quad") || (plot.kind === "quad" && brief.plot.kind === "quad" && !!brief.plot.sides && !!plot.margins && Array.isArray(plot.corners) && plot.corners.length === 4 && plot.corners.every((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y)));
/** Enough of a check to list and draw a plan without breaking the page. Files from other people get the full one, in readProjectFile. */
function readable(x: unknown): x is Project {
  const p = x as Project | null, plan = p?.plan;
  return !!p && typeof p.id === "string" && typeof p.name === "string" && !Number.isNaN(Date.parse(p.savedAt)) && plan?.version === 1 && !!plan.concept && !!plan.setbacks
    && Number.isFinite(plan.brief?.plot?.width) && Number.isFinite(plan.brief.plot.depth) && typeof plan.brief.ruleSet === "string" && Array.isArray(plan.brief.features)
    && Number.isFinite(plan.plot?.width) && Number.isFinite(plan.plot.depth) && whole(plan) && every(plan.site, (i: { shape: unknown }) => isRect(i.shape)) && every(plan.buildings, () => true) && plan.buildings.length > 0
    && plan.buildings.every((b) => Array.isArray(b.stairs) && every(b.storeys, (s: Project["plan"]["buildings"][0]["storeys"][0]) => every(s.rooms, (r: { shape: unknown }) => isRect(r.shape)) && s.rooms.length > 0
      && every(s.walls, (w: { a: unknown; b: unknown; rooms: unknown }) => !!w.a && !!w.b && Array.isArray(w.rooms)) && every(s.doors, (d: { at: unknown; between: unknown }) => !!d.at && Array.isArray(d.between)) && every(s.windows, (w: { at: unknown }) => !!w.at)) && b.storeys.length > 0);
}
/** Everything in storage, sound or not. Throws when storage is blocked or is not a list. */
function stored(): unknown[] {
  const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  if (!Array.isArray(x)) throw new Error("not a list");
  return x;
}
export function listProjects(): Project[] {
  try {
    const mine = stored().filter(readable);
    return [...memory.filter((m) => !mine.some((s) => s.id === m.id)), ...mine];
  } catch { return memory; }
}
/** How many saved plans this version cannot read: damaged, or saved by a newer NaijaPlan. They stay in storage. */
export function unreadable(): number {
  let text: string | null = null;
  try { text = localStorage.getItem(KEY); return stored().filter((x) => !readable(x)).length; } catch { return text ? 1 : 0; }
}
/** Only when the person asks. */
export function dropUnreadable() { try { localStorage.setItem(KEY, JSON.stringify(listProjects())); memory = []; } catch { /* storage is blocked, so there is nothing to clear */ } }
/** Changes the list and leaves alone what this version cannot read. */
const write = (mine: Project[]) => localStorage.setItem(KEY, JSON.stringify([...mine, ...stored().filter((x) => !readable(x))]));
/** Returns false when storage is full or blocked, so the project is only kept for this visit. Never drops an older one. */
export function saveProject(p: Project): boolean {
  const next = [p, ...listProjects().filter((x) => x.id !== p.id)];
  try { write(next); memory = memory.filter((x) => x.id !== p.id); return true; } catch { memory = [p, ...memory.filter((x) => x.id !== p.id)]; return false; }
}
export function removeProject(id: string) {
  memory = memory.filter((x) => x.id !== id);
  try { write(listProjects().filter((x) => x.id !== id)); } catch { /* nothing was stored */ }
}
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const toFile = (name: string, plan: Plan): ProjectFile => ({ app: "naijaplan", fileVersion: 1, name, savedAt: new Date().toISOString(), plan });

/** Check a file properly before showing it: the right shape, and still a sound plan. */
export async function readProjectFile(text: string): Promise<{ ok: true; name: string; plan: Plan } | { ok: false; why: string }> {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, why: "This is not a NaijaPlan project file. Project files end in .naijaplan.json." }; }
  const f = raw as Partial<ProjectFile> | null;
  if (!f || typeof f !== "object" || f.app !== "naijaplan") return { ok: false, why: "This file was not made by NaijaPlan." };
  if (f.fileVersion !== 1) return { ok: false, why: "This file comes from a newer NaijaPlan. Refresh this page and try again." };
  const [{ PlanSchema }, { validatePlan }, { original }, { cornersOf, landCorners }] = await Promise.all([import("@/engine/schema"), import("@/engine/validate"), import("@/engine/edit"), import("@/engine/plot")]);
  const plan = PlanSchema.safeParse(f.plan);
  if (!plan.success) return { ok: false, why: "This project file is damaged, so we cannot open it. Ask for a fresh copy, or use the share link." };
  const { plot, brief } = plan.data;
  const typed = brief.plot.kind === "quad" ? cornersOf(brief.plot) : landCorners({ kind: "rect", width: brief.plot.width, depth: brief.plot.depth });
  if (plot.kind !== brief.plot.kind || !typed || landCorners(plot).some((c, i) => Math.abs(c.x - typed[i]!.x) > 0.02 || Math.abs(c.y - typed[i]!.y) > 0.02)) return { ok: false, why: "This project file has been changed: the plan was drawn for another plot size. We did not open it." };
  let faults = 0;
  try { faults = validatePlan(plan.data).length + (plan.data.edits ? validatePlan(original(plan.data)).length : 0); } catch { faults = 1; }
  if (faults) return { ok: false, why: "This project file has been changed and the plan no longer works, so we did not open it." };
  return { ok: true, name: typeof f.name === "string" && f.name.trim() ? f.name.trim().slice(0, 80) : "Opened project", plan: plan.data };
}
