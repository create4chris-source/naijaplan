/** Small controls for the bar under a drawing. */
import { useLayoutEffect, useRef } from "react";
import { Icon } from "./icons";

/** A row of small choices where one is on. Quieter than the tabs above it. `short` is shown, `label` is read out. */
export function Switch<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; short?: string }[]; onChange: (v: T) => void }) {
  const group = useRef<HTMLDivElement>(null);
  // A house with boys' quarters and a shop has more drawings than a phone is wide. The open one slides into view.
  useLayoutEffect(() => { const g = group.current, b = g?.querySelector<HTMLElement>("[aria-pressed=true]"); if (g && b) g.scrollLeft = b.offsetLeft - g.offsetLeft - (g.clientWidth - b.offsetWidth) / 2; }, [value]);
  return (
    <div ref={group} role="group" aria-label={label} data-slides className="inline-flex max-w-full overflow-x-auto rounded-control bg-hover">
      {options.map((o) => <button key={o.id} type="button" aria-label={o.label} aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={`press min-h-12 min-w-12 shrink-0 whitespace-nowrap rounded-control px-3 max-[24rem]:px-2 text-[0.9375rem] font-semibold focus-visible:-outline-offset-4 ${o.id === value ? "bg-fg text-page" : "text-muted hover:text-fg"}`}>{o.short ?? o.label}</button>)}
    </div>
  );
}
/** Furniture on or off. One icon, because the bar has no room for words on a phone. */
export const Furniture = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => <button type="button" aria-label="Show furniture" title="Show furniture" aria-pressed={on} onClick={() => set(!on)} className={`press grid size-12 shrink-0 place-items-center rounded-control ${on ? "bg-fg text-page" : "text-muted hover:bg-hover"}`}><Icon name="sofa" /></button>;
export const short = (name: string) => name.replace(" floor", "");
