import type { Brief } from "@/engine/model";
import { asSetbacks, groundOf } from "@/engine/plot";
import { effectiveRules } from "@/rules";
import { compass, plotText } from "@/lib/words";
import { drawing, light } from "@/theme/colours";

const deg = { top: 0, right: 90, bottom: 180, left: 270 };
export const frontOf = (b: Brief) => (deg[b.roadSide] - b.north + 360) % 360;
/** Where the house can go. On land with slanted sides that is the largest part with square corners. `land` is null when four sides were typed that cannot meet. */
export function zoneOf(b: Brief) {
  const { setbacks } = effectiveRules(b), ground = groundOf(b, setbacks);
  if (b.plot.kind === "rect" || !ground) return { s: setbacks, w: ground ? b.plot.width - setbacks.left - setbacks.right : 0, h: ground ? b.plot.depth - setbacks.front - setbacks.rear : 0, land: ground?.plot ?? null };
  const z = ground.zones[0]!;
  return { s: asSetbacks(z, ground.plot), w: z.w, h: z.h, land: ground.plot };
}

/** The plot as it sits on the survey plan, to scale, with the part you may build on. "bare" leaves the sizes to the text beside it, "mini" is only the shape. */
export function PlotSketch({ brief: b, className = "", as = "full" }: { brief: Brief; className?: string; as?: "full" | "bare" | "mini" }) {
  const { s, w, h, land } = zoneOf(b), W = land?.width ?? b.plot.width, D = land?.depth ?? b.plot.depth;
  const turned = b.roadSide === "left" || b.roadSide === "right";
  const [pw, ph] = turned ? [D, W] : [W, D];
  const max = Math.max(pw, ph), k = (as === "full" ? 200 : as === "bare" ? 132 : 40) / max, vw = as === "full" ? 290 : as === "bare" ? 176 : 48, vh = as === "full" ? Math.max(ph * k + 84, 170) : as === "bare" ? 188 : 48;
  const cx = vw / 2, cy = vh / 2, rot = { bottom: 0, left: 90, top: 180, right: 270 }[b.roadSide];
  const ok = w > 0 && h > 0;
  // Middle of the building area on the page, once the plot is turned to match the survey plan.
  const ox = ((s.left - s.right) / 2) * k, oy = ((s.rear - s.front) / 2) * k, r = (rot * Math.PI) / 180;
  const mx = cx + ox * Math.cos(r) - oy * Math.sin(r), my = cy + ox * Math.sin(r) + oy * Math.cos(r);
  const n = ((b.north * Math.PI) / 180), nx = vw - (as === "full" ? 24 : 18), ny = 26;
  return (
    <svg viewBox={`0 0 ${vw} ${vh}`} className={className} role="img" aria-hidden={as === "mini" || undefined} aria-label={`Plot ${plotText(b)}, road on the ${b.roadSide} of the survey plan. ${ok ? `Building area ${w.toFixed(2)} by ${h.toFixed(2)} metres.` : "No building area is left."}`} fontFamily="var(--font-sans)">
      <g transform={`translate(${cx} ${cy}) rotate(${rot}) scale(${k})`}>
        <rect x={-W / 2 - 1.5} y={D / 2 + 0.4} width={W + 3} height={(as === "mini" ? 4 : 12) / k} fill={drawing.gatehouse} />
        {land?.kind === "quad" ? <polygon points={land.corners.map((c) => `${c.x - W / 2},${D / 2 - c.y}`).join(" ")} fill={light.white} stroke={light.ink} strokeWidth={(as === "mini" ? 1.5 : 2.2) / k} />
          : <rect x={-W / 2} y={-D / 2} width={W} height={D} fill={light.white} stroke={light.ink} strokeWidth={(as === "mini" ? 1.5 : 2.2) / k} strokeDasharray={land ? undefined : `${6 / k} ${5 / k}`} />}
        {ok && <rect x={-W / 2 + s.left} y={-D / 2 + s.rear} width={w} height={h} fill={drawing.wet} stroke={light.copperDeep} strokeWidth={(as === "mini" ? 1 : 1.5) / k} strokeDasharray={as === "mini" ? undefined : `${6 / k} ${3.5 / k}`} />}
      </g>
      {as === "full" && <g fontSize="13" fontWeight="600" textAnchor="middle" fill={light.ink} stroke={light.white} strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">
        {ok ? <><text x={mx} y={my - 3}>{(turned ? h : w).toFixed(2)} x</text><text x={mx} y={my + 13}>{(turned ? w : h).toFixed(2)} m</text></> : <text x={cx} y={cy + 4}>{land ? "No room to build" : "Sides do not meet"}</text>}
      </g>}
      {as !== "mini" && <text {...{ bottom: { x: cx, y: cy + ph * k / 2 + 28 }, top: { x: cx, y: cy - ph * k / 2 - 19 }, left: { x: cx - pw * k / 2 - 19, y: cy + 4, textAnchor: "end" }, right: { x: cx + pw * k / 2 + 19, y: cy + 4, textAnchor: "start" } }[b.roadSide]} textAnchor={turned ? (b.roadSide === "left" ? "end" : "start") : "middle"} fontSize="12" fontWeight="600" fill={light.slate}>Road</text>}
      {b.northKnown && as !== "mini" && (
        <g transform={`translate(${nx} ${ny})`}>
          <circle r="13" fill={light.white} stroke={light.ink} />
          <g transform={`rotate(${(n * 180) / Math.PI})`}><path d="M0-13L6 8 0 4z" fill={light.ink} /><path d="M0-13L-6 8 0 4z" fill={light.white} stroke={light.ink} /></g>
          <text x={Math.sin(n) * 20} y={-Math.cos(n) * 20 + 4} fontSize="11" fontWeight="600" textAnchor="middle" fill={light.ink}>N</text>
        </g>
      )}
    </svg>
  );
}

export const zoneLine = (b: Brief) => { const { w, h, land } = zoneOf(b); return !land ? "These four sides do not meet." : w > 0 && h > 0 ? `Dashed line: where the house can go, ${w.toFixed(2)} x ${h.toFixed(2)} m.` : "The setbacks use up the whole plot."; };
export const facingLine = (b: Brief) => (b.northKnown ? `The front of the house will face ${compass(frontOf(b))}.` : "Without north we cannot judge sun and breeze.");
