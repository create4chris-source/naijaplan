/** Layout at window sizes and text sizes the other tests do not use. Numbers are from Google's Material 3 (48 px to tap, two panes from 840) and Apple's guide (44 pt to tap, text at 200%). */
import { expect, test, type Page } from "@playwright/test";

const PLAN = "4_50x100ft_b_0_lagos_d4_2_2_5", OPEN = `/design/#plan=${PLAN}&o=`;
const SHOP = "4_50x100ft_b_0_lagos_d4_2_2_cn9";
const TABS = ["Plan", "3D", "Checks", "Rooms", "Cost"];
test.skip(({ viewport }) => viewport?.width !== 1280, "Sets its own window sizes, so once is enough.");

/** What is off the screen, or too big for the box it sits in. */
const wrong = (page: Page) => page.evaluate(() => {
  const W = document.documentElement.clientWidth, out: string[] = [], name = (e: Element) => `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") ?? (e as HTMLElement).innerText ?? "").trim().slice(0, 30)}"`;
  if (document.documentElement.scrollWidth > W) out.push(`page is ${document.documentElement.scrollWidth} wide`);
  const root = document.querySelector("dialog[open]") ?? document;
  for (const e of root.querySelectorAll<HTMLElement>("a, button, summary, label, select, input, h1, h2, h3, p, dt, dd")) {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || !e.checkVisibility({ visibilityProperty: true }) || e.closest(".sr-only, .hero, svg")) continue;
    const slides = e.closest(".swipe, [data-slides]");
    if (!slides && (r.right > W + 1 || r.left < -1)) out.push(`${name(e)} is off the screen`);
    if (e.matches("h1, h1 + p") && e.scrollWidth > e.clientWidth + 1) out.push(`${name(e)} is cut short`);
    if (e.matches("h1, h2, h3")) for (const n of e.childNodes) for (const m of n.nodeType === 3 ? n.textContent!.matchAll(/\w+/g) : []) {
      const range = document.createRange(); range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      if (new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size > 1) out.push(`${name(e)} splits the word "${m[0]}"`);
    }
    if (!e.matches("a, button, summary, label, [role=tab]") || getComputedStyle(e).display === "inline") continue;
    const text = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) {
      const t = text.currentNode, p = t.parentElement!;
      if (!t.textContent!.trim() || p.closest(".sr-only") || getComputedStyle(p).clipPath !== "none" || p.closest("svg")) continue;
      const range = document.createRange(); range.selectNodeContents(t);
      const q = range.getBoundingClientRect();
      if (q.width > 2 && getComputedStyle(p).textOverflow !== "ellipsis" && (q.right > r.right + 1.5 || q.left < r.left - 1.5 || q.bottom > r.bottom + 1.5)) out.push(`the words of ${name(e)} spill out`);
    }
  }
  return [...new Set(out)];
});

const small = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const e of (document.querySelector("dialog[open]") ?? document).querySelectorAll<HTMLElement>("a, button, summary, select, input")) {
    const box = e.matches("input[type=radio], input[type=checkbox], input[type=file]") ? e.closest("label") ?? e : e, r = box.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || !box.checkVisibility({ visibilityProperty: true }) || e.getAttribute("href") === "#main") continue;
    if (r.height < 47.5 || r.width < 47.5) out.push(`"${(e.getAttribute("aria-label") ?? box.innerText).trim().slice(0, 30)}" ${Math.round(r.width)} x ${Math.round(r.height)}`);
  }
  return [...new Set(out)];
});

