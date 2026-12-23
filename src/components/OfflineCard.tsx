"use client";
import { useSyncExternalStore } from "react";
import { install, read, readOnServer, save3d, subscribe } from "@/lib/offline";
import { Button } from "./ui";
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
    <div className="max-w-[42rem] border-[1.5px] border-fg bg-raised">
      <ul className="divide-y divide-hairline px-4">
        <li className="flex min-h-14 items-center gap-3 py-2"><Mark ok={saved} /><p role="status">{APP[s.app]}</p></li>
        {saved && (
          <li className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <Mark ok={s.view3d === "saved"} />
            <p role="status" className="min-w-0 flex-1 basis-40">{s.view3d === "saved" ? "The 3D view is saved too." : s.view3d === "saving" ? "Saving the 3D view…" : s.view3d === "failed" ? "The 3D view did not finish downloading." : "The 3D view is a separate download of about 0.3 MB."}</p>
            {(s.view3d === "no" || s.view3d === "failed") && <Button onClick={() => void save3d()} disabled={!s.online}>{s.view3d === "failed" ? "Try again" : "Save 3D too"}</Button>}
          </li>
        )}
      </ul>
      {!s.installed && (
        <div className="border-t-[1.5px] border-fg p-4">
          {s.canInstall
            ? <Button look="main" className="w-full sm:w-auto" onClick={() => void install()}>Add to home screen</Button>
            : <><p className="font-semibold">Put it on your home screen</p><p className="mt-1"><strong className="font-semibold">Android:</strong> open the browser menu, then tap Add to Home screen or Install app.</p><p className="mt-1"><strong className="font-semibold">iPhone:</strong> tap Share, then Add to Home Screen. Open it once from the new icon while you have data. Plans you saved in Safari may not show there, so bring them over with the project file.</p></>}
        </div>
      )}
    </div>
  );
}
const Mark = ({ ok }: { ok: boolean }) => <span className={`grid size-7 shrink-0 place-items-center rounded-control ${ok ? "bg-pass-tint text-pass" : "bg-hover text-muted"}`}>{ok ? <Icon name="tick" size={18} /> : <span aria-hidden="true" className="size-2 bg-current" />}</span>;
