/** Button looks, shared by links and buttons. Kept free of client code so pages can use it at build time. */
const LOOK = {
  main: "bg-act text-on-act hover:bg-act-lift disabled:bg-hover disabled:text-muted",
  plain: "bg-raised text-fg shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-hover disabled:text-muted disabled:shadow-[inset_0_0_0_1px_var(--hairline)]",
  quiet: "bg-transparent text-fg hover:bg-hover disabled:text-muted",
};
export type Look = keyof typeof LOOK;
export const buttonClass = (look: Look = "plain", extra = "") => `press inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold leading-tight no-underline ${LOOK[look]} ${extra}`;
