/** Chooses the scrolling hero or the still picture. The page also runs this as text before the first paint, so it must not use anything from outside. */
export function decide() {
  const h = document.documentElement, n = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }, less = (v: number | undefined) => v !== undefined && v <= 2;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || n.connection?.saveData || less(n.deviceMemory) || less(n.hardwareConcurrency)) return;
  h.dataset.hero = "live";
  // If the rest of the code never arrives, go back to the still picture.
  setTimeout(() => { if (!h.dataset.heroReady && scrollY < 9) delete h.dataset.hero; }, 9000);
}
