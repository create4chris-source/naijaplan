"use client";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { buttonClass, type Look } from "./buttons";
import { Icon, type IconName } from "./icons";

export function Button({ look = "plain", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) {
  return <button type="button" {...p} className={buttonClass(look, className)} />;
}

/** Columns for a row of short choices: all in one row, or fewer when large text would not fit its longest word. */
const columns = (labels: ReactNode[]) => {
  const longest = Math.max(4, ...labels.flatMap((l) => (typeof l === "string" ? l.split(" ").map((w) => w.length) : []))), n = labels.length;
  return `repeat(auto-fit, minmax(min(100%, max(${(longest * 0.6 + 0.5).toFixed(2)}rem, calc((100% - ${(n - 1) * 0.5}rem) / ${n} - 0.1px))), 1fr))`;
};

/** Radio buttons drawn as a row of blocks. Real inputs underneath, so arrow keys work. */
export function Choice<T extends string | number>({ legend, name, value, options, onChange, cols, hint, big, bare }: {
  legend: ReactNode; name: string; value: T; options: { value: T; label: ReactNode; sub?: ReactNode; art?: ReactNode; disabled?: boolean }[]; onChange: (v: T) => void; cols?: string; hint?: ReactNode; big?: boolean; /** Keep the legend for screen readers only. */ bare?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={bare ? "sr-only" : "mb-2.5 text-lg font-bold tracking-tight"}>{legend}</legend>
      {hint && <p className="-mt-1.5 mb-3 text-muted">{hint}</p>}
      <div className={`grid gap-2 ${cols ?? ""}`} style={cols ? undefined : { gridTemplateColumns: columns(options.map((o) => o.label)) }}>
        {options.map((o) => (
          <label key={o.value} className={`press relative flex flex-col justify-center rounded-control px-1 py-2 text-center has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg ${big ? "min-h-18" : "min-h-14"} ${o.value === value ? "bg-fg text-page shadow-rest" : "bg-raised shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-hover"}`}>
            <input type="radio" className="absolute inset-0 cursor-pointer opacity-0" name={name} value={String(o.value)} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.art}
            <span className="font-semibold leading-tight">{o.label}</span>
            {o.sub && <span className={`nums mt-1 text-sm leading-tight ${o.value === value ? "opacity-80" : "text-muted"}`}>{o.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Tick({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="relative flex min-h-13 items-center gap-3 py-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-fg">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className={`press grid size-7 shrink-0 place-items-center rounded-control ${checked ? "bg-fg text-page" : "bg-raised shadow-[inset_0_0_0_1.5px_var(--edge)]"}`}>{checked && <Icon name="tick" size={18} />}</span>
      <span className="min-w-0"><span className="block font-semibold leading-snug">{label}</span>{hint && <span className="block text-[0.95rem] leading-snug text-muted">{hint}</span>}</span>
    </label>
  );
}

/** A checkbox the size of a thumb, for picking several things from a set. */
export function Tile({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className={`press relative flex min-h-16 items-center gap-2.5 rounded-control px-3 py-2 text-[0.9375rem] font-semibold leading-tight has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg ${checked ? "bg-fg text-page shadow-rest" : "bg-raised shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-hover"}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="absolute inset-0 cursor-pointer opacity-0" />
      <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-[4px] ${checked ? "bg-page text-fg" : "shadow-[inset_0_0_0_1.5px_var(--edge)]"}`}>{checked && <Icon name="tick" size={15} />}</span>
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export function Select({ id, value, onChange, children }: { id: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return <div className="relative max-w-md"><select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-13 w-full appearance-none truncate rounded-control bg-raised pl-3 pr-11 font-semibold text-fg shadow-[inset_0_0_0_1px_var(--edge)]">{children}</select><span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center"><Icon name="down" /></span></div>;
}

/** Longer explanations, one tap away. */
export function More({ label = "Why we ask", children, className = "" }: { label?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`text-[0.95rem] ${className}`}>
      <summary className="inline-flex min-h-12 items-center gap-1 font-semibold text-muted underline decoration-1 underline-offset-4">{label}<span className="turn"><Icon name="down" size={18} /></span></summary>
      <div className="max-w-prose space-y-2 pb-2">{children}</div>
    </details>
  );
}

const TONE: Record<"plain" | "warn" | "bad", { look: string; icon: IconName | null }> = {
  plain: { look: "bg-raised text-fg shadow-rest", icon: null }, warn: { look: "bg-warning-tint text-ink", icon: "warn" }, bad: { look: "bg-fail-tint text-ink", icon: "fail" },
};
export function Notice({ tone = "plain", title, children, role }: { tone?: "plain" | "warn" | "bad"; title?: ReactNode; children: ReactNode; role?: "alert" | "status" }) {
  const t = TONE[tone];
  return (
    <div role={role} className={`flex gap-3 rounded-sheet p-4 ${t.look}`}>
      {t.icon && <span className={`mt-0.5 ${tone === "bad" ? "text-fail" : "text-warning"}`}><Icon name={t.icon} /></span>}
      <div className="min-w-0 flex-1">{title && <p className="mb-1 text-lg font-bold leading-snug tracking-tight">{title}</p>}<div className="space-y-3">{children}</div></div>
    </div>
  );
}

/** Opens over the page with the browser's own dialog, so focus, Escape and screen readers work. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:px-6 md:pb-6">
        <div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-xl">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="press -mr-2 grid size-12 place-items-center rounded-control hover:bg-hover"><Icon name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}
