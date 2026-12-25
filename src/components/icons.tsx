/** One small icon set, all the same line weight. */
const P = {
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", plus: "M12 5v14M5 12h14", minus: "M5 12h14", fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  tick: "M5 12.5l4.5 4.5L19 7.5", warn: "M12 4l9 16H3zM12 10v4.5M12 17v.6", fail: "M6 6l12 12M18 6L6 18", file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1", save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6", link: "M10 14a4 4 0 005.7 0l3-3A4 4 0 0013 5.3l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1",
  more: "M5 12h.1M12 12h.1M19 12h.1", close: "M6 6l12 12M18 6L6 18", down: "M6 9l6 6 6-6", up: "M6 15l6-6 6 6", table: "M4 5h16v14H4zM4 10h16M10 5v14", phone: "M7 3h10v18H7zM11 18h2",
  sofa: "M5 11V7a2 2 0 012-2h10a2 2 0 012 2v4M3 12.5a2 2 0 014 0V14h10v-1.5a2 2 0 014 0V18H3zM5.5 18v2M18.5 18v2",
  walls: "M4 4h16v16H4zM12 4v4M12 16v4M8 12h8M10 9.5L7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5", undo: "M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3",
  mail: "M3 6h18v12H3zM3.5 6.5L12 13l8.5-6.5",
  chat: "M4 20l1.3-4A8 8 0 1112 20a8 8 0 01-4-1zM9 9.5c0 3 2.5 5.5 5.5 5.5", folder: "M3 6h6l2 2h10v11H3z", bin: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13", roof: "M3 12l9-7 9 7M6 10v9h12v-9",
} as const;
export type IconName = keyof typeof P;
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d={P[name]} /></svg>
);
/** The mark: a corner of wall with a door swinging open. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0"><path d="M8 25H3V3h22v5M25 27V22" fill="none" stroke="currentColor" strokeWidth="4" /><path d="M25 8v14H11" fill="none" stroke="var(--act)" strokeWidth="1.8" /><path d="M11 22A14 14 0 0125 8" fill="none" stroke="var(--act)" strokeWidth="1.8" /></svg>
);
