"use client";
import { useEffect, useRef, useState } from "react";
import type { Result } from "@/engine/generate";
import type { Brief } from "@/engine/model";
import { encodeBrief } from "./share";

export type EngineState = { status: "idle" } | { status: "working"; code: string } | { status: "done"; code: string; result: Result } | { status: "error"; code: string };

let worker: Worker | null = null, broken = false, seq = 0;
const cache = new Map<string, Result>();

/** Runs the engine off the main thread, so the page keeps scrolling on slow phones. Falls back to the page itself. */
function run(brief: Brief): Promise<Result> {
  const direct = () => import("@/engine/generate").then((m) => m.generate(brief));
  if (broken || typeof Worker === "undefined") return direct();
  try { worker ??= new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" }); } catch { broken = true; return direct(); }
  const w = worker, id = ++seq;
  return new Promise((resolve, reject) => {
    const done = () => { w.removeEventListener("message", onMessage); w.removeEventListener("error", onError); };
    const onMessage = (e: MessageEvent<{ id: number; result?: Result }>) => { if (e.data.id !== id) return; done(); if (e.data.result) resolve(e.data.result); else reject(new Error("engine")); };
    const onError = () => { done(); broken = true; worker = null; direct().then(resolve, reject); };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage({ id, brief });
  });
}

export function useEngine(brief: Brief | null): [EngineState, () => void] {
  const code = brief ? encodeBrief(brief) : null;
  const [state, setState] = useState<EngineState>({ status: "idle" });
  const [round, setRound] = useState(0);
  const latest = useRef(brief);
  useEffect(() => { latest.current = brief; });
  useEffect(() => {
    if (!code) return;
    let live = true;
    const had = cache.get(code);
    (had ? Promise.resolve(had) : run(latest.current!)).then(
      (result) => { cache.set(code, result); if (live) setState({ status: "done", code, result }); },
      () => { if (live) setState({ status: "error", code }); },
    );
    return () => { live = false; };
  }, [code, round]);
  // Anything left over from an earlier brief counts as still working.
  const view: EngineState = !code ? { status: "idle" } : state.status !== "idle" && state.code === code ? state : { status: "working", code };
  return [view, () => { setState({ status: "idle" }); setRound((n) => n + 1); }];
}
