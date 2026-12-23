"use client";
import { useSyncExternalStore } from "react";
import { install, read, readOnServer, save3d, subscribe } from "@/lib/offline";
import { Button, More } from "./ui";
import { Icon } from "./icons";

const APP = {
  waiting: "Saving the app on this device…",
  saved: "The app is saved on this device.",
  failed: "The app is not saved yet. Reload this page when your connection is better.",
  none: "This browser cannot keep the app for offline use. Try Chrome or Safari outside private mode.",
};

export function OfflineCard() {
  const s = useSyncExternalStore(subscribe, read, readOnServer), saved = s.app === "saved";
  return (
    <div className="max-w-[36rem] rounded-sheet bg-raised p-4 shadow-rest">
      <ul className="space-y-2">
        <li className="flex min-h-11 items-center gap-3"><Mark ok={saved} /><p role="status" className="leading-snug">{APP[s.app]}</p></li>
        {saved && (
          <li className="flex min-h-12 items-center gap-3">
            <Mark ok={s.view3d === "saved"} />
            <p role="status" className="min-w-0 flex-1 leading-snug">{s.view3d === "saved" ? "The 3D view is saved too." : s.view3d === "saving" ? "Saving the 3D view…" : s.view3d === "failed" ? "The 3D view did not finish downloading." : "3D is a separate 0.3 MB download."}</p>
            {(s.view3d === "no" || s.view3d === "failed") && <Button className="shrink-0 px-3" onClick={() => void save3d()} disabled={!s.online}>{s.view3d === "failed" ? "Try again" : "Save 3D too"}</Button>}
          </li>
        )}
      </ul>
      {!s.installed && (s.canInstall
        ? <Button className="mt-3 w-full" onClick={() => void install()}><Icon name="phone" />Add to home screen</Button>
        : <More label="Put it on your home screen" className="mt-2 border-t border-hairline pt-1"><p><strong>Android:</strong> open the browser menu, then tap Add to Home screen or Install app.</p><p><strong>iPhone:</strong> tap Share, then Add to Home Screen. Open it once from the new icon while you have data. Plans you saved in Safari may not show there, so bring them over with the project file.</p></More>)}
    </div>
  );
}
const Mark = ({ ok }: { ok: boolean }) => <span className={`grid size-8 shrink-0 place-items-center rounded-control ${ok ? "bg-pass-tint text-pass" : "bg-hover text-muted"}`}>{ok ? <Icon name="tick" size={20} /> : <span aria-hidden="true" className="size-2 rounded-full bg-current" />}</span>;