/** Every screen, one after the other. */
async function tour(page: Page, look: (screen: string) => Promise<void>) {
  for (const path of ["/", "/saved/", "/rules/", "/prices/"]) { await page.goto(path); await expect(page.locator("h1").first()).toBeVisible(); await look(path); }
  await page.goto("/design/");
  for (const [i, next] of [["your land", /^Next: your house/], ["your house", /^Next: extras/], ["extras", null]] as const) {
    if (i === "your land") await page.getByRole("radio", { name: /Another size/ }).check({ force: true });
    await expect(page.locator(".first-form, form").first()).toBeVisible();
    await look(i);
    if (i === "your land") {
      await page.getByRole("radio", { name: /sides differ/ }).check({ force: true });
      await page.getByRole("radio", { name: "Neither" }).check({ force: true });
      await look("uneven land");
      await page.locator("#plot-x").fill("160");
      await expect(page.getByText("These four sides cannot meet")).toBeVisible();
      await look("sides that cannot meet");
      await page.locator("#plot-x").fill("112");
    }
    if (i === "your house") { await page.getByRole("radio", { name: /Two flats/ }).check({ force: true }); await look("two flats"); await page.getByRole("radio", { name: /Self-contain/ }).check({ force: true }); await look("self-contain rooms"); await page.getByRole("radio", { name: /Duplex/ }).check({ force: true }); }
    if (i === "extras") { await page.getByRole("checkbox", { name: "Shop in front" }).check({ force: true }); await look("a shop"); }
    if (next) await page.getByRole("button", { name: next }).click();
  }
  await page.goto(`/design/#plan=${PLAN}`);
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  await look("results");
  await page.getByRole("button", { name: "Compare" }).click();
  await look("compare");
  await page.goto("/design/#plan=4_25x100ft_b_n_lagos_d3_1_1_5");
  await expect(page.getByRole("heading", { name: /too narrow/ })).toBeVisible();
  await look("no plan");
  await page.goto("/design/#plan=4_50x100ft_b_0_lagos_f3_1_4_5");
  await page.getByRole("link", { name: "Open plan 1" }).click();
  for (const t of ["Plan", "Checks", "Rooms"]) { await page.getByRole("tab", { name: t, exact: true }).click(); await look(`flats ${t}`); }
  await page.goto("/design/#plan=4_60x120ft_b_0_ekiti_s5_0_2_6bk");
  await page.getByRole("link", { name: "Open plan 1" }).click();
  for (const t of ["Plan", "Checks", "Rooms", "Cost"]) { await page.getByRole("tab", { name: t, exact: true }).click(); await look(`self-contain rooms ${t}`); }
  await page.goto(`/design/#plan=${SHOP}`);
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  await look("results with a shop");
  await page.getByRole("link", { name: "Open plan 1" }).click();
  for (const t of ["Shop", "Site"]) { await page.getByRole("button", { name: t, exact: true }).click(); await look(`drawing: ${t}`); expect(await page.getByRole("button", { name: t, exact: true }).evaluate((e) => { const r = e.getBoundingClientRect(), g = e.parentElement!.getBoundingClientRect(); return r.left >= g.left - 1 && r.right <= g.right + 1; }), `${t} is in view`).toBe(true); }
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  await look("shop checks");
  await page.goto(`/design/#plan=${PLAN}`);
  await page.getByRole("link", { name: "Open plan 1" }).click();
  for (const t of TABS) { await page.getByRole("tab", { name: t, exact: true }).click(); await look(t); }
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Change this plan" }).click();
  const editor = page.getByRole("dialog");
  for (const m of ["Walls", "Doors", "Type"]) {
    await editor.getByRole("button", { name: m, exact: true }).click();
    await look(`editor, ${m}`);
    expect((await editor.locator("[data-zoom]").boundingBox())!.height, `drawing in the editor, ${m}`).toBeGreaterThan(110);
  }
  await editor.getByRole("button", { name: "Done" }).click();
}

