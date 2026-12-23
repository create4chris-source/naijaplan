"use client";
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { decide } from "./mode";
import { fitEnd, matrix, moment, paintFaces, viewAt, type HeroData, type View } from "./project";

export interface GroundBox { x0: number; y1: number; w: number }
/** Sharpness for slower phones, in pixels per CSS pixel. */
const LOW = 1.25;
const SAYS = ["Your land", "Your rooms", "Your house"];

const useBefore = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The plan that rises into a house. It only listens to the page's own scrolling and never changes it. */
export function Stage({ data, box, ground, children }: { data: HeroData; box: GroundBox; ground: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), says = useRef<HTMLDivElement>(null);

  // A script tag React adds while moving between pages does not run, so decide again here.
  useBefore(() => { const h = document.documentElement; if (!h.dataset.hero) decide(); return () => { delete h.dataset.hero; delete h.dataset.heroReady; }; }, []);

  useEffect(() => {
    const h = document.documentElement, R = root.current!, S = stage.current!, T = words.current!, Y = says.current!, G = sheet.current!, C = canvas.current!, land = G.firstElementChild as HTMLElement, ctx = C.getContext("2d");
    if (h.dataset.hero !== "live") return;
    if (!ctx) { delete h.dataset.hero; return; }
    h.dataset.heroReady = "1";
    let W = 0, H = 0, dpr = 1, limit = 2, top = 0, length = 1, left = 0, up = 0, k = 1, from: View, to: View, last = -1, queued = 0, seen = true, said = -2, slow = 0;

    const measure = () => {
      G.style.transform = "none";
      const s = S.getBoundingClientRect(), g = G.getBoundingClientRect(), r = R.getBoundingClientRect();
      W = s.width; H = s.height; top = r.top + scrollY; length = Math.max(1, r.height - H);
      left = g.left - s.left; up = g.top - s.top; k = g.width / box.w;
      dpr = Math.min(devicePixelRatio || 1, limit); C.width = Math.round(W * dpr); C.height = Math.round(H * dpr);
      from = { turn: 0, tilt: Math.PI / 2, k, ox: left + (data.cx - box.x0) * k, oy: up + (box.y1 - data.cy) * k };
      to = fitEnd(data, W < 1024 ? { x: 10, y: H * 0.26, w: W - 20, h: H * 0.68 } : { x: W * 0.42, y: H * 0.1, w: W * 0.52, h: H * 0.74 });
      last = -1; paint();
    };
    const picture = (p: number, c = ctx) => {
      const t = moment(p), v = viewAt(t.look, from, to);
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      if (t.rise[0] > 0) paintFaces(c, data, v, t);
      return { t, m: matrix(data, v) };
    };
    const paint = () => {
      queued = 0;
      const p = Math.min(1, Math.max(0, (scrollY - top) / length));
      if (p === last) return;
      last = p;
      const began = performance.now(), { t, m } = picture(p);
      G.style.transform = `matrix(${m.xx / k},${m.yx / k},${-m.xy / k},${-m.yy / k},${m.xx * box.x0 + m.xy * box.y1 + m.x0 - left},${m.yx * box.x0 + m.yy * box.y1 + m.y0 - up})`;
      land.style.opacity = String(t.land); (G.lastElementChild as HTMLElement).style.opacity = String(1 - t.rise[2]);
      T.style.opacity = String(t.words); T.style.transform = `translateY(${(t.words - 1) * 32}px)`; (T.lastElementChild as HTMLElement).style.visibility = t.words ? "" : "hidden";
      if (t.says !== said) { said = t.says; for (const [i, el] of [...Y.children].entries()) (el as HTMLElement).dataset.on = String(i === said); }
      // If frames run late, draw fewer pixels. The layout never changes once someone is scrolling.
      if (performance.now() - began > 14 && ++slow > 5 && limit > LOW) { limit = LOW; slow = 0; measure(); }
    };
    const ask = () => { if (seen && !queued) queued = requestAnimationFrame(paint); };
    const stop = () => { removeEventListener("scroll", ask); size.disconnect(); eye.disconnect(); cancelAnimationFrame(queued); };
    const size = new ResizeObserver(() => { if (S.clientWidth !== W || S.clientHeight !== H || Math.abs(R.getBoundingClientRect().top + scrollY - top) > 1) measure(); });
    const eye = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; C.style.display = seen ? "" : "none"; ask(); });
    measure(); size.observe(S); size.observe(document.body); // The bar for a new version moves everything down.
    eye.observe(R); addEventListener("scroll", ask, { passive: true });

    // Before any scrolling, time one hard frame on a spare canvas. A phone that cannot keep up gets fewer pixels, then the still picture.
    const quiet = setTimeout(() => {
      if (scrollY > 9) return;
      const cost = () => {
        const spare = document.createElement("canvas"), c = spare.getContext("2d");
        spare.width = C.width; spare.height = C.height;
        if (!c) return 99;
        const time = () => { const a = performance.now(); picture(0.6, c); c.getImageData(0, 0, 1, 1); return performance.now() - a; };
        time();
        return Math.min(time(), time());
      };
      if (cost() < 14) return;
      limit = LOW; measure();
      if (cost() > 14) { stop(); for (const el of [G, ...G.children]) el.removeAttribute("style"); delete h.dataset.hero; }
    }, 1200);
    const calm = matchMedia("(prefers-reduced-motion: reduce)"), onCalm = () => { if (calm.matches) { stop(); delete h.dataset.hero; } };
    calm.addEventListener("change", onCalm);
    return () => { stop(); clearTimeout(quiet); calm.removeEventListener("change", onCalm); };
  }, [data, box]);

  const size = { "--house-w": data.house.x1 - data.house.x0, "--house-h": data.house.y1 - data.house.y0, "--w": box.w, "--cx": data.cx - box.x0, "--cy": box.y1 - data.cy } as CSSProperties;
  return (
    <section ref={root} style={size} className="hero" aria-labelledby="title">
      <div ref={stage} className="hero-stage">
        <canvas ref={canvas} aria-hidden="true" className="hero-canvas" />
        <div className="hero-frame">
          <div ref={words} className="hero-words">{children}</div>
          <div ref={says} className="hero-says" aria-hidden="true">{SAYS.map((s) => <p key={s}>{s}</p>)}</div>
          <div className="hero-place"><div ref={sheet} className="hero-sheet">{ground}</div></div>
          {/* Loaded only where the still picture is the one on show. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hero-house.svg" alt="The finished house with its roof, fence and gate" width={600} height={560} loading="lazy" className="hero-still" />
        </div>
      </div>
    </section>
  );
}
