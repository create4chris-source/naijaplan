"use client";
import { useSyncExternalStore } from "react";
import { applyUpdate, read, readOnServer, subscribe } from "@/lib/offline";
import { Button } from "./ui";

/** A strip under the header, shown only when there is something to say. */
export function Connection() {
  const s = useSyncExternalStore(subscribe, read, readOnServer);
  return (
    <div role="status">
      {!s.online && <p className="border-b-[1.5px] border-ink bg-amber-tint px-4 py-2.5 text-center font-semibold">{s.app === "saved" ? "You are offline. You can keep drawing, saving and making PDFs." : "You are offline."}</p>}
      {s.update !== "no" && s.online && <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b-[1.5px] border-ink bg-sheet px-4 py-1.5"><p className="font-semibold">A new version is ready.</p><Button look="green" onClick={() => void applyUpdate()} disabled={s.update === "working"}>{s.update === "working" ? "Updating…" : "Update now"}</Button></div>}
    </div>
  );
}
