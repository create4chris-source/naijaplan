"use client";
import { useEffect, useSyncExternalStore } from "react";
import { applyUpdate, read, readOnServer, subscribe } from "@/lib/offline";
import { Button } from "./ui";
import { Icon } from "./icons";

declare global { interface Window { __ready?: () => void } }

/** A strip under the header, shown only when there is something to say. */
export function Connection() {
  /** On every page, so this is where we tell the script in scripts/rescue.js that the page works. */
  useEffect(() => { window.__ready?.(); }, []);
  const s = useSyncExternalStore(subscribe, read, readOnServer);
  return (
    <div role="status" className="relative z-10">
      {!s.online && <p className="flex items-center justify-center gap-2 bg-warning-tint px-4 py-2.5 font-semibold leading-snug text-warning"><Icon name="warn" size={20} /><span>{s.app === "saved" ? "You are offline. You can keep drawing, saving and making PDFs." : "You are offline."}</span></p>}
      {s.update !== "no" && s.online && <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-raised px-4 py-2 shadow-rest"><p className="font-semibold">A new version is ready.</p><Button look="main" onClick={() => void applyUpdate()} disabled={s.update === "working"}>{s.update === "working" ? "Updating…" : "Update now"}</Button></div>}
    </div>
  );
}
