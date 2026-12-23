"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonClass, type Look } from "./buttons";

export function Button({ look = "plain", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) {
  return <button type="button" {...p} className={buttonClass(look, className)} />;
}

/** Radio buttons drawn as a row of blocks. Real inputs underneath, so arrow keys work. */
export function Choice<T extends string | number>({ legend, name, value, options, onChange, cols, hint }: {
  legend: ReactNode; name: string; value: T; options: { value: T; label: ReactNode; sub?: ReactNode; disabled?: boolean }[]; onChange: (v: T) => void; cols?: string; hint?: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{legend}</legend>
      {hint && <p className="-mt-1 mb-2 text-[0.95rem] text-soft">{hint}</p>}
      <div className={`grid gap-2 ${cols ?? ""}`} style={cols ? undefined : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label key={o.value} className={`press relative flex min-h-12 flex-col justify-center rounded-sm border-[1.5px] px-1.5 py-2 text-center has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-roof ${o.value === value ? "border-ink bg-ink text-white" : "border-rule bg-sheet hover:border-ink"}`}>
            <input type="radio" className="absolute inset-0 cursor-pointer opacity-0" name={name} value={String(o.value)} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="font-semibold leading-tight">{o.label}</span>
            {o.sub && <span className={`nums mt-0.5 text-sm leading-tight ${o.value === value ? "text-trace" : "text-soft"}`}>{o.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Tick({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="relative flex min-h-12 items-start gap-3 py-2.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-roof">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className={`press mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm border-[1.5px] ${checked ? "border-ink bg-ink text-white" : "border-soft bg-sheet"}`}>
        {checked && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><path d="M4 12.5l5 5L20 6.5" /></svg>}
      </span>
      <span className="min-w-0"><span className="block font-semibold leading-snug">{label}</span>{hint && <span className="block text-[0.95rem] leading-snug text-soft">{hint}</span>}</span>
    </label>
  );
}

export function Notice({ tone = "plain", title, children, role }: { tone?: "plain" | "warn" | "bad"; title?: ReactNode; children: ReactNode; role?: "alert" | "status" }) {
  const c = { plain: "border-rule bg-sheet", warn: "border-amber bg-amber-tint", bad: "border-oxide bg-oxide-tint" }[tone];
  return <div role={role} className={`rounded-sm border-[1.5px] p-4 ${c}`}>{title && <p className="mb-1 font-head text-lg font-semibold leading-snug">{title}</p>}<div className="space-y-2">{children}</div></div>;
}
