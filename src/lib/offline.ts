"use client";
/** What the browser tells us about working with no network. The worker itself is scripts/sw.template.js. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
declare global { interface Window { __install?: InstallEvent } }

export interface Offline {
  online: boolean;
  /** "none" when this browser cannot keep the app, "failed" when the download broke off. */
  app: "waiting" | "saved" | "failed" | "none";
  view3d: "no" | "saving" | "saved" | "failed";
  update: "no" | "ready" | "working";
  canInstall: boolean;
  installed: boolean;
}
export const START: Offline = { online: true, app: "waiting", view3d: "no", update: "no", canInstall: false, installed: false };
let state = START, started = false, reg: ServiceWorkerRegistration | undefined;
const listeners = new Set<() => void>();
const set = (next: Partial<Offline>) => { state = { ...state, ...next }; listeners.forEach((f) => f()); };
export const subscribe = (f: () => void) => { start(); listeners.add(f); return () => { listeners.delete(f); }; };
export const read = () => state;
export const readOnServer = () => START;

const ask = (what: "has-3d" | "save-3d") => new Promise<boolean>((resolve) => {
  if (!reg?.active) { resolve(false); return; }
  const line = new MessageChannel();
  line.port1.onmessage = (e: MessageEvent<boolean>) => { line.port1.close(); resolve(e.data); };
  reg.active.postMessage(what, [line.port2]);
});
export async function save3d() {
  if (state.view3d === "saving" || state.view3d === "saved") return;
  set({ view3d: "saving" });
  set({ view3d: (await ask("save-3d")) ? "saved" : "failed" });
}
/** Call after the 3D view has opened: the worker has just kept its code. */
export const check3d = async () => { if (await ask("has-3d")) set({ view3d: "saved" }); };
export const checkForUpdate = () => { void reg?.update().catch(() => {}); };
/**
 * The waiting worker takes over and the page reloads (see controllerchange below). The browser can hold that back while
 * the old worker still has a request open. After four seconds we let go of the old worker and load the page afresh.
 */
export async function applyUpdate() {
  if (!reg?.waiting) { location.reload(); return; }
  set({ update: "working" });
  reg.waiting.postMessage("update");
  await new Promise((done) => setTimeout(done, 4000));
  const online = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sw.js`, { cache: "no-store" }).then((r) => r.ok, () => false);
  if (!online) { set({ update: "ready" }); return; }
  await reg.unregister();
  location.reload();
}

export async function install() {
  const event = window.__install;
  if (!event) return;
  window.__install = undefined;
  set({ canInstall: false });
  await event.prompt();
}
function onInstalled() {
  set({ installed: true, canInstall: false });
  // Asks the browser not to clear saved plans when the phone runs low on space.
  void navigator.storage?.persist?.().catch(() => false);
}

function start() {
  if (started) return;
  started = true;
  set({ online: navigator.onLine });
  addEventListener("online", () => { set({ online: true }); checkForUpdate(); });
  addEventListener("offline", () => set({ online: false }));
  const offer = () => set({ canInstall: !!window.__install });
  offer();
  addEventListener("naijaplan-install", offer);
  addEventListener("appinstalled", () => { onInstalled(); void save3d(); });
  const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (installed) onInstalled();
  if (process.env.NODE_ENV !== "production") return;
  if (!("serviceWorker" in navigator)) { set({ app: "none" }); return; }
  if (document.readyState === "complete") void register(installed); else addEventListener("load", () => void register(installed), { once: true });
}

async function register(installed: boolean) {
  const sw = navigator.serviceWorker, base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  // The first worker takes over a page that is already right. Any later one brings new files, so the page reloads.
  let hadWorker = !!sw.controller;
  sw.addEventListener("controllerchange", () => { if (hadWorker) location.reload(); hadWorker = true; });
  try { reg = await sw.register(`${base}/sw.js`, { scope: `${base}/`, updateViaCache: "none" }); } catch { set({ app: sw.controller ? "saved" : "failed" }); return; }
  const r = reg;
  const saved = async () => { set({ app: "saved" }); await check3d(); if (installed) void save3d(); };
  const watch = (w: ServiceWorker | null) => {
    if (!w) return;
    const look = () => {
      if (w.state === "installed" && r.active) set({ update: "ready" });
      if (w.state === "activated") void saved();
      if (w.state === "redundant" && !r.active) set({ app: "failed" });
    };
    w.addEventListener("statechange", look);
    look();
  };
  if (r.active) void saved();
  watch(r.waiting);
  watch(r.installing);
  r.addEventListener("updatefound", () => watch(r.installing));
  let last = Date.now();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - last > 3_600_000) { last = Date.now(); checkForUpdate(); } });
}
