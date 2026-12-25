import { expect, test, type Page } from "@playwright/test";

// The service worker would answer for lost files, and these tests are about a first visit.
test.use({ serviceWorkers: "block" });
const CODE = "4_60x120ft_b_0_lagos_d4_3_2_5", FORM = "/design/";
/** Lose our script files: the first `times` requests for one of them, or all of them for ever. */
const lose = async (page: Page, times = Infinity) => {
  let left = times, name = "", loads = 0;
  page.on("request", (r) => { if (r.isNavigationRequest()) loads++; });
  await page.route(/_next\/static\/.*\.js/, (r) => { name ||= r.request().url(); if (r.request().url() === name && left > 0) { left--; return r.abort(); } return r.continue(); });
  return { loads: () => loads, heal: () => { left = 0; } };
};
const help = (page: Page) => page.getByRole("alert").filter({ hasText: "has not finished loading" });

test("a lost file fixes itself, on the form and on a plan someone sent", async ({ page }) => {
  const net = await lose(page, 1);
  await page.goto(`/design/#plan=${CODE}`);
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  expect(net.loads()).toBe(2);
  await expect(help(page)).toHaveCount(0);
});

test("when it keeps failing, the page stops trying, says so, and the button works", async ({ page }) => {
  const net = await lose(page);
  await page.goto(FORM);
  await expect(help(page)).toBeVisible({ timeout: 12_000 });
  expect(net.loads()).toBe(3);
  await page.waitForTimeout(3500);
  expect(net.loads(), "no endless reloading").toBe(3);
  const button = page.getByRole("button", { name: "Try again" });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  net.heal();
  await button.click();
  await expect(page.getByRole("radio", { name: /60 x 120 ft/ })).toBeEnabled();
  await expect(help(page)).toHaveCount(0);
});

test("a page that works is never reloaded or interrupted", async ({ page }) => {
  await page.clock.install();
  let loads = 0; page.on("request", (r) => { if (r.isNavigationRequest()) loads++; });
  await page.goto(FORM);
  await expect(page.getByRole("radio", { name: /60 x 120 ft/ })).toBeEnabled();
  await page.clock.runFor(20_000);
  await expect(help(page)).toHaveCount(0);
  // A file lost later, such as the 3D part, has its own message and must not throw away what was typed.
  await page.evaluate(() => new Promise<void>((done) => { const s = document.createElement("script"); s.src = "/nothing.js"; s.onerror = () => done(); document.head.append(s); }));
  await page.clock.runFor(5000);
  expect(loads).toBe(1);
});
