/** One small icon set: 1.6 px strokes with square ends, like a drawing pen. */
const P = {
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", plus: "M12 5v14M5 12h14", minus: "M5 12h14", fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  tick: "M5 12.5l4.5 4.5L19 7.5", warn: "M12 4l9 16H3zM12 10v4.5M12 17v.6", fail: "M6 6l12 12M18 6L6 18", file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1", save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6", link: "M10 14a4 4 0 005.7 0l3-3A4 4 0 0013 5.3l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1",
  chat: "M4 20l1.3-4A8 8 0 1112 20a8 8 0 01-4-1zM9 9.5c0 3 2.5 5.5 5.5 5.5", folder: "M3 6h6l2 2h10v11H3z", bin: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13", roof: "M3 12l9-7 9 7M6 10v9h12v-9",
} as const;
export type IconName = keyof typeof P;
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" className="shrink-0"><path d={P[name]} /></svg>
);
/** The mark: a corner of wall with a door swinging open. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0"><path d="M3 25V3h22v5" fill="none" stroke="currentColor" strokeWidth="4" /><path d="M3 25h5M25 25V22" stroke="currentColor" strokeWidth="4" /><path d="M25 8v14H11" fill="none" stroke="#a5341d" strokeWidth="1.6" /><path d="M11 22A14 14 0 0125 8" fill="none" stroke="#a5341d" strokeWidth="1.6" /></svg>
);
