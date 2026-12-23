/** Button looks, shared by links and buttons. Kept free of client code so pages can use it at build time. */
const LOOK = {
  main: "bg-oxide text-white border-oxide hover:bg-oxide-deep hover:border-oxide-deep disabled:bg-soft disabled:border-soft",
  plain: "bg-sheet text-ink border-ink hover:bg-trace-deep disabled:text-soft disabled:border-rule",
  quiet: "bg-transparent text-ink border-transparent hover:bg-trace-deep disabled:text-soft",
  green: "bg-roof text-white border-roof hover:bg-ink hover:border-ink",
};
export type Look = keyof typeof LOOK;
export const buttonClass = (look: Look = "plain", extra = "") => `press inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border-[1.5px] px-4 text-base font-semibold leading-tight no-underline ${LOOK[look]} ${extra}`;
