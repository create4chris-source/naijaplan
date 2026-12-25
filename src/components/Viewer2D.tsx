"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Drawing } from "@/draw/list";
import { DRAW_FONT, toSvg } from "@/draw/svg";
import { Icon } from "./icons";

interface View { x: number; y: number; w: number }

/** Pan and zoom by moving the SVG's own view box, so lines and labels stay sharp at any zoom. */
/** `onTap` gets the place that was tapped, in metres on the drawing. */
export function Viewer2D({ drawing, tools, extra, onTap }: { drawing: Drawing; tools?: ReactNode; extra?: ReactNode; onTap?: (x: number, y: number) => void }) {
  const box = useRef<HTMLDivElement>(null), view = useRef<View>({ x: 0, y: 0, w: 1 }), frame = useRef(0), [zoom, setZoom] = useState(1);
  const W = drawing.x1 - drawing.x0, H = drawing.y1 - drawing.y0;
  const tapped = useRef<(x: number, y: number) => void>(null), fitted = useRef(""), whole = useRef(true);
  useEffect(() => { tapped.current = onTap ? (x, y) => onTap(drawing.x0 + x, drawing.y1 - y) : null; });
  const html = useMemo(() => ({ __html: toSvg(drawing, { font: DRAW_FONT }) }), [drawing]);

  // Late touch or resize events can arrive while the page is closing, when the box is already gone.
  const size = useCallback(() => { const r = box.current?.getBoundingClientRect() ?? { width: 1, height: 1, left: 0, top: 0 }; return { w: r.width || 1, h: r.height || 1, left: r.left, top: r.top }; }, []);
  const fitW = useCallback(() => { const s = size(); return Math.max(W, (H * s.w) / s.h); }, [W, H, size]);
  /** Keep the drawing on screen. */
  const settle = useCallback((v: View): View => {
    const s = size(), clamp = (p: number, len: number, total: number) => (len >= total ? (total - len) / 2 : Math.min(Math.max(p, -len * 0.1), total - len * 0.9));
    return { x: clamp(v.x, v.w, W), y: clamp(v.y, (v.w * s.h) / s.w, H), w: v.w };
  }, [W, H, size]);
  const apply = useCallback(() => {
    const el = box.current?.querySelector("svg"); if (!el) return;
    const s = size(), v = (view.current = settle(view.current));
    el.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${(v.w * s.h) / s.w}`);
    whole.current = v.w >= fitW() * 0.98;
    setZoom(Math.round((fitW() / v.w) * 100) / 100);
  }, [fitW, settle, size]);
  /** Move to a view. Taps glide there so people keep their place; keys and pinches are instant. */
  const go = useCallback((to: View, glide: boolean) => {
    cancelAnimationFrame(frame.current);
    if (!glide || matchMedia("(prefers-reduced-motion: reduce)").matches) { view.current = to; apply(); return; }
    const from = view.current, end = settle(to), t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 180)), e = 1 - (1 - p) ** 3;
      view.current = { x: from.x + (end.x - from.x) * e, y: from.y + (end.y - from.y) * e, w: from.w + (end.w - from.w) * e };
      apply();
      if (p < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [apply, settle]);
  const fit = useCallback((glide = false) => { const w = fitW(); go({ x: (W - w) / 2, y: 0, w }, glide); }, [W, fitW, go]);
  const zoomAt = useCallback((k: number, px?: number, py?: number, glide = false) => {
    const s = size(), v = view.current, full = fitW(), w = Math.min(full, Math.max(full / 10, v.w / k)), fx = (px ?? s.w / 2) / s.w, fy = (py ?? s.h / 2) / s.w;
    go({ x: v.x + (v.w - w) * fx, y: v.y + (v.w - w) * fy, w }, glide);
  }, [fitW, go, size]);

  useEffect(() => {
    const el = box.current!;
    const svg = el.querySelector("svg")!;
    svg.style.width = "100%"; svg.style.height = "100%";
    // The same sheet drawn again, with a wall moved or the furniture hidden, keeps the zoom people had.
    const same = `${W} ${H}`;
    if (fitted.current === same && !whole.current) apply(); else { fitted.current = same; fit(); }
    const ro = new ResizeObserver(() => { if (whole.current) fit(); else apply(); });
    ro.observe(el);
    const pts = new Map<number, { x: number; y: number }>();
    let gap = 0, tap = { t: 0, x: 0, y: 0 }, moved = 0;
    const at = (e: PointerEvent) => { const s = size(); return { x: e.clientX - s.left, y: e.clientY - s.top }; };
    const down = (e: PointerEvent) => { cancelAnimationFrame(frame.current); pts.set(e.pointerId, at(e)); moved = 0; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }]; gap = Math.hypot(a.x - b.x, a.y - b.y); } };
    const move = (e: PointerEvent) => {
      const old = pts.get(e.pointerId); if (!old) return;
      const now = at(e), s = size(), k = view.current.w / s.w; pts.set(e.pointerId, now);
      moved += Math.abs(now.x - old.x) + Math.abs(now.y - old.y);
      if (pts.size === 1) { view.current.x -= (now.x - old.x) * k; view.current.y -= (now.y - old.y) * k; apply(); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }], g = Math.hypot(a.x - b.x, a.y - b.y);
        view.current.x -= ((now.x - old.x) / 2) * k; view.current.y -= ((now.y - old.y) / 2) * k;
        if (gap > 0) zoomAt(g / gap, (a.x + b.x) / 2, (a.y + b.y) / 2);
        gap = g;
      }
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (e.type === "pointerup" && moved < 8) {
        const p = at(e), t = performance.now();
        if (t - tap.t < 320 && Math.hypot(p.x - tap.x, p.y - tap.y) < 30) { if (view.current.w < fitW() * 0.95) fit(true); else zoomAt(2.6, p.x, p.y, true); tap = { t: 0, x: 0, y: 0 }; }
        else { tap = { t, ...p }; const k = view.current.w / size().w; tapped.current?.(view.current.x + p.x * k, view.current.y + p.y * k); }
      }
    };
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey && view.current.w >= fitW() * 0.99 && e.deltaY > 0) return; e.preventDefault(); const p = at(e as unknown as PointerEvent); zoomAt(Math.exp(-e.deltaY * 0.0018), p.x, p.y); };
    // Two fingers on the drawing always zoom the drawing, not the page.
    const touch = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel", "pointerleave"] as const) el.addEventListener(n, up);
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("touchmove", touch, { passive: false }); el.addEventListener("touchstart", touch, { passive: false });
    return () => {
      cancelAnimationFrame(frame.current); ro.disconnect(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      for (const n of ["pointerup", "pointercancel", "pointerleave"] as const) el.removeEventListener(n, up);
      el.removeEventListener("wheel", wheel); el.removeEventListener("touchmove", touch); el.removeEventListener("touchstart", touch);
    };
  }, [html, W, H, fit, apply, zoomAt, fitW, size]);

  const key = (e: React.KeyboardEvent) => {
    const step = view.current.w * 0.12, keys: Record<string, () => void> = {
      "+": () => zoomAt(1.4), "=": () => zoomAt(1.4), "-": () => zoomAt(1 / 1.4), "0": () => fit(),
      ArrowLeft: () => { view.current.x -= step; apply(); }, ArrowRight: () => { view.current.x += step; apply(); }, ArrowUp: () => { view.current.y -= step; apply(); }, ArrowDown: () => { view.current.y += step; apply(); },
    };
    if (keys[e.key]) { e.preventDefault(); keys[e.key]!(); }
  };
  const btn = "press grid size-12 place-items-center rounded-control hover:bg-hover disabled:text-line";
  return (
    <div className="flex h-full flex-col">
      <div ref={box} tabIndex={0} role="group" aria-label={`${drawing.label}. Use plus and minus to zoom, arrow keys to move, 0 to fit.`} onKeyDown={key} data-zoom={zoom}
        className="min-h-0 flex-1 cursor-grab overflow-hidden bg-white select-none focus-visible:-outline-offset-4 active:cursor-grabbing" style={{ touchAction: zoom > 1.02 ? "none" : "pan-y" }} dangerouslySetInnerHTML={html} />
      <div className="flex items-center gap-1 border-t border-hairline p-1.5 max-[17rem]:flex-wrap">
        <div className="min-w-0 flex-1 max-[17rem]:basis-full">{tools}</div>
        {extra}
        <p className="hidden px-2 text-[0.875rem] text-muted xl:block">Scroll or double-tap to zoom. Sizes in metres.</p>
        <button type="button" className={`${btn} max-sm:hidden`} aria-label="Zoom out" disabled={zoom <= 1.01} onClick={() => zoomAt(1 / 1.6, undefined, undefined, true)}><Icon name="minus" /></button>
        <button type="button" className={btn} aria-label="Zoom in" disabled={zoom >= 9.9} onClick={() => zoomAt(1.6, undefined, undefined, true)}><Icon name="plus" /></button>
        <button type="button" className={btn} aria-label="Fit the whole drawing" disabled={zoom <= 1.01} onClick={() => fit(true)}><Icon name="fit" /></button>
      </div>
    </div>
  );
}
