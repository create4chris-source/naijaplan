import type { Brief } from "@/engine/model";
import { effectiveRules } from "@/rules";
import { compass, plotText } from "@/lib/words";

const deg = { top: 0, right: 90, bottom: 180, left: 270 };
export const frontOf = (b: Brief) => (deg[b.roadSide] - b.north + 360) % 360;
export function zoneOf(b: Brief) {
  const { setbacks: s } = effectiveRules(b);
  return { s, w: b.plot.width - s.left - s.right, h: b.plot.depth - s.front - s.rear };
}

/** The plot as it sits on the survey plan, to scale, with the part you may build on. */
export function PlotSketch({ brief: b, className = "" }: { brief: Brief; className?: string }) {
  const { s, w, h } = zoneOf(b), W = b.plot.width, D = b.plot.depth;
  const turned = b.roadSide === "left" || b.roadSide === "right";
  const [pw, ph] = turned ? [D, W] : [W, D];
  const max = Math.max(pw, ph), k = 200 / max, vw = 290, vh = Math.max(ph * k + 84, 170);
  const cx = vw / 2, cy = vh / 2, rot = { bottom: 0, left: 90, top: 180, right: 270 }[b.roadSide];
  const ok = w > 0 && h > 0;
  // Middle of the building area on the page, once the plot is turned to match the survey plan.
  const ox = ((s.left - s.right) / 2) * k, oy = ((s.rear - s.front) / 2) * k, r = (rot * Math.PI) / 180;
  const mx = cx + ox * Math.cos(r) - oy * Math.sin(r), my = cy + ox * Math.sin(r) + oy * Math.cos(r);
  const n = ((b.north * Math.PI) / 180), nx = vw - 24, ny = 26;
  return (
    <svg viewBox={`0 0 ${vw} ${vh}`} className={className} role="img" aria-label={`Plot ${plotText(b)}, road on the ${b.roadSide} of the survey plan. ${ok ? `Building area ${w.toFixed(2)} by ${h.toFixed(2)} metres.` : "No building area is left."}`} fontFamily="var(--font-sans)">
      <g transform={`translate(${cx} ${cy}) rotate(${rot}) scale(${k})`}>
        <rect x={-W / 2 - 1.5} y={D / 2 + 0.4} width={W + 3} height={12 / k} fill="#c6cfc8" />
        <rect x={-W / 2} y={-D / 2} width={W} height={D} fill="#fff" stroke="#17231f" strokeWidth={2.2 / k} />
        {ok && <rect x={-W / 2 + s.left} y={-D / 2 + s.rear} width={w} height={h} fill="#dfebe2" stroke="#a5341d" strokeWidth={1.3 / k} strokeDasharray={`${6 / k} ${3.5 / k}`} />}
      </g>
      <g fontSize="13" fontWeight="600" textAnchor="middle" fill="#17231f" stroke="#fff" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">
        {ok ? <><text x={mx} y={my - 3}>{(turned ? h : w).toFixed(2)} x</text><text x={mx} y={my + 13}>{(turned ? w : h).toFixed(2)} m</text></> : <text x={cx} y={cy + 4}>No room to build</text>}
      </g>
      <text {...{ bottom: { x: cx, y: cy + ph * k / 2 + 28 }, top: { x: cx, y: cy - ph * k / 2 - 19 }, left: { x: cx - pw * k / 2 - 19, y: cy + 4, textAnchor: "end" }, right: { x: cx + pw * k / 2 + 19, y: cy + 4, textAnchor: "start" } }[b.roadSide]} textAnchor={turned ? (b.roadSide === "left" ? "end" : "start") : "middle"} fontSize="12" fontWeight="600" fill="#4b5952">Road</text>
      {b.northKnown && (
        <g transform={`translate(${nx} ${ny})`}>
          <circle r="13" fill="#fff" stroke="#17231f" />
          <g transform={`rotate(${(n * 180) / Math.PI})`}><path d="M0-13L6 8 0 4z" fill="#17231f" /><path d="M0-13L-6 8 0 4z" fill="#fff" stroke="#17231f" /></g>
          <text x={Math.sin(n) * 20} y={-Math.cos(n) * 20 + 4} fontSize="11" fontWeight="600" textAnchor="middle" fill="#17231f">N</text>
        </g>
      )}
    </svg>
  );
}

export const zoneLine = (b: Brief) => { const { w, h } = zoneOf(b); return w > 0 && h > 0 ? `Dashed line: where the house can go, ${w.toFixed(2)} x ${h.toFixed(2)} m.` : "The setbacks use up the whole plot."; };
export const facingLine = (b: Brief) => (b.northKnown ? `The front of the house will face ${compass(frontOf(b))}.` : "Without north we cannot judge sun and breeze.");
