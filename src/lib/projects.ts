/** Saved projects live on the device only. Files use the same shape, so a file can be reopened anywhere. */
import type { Plan } from "@/engine/model";

export interface Project { id: string; name: string; savedAt: string; plan: Plan }
export interface ProjectFile { app: "naijaplan"; fileVersion: 1; name: string; savedAt: string; plan: Plan }

const KEY = "naijaplan.projects.v1";
/** Used when the browser blocks storage, so opening a file still works for this visit. */
let memory: Project[] = [];

export function listProjects(): Project[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    const stored = Array.isArray(x) ? (x as Project[]).filter((p) => p && typeof p.id === "string" && p.plan?.version === 1) : [];
    return [...memory.filter((m) => !stored.some((s) => s.id === m.id)), ...stored];
  } catch { return memory; }
}
/** Returns false when storage is full or blocked, so the project is only kept for this visit. Never drops an older one. */
export function saveProject(p: Project): boolean {
  const rest = listProjects().filter((x) => x.id !== p.id);
  const next = [p, ...rest];
  try { localStorage.setItem(KEY, JSON.stringify(next)); memory = memory.filter((x) => x.id !== p.id); return true; } catch { memory = [p, ...memory.filter((x) => x.id !== p.id)]; return false; }
}
export function removeProject(id: string) {
  memory = memory.filter((x) => x.id !== id);
  try { localStorage.setItem(KEY, JSON.stringify(listProjects().filter((x) => x.id !== id))); } catch { /* nothing was stored */ }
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
  const [{ PlanSchema }, { validatePlan }, { original }] = await Promise.all([import("@/engine/schema"), import("@/engine/validate"), import("@/engine/edit")]);
  const plan = PlanSchema.safeParse(f.plan);
  if (!plan.success) return { ok: false, why: "This project file is damaged, so we cannot open it. Ask for a fresh copy, or use the share link." };
  let faults = 0;
  try { faults = validatePlan(plan.data).length + (plan.data.edits ? validatePlan(original(plan.data)).length : 0); } catch { faults = 1; }
  if (faults) return { ok: false, why: "This project file has been changed and the plan no longer works, so we did not open it." };
  return { ok: true, name: typeof f.name === "string" && f.name.trim() ? f.name.trim().slice(0, 80) : "Opened project", plan: plan.data };
}