for (const [text, width] of [[20, 360], [24, 360], [24, 390], [32, 360], [32, 390], [16, 320]] as const) test(`everything fits with text at ${(text / 16) * 100}% on a ${width} px phone`, async ({ playwright, baseURL }) => {
  const browser = await playwright.chromium.launch({ args: [`--blink-settings=defaultFontSize=${text}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 800 }, hasTouch: true, reducedMotion: "reduce" });
    const found: Record<string, string[]> = {};
    await tour(page, async (s) => { const w = await wrong(page); if (w.length) found[s] = w; });
    expect(found).toEqual({});
    // The tab you open slides into view, even when all five do not fit.
    await page.getByRole("tab", { name: "Cost" }).click();
    await expect.poll(() => page.getByRole("tab", { name: "Cost" }).evaluate((e) => e.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
    for (const name of ["Download PDF", "Share on WhatsApp", "More ways to save or send"]) await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  } finally { await browser.close(); }
});

// The card about offline use grows a moment after loading, when the app is saved. The tour above looks before that.
for (const width of [320, 360, 390, 1280]) test(`the landing page fits with text at 200% on ${width} px, also after the app is saved`, async ({ playwright, baseURL }) => {
  const browser = await playwright.chromium.launch({ args: ["--blink-settings=defaultFontSize=32"] });
  try {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 800 }, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Save 3D too" })).toBeVisible();
    expect(await wrong(page)).toEqual([]);
  } finally { await browser.close(); }
});

test("the landing page does not scroll sideways when only its text is doubled", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Save 3D too" })).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  for (const width of [320, 360, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBe(0);
  }
});

for (const [width, height] of [[360, 740], [600, 960], [768, 1024], [840, 1100], [1023, 768], [740, 360], [844, 390], [568, 320], [1280, 860]] as const) test(`${width} x ${height}: everything fits and is big enough to tap`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const found: Record<string, string[]> = {};
  await tour(page, async (s) => {
    const w = [...await wrong(page), ...await small(page)];
    // No button is stretched across a tablet. Rows of a list may be wide, a filled button may not.
    if (width >= 600) w.push(...await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button.bg-act, select")].filter((e) => e.getBoundingClientRect().width > 460).map((e) => `${e.innerText.slice(0, 20)} is ${Math.round(e.getBoundingClientRect().width)} wide`)));
    if (w.length) found[s] = w;
  });
  expect(found).toEqual({});
});

test("the plan and its buttons sit side by side from 840 px, and on a phone held sideways", async ({ page }) => {
  for (const [width, height, two] of [[839, 1100, false], [840, 1100, true], [1024, 768, true], [740, 360, true], [844, 390, true], [568, 320, false], [390, 844, false]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("about:blank");
    await page.goto(`${OPEN}spine`);
    await expect(page.getByRole("tab", { name: "Plan", exact: true })).toBeVisible();
    const panel = (await page.locator("#panel").boundingBox())!, pdf = (await page.getByRole("button", { name: "Download PDF" }).boundingBox())!;
    expect(pdf.x >= panel.x + panel.width, `${width} x ${height}`).toBe(two);
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeInViewport({ ratio: 1 });
  }
});

test("a phone held sideways shows most of the drawing at once", async ({ page }) => {
  for (const [width, height] of [[844, 390], [740, 360]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("about:blank");
    await page.goto(`${OPEN}spine`);
    const svg = page.locator("#panel svg").first();
    await expect(svg).toBeVisible();
    const box = (await page.locator("#panel [data-zoom]").boundingBox())!;
    expect((height - box.y) / box.height, `${width} x ${height}`).toBeGreaterThan(0.75);
    expect(box.height).toBeLessThan(height);
  }
});

test("a tablet shows two whole plans, and the counter follows them", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/design/#plan=4_50x100ft_b_0_lagos_b3_1_2_5");
  for (const n of [1, 2]) await expect(page.getByRole("link", { name: `Open plan ${n}` })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("1 of 3")).toBeVisible();
  for (const n of [2, 3]) { await page.getByRole("button", { name: "Next plan" }).click(); await expect(page.getByText(`${n} of 3`)).toBeVisible(); await expect(page.getByRole("link", { name: `Open plan ${n}` })).toBeInViewport({ ratio: 1 }); }
  await expect(page.getByRole("button", { name: "Next plan" })).toBeDisabled();
  for (const n of [2, 1]) { await page.getByRole("button", { name: "Previous plan" }).click(); await expect(page.getByText(`${n} of 3`)).toBeVisible(); }
});
