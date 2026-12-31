import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { EMAIL, MAKER } from "../../src/lib/contact";

const CODE = "4_60x120ft_b_0_lagos_d4_3_2_5";
let errors: string[] = [];
test.beforeEach(({ page }) => { errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); });
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scroll").toBeLessThanOrEqual(0);
});
const disclaimer = (p: Page) => p.getByText("Concept design only. Not for construction or approval. Must be reviewed and prepared by a registered architect and structural engineer.").first();
const more = (p: Page) => p.getByRole("button", { name: "More ways to save or send" }).click();
const openPlan = async (page: Page, n = 1) => { await page.goto(`/design/#plan=${CODE}`); await page.getByRole("link", { name: `Open plan ${n}` }).click(); await expect(page.getByRole("tab", { name: "Plan", exact: true })).toBeVisible(); };

test("from the landing page to a plan, a PDF and back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Draw the house your plot can take");
  await page.getByRole("link", { name: /60 x 120 ft/ }).click();
  await expect(page.getByRole("radio", { name: /60 x 120 ft/ })).toBeChecked();
  await expect(page.getByText("12.29 x 27.58 m").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /checked this against my survey plan/ }).check({ force: true });
  await page.getByLabel("Where does the north arrow point?").selectOption("0");
  await expect(page.getByText("The front of the house will face south.")).toBeVisible();
  await page.getByRole("button", { name: "Next: your house" }).click();
  await page.getByRole("radio", { name: /Duplex/ }).check({ force: true });
  await page.getByRole("group", { name: /^Bedrooms/ }).getByRole("radio", { name: "4" }).check({ force: true });
  await page.getByRole("button", { name: "Next: extras" }).click();
  await page.getByRole("checkbox", { name: /Boys' quarters/ }).check({ force: true });
  await expect(page.getByRole("checkbox", { name: /Boys' quarters/ })).toBeChecked();
  const t = Date.now();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await expect(page.getByRole("heading", { name: "Three plans that fit your land" })).toBeVisible();
  expect(Date.now() - t, "first plans within 5 seconds").toBeLessThan(5000);
  await expect(page.getByRole("link", { name: /Open plan/ })).toHaveCount(3);
  await expect(disclaimer(page)).toBeVisible();

  await page.getByRole("link", { name: "Open plan 2" }).click();
  await expect(disclaimer(page)).toBeVisible();
  for (const f of ["First floor", "BQ", "Site", "Ground floor"]) { await page.getByRole("button", { name: f, exact: true }).click(); await expect(page.getByRole("button", { name: f, exact: true })).toHaveAttribute("aria-pressed", "true"); }
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByRole("heading", { name: "Front setback" })).toBeVisible();
  await page.getByRole("tab", { name: "Rooms" }).click();
  await expect(page.getByRole("rowheader", { name: /^Master bedroom/ }).first()).toBeVisible();

  await page.getByLabel("Project name").fill("Mama Ngozi's house");
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(pdf.suggestedFilename()).toBe("mama-ngozi-s-house.pdf");
  const bytes = readFileSync(await pdf.path());
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(10_000);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Three plans that fit your land" })).toBeVisible();
});

test("the project file and saved plans reopen", async ({ page }) => {
  await openPlan(page);
  await page.getByLabel("Project name").fill("Plot 7");
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await more(page);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Project file" }).click()]);
  expect(file.suggestedFilename()).toBe("plot-7.naijaplan.json");
  const path = await file.path();
  await page.getByRole("button", { name: "Save here" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByRole("link", { name: /Plot 7/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Delete Plot 7" }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: /Plot 7/ })).toBeVisible();
  await page.getByRole("button", { name: "Delete Plot 7" }).click();
  await page.getByLabel("Project file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: readFileSync(path) });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByLabel("Project name")).toHaveValue("Plot 7");
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByLabel("Project file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{\"hello\":1}") });
  await expect(page.getByText("We could not open that file")).toBeVisible();
});

test("a copied link and a WhatsApp message rebuild the same plan", async ({ page, context }) => {
  await openPlan(page, 3);
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await more(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied.")).toBeVisible();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  await context.route(/wa\.me|whatsapp/, (r) => r.fulfill({ body: "ok" }));
  const [wa] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Share on WhatsApp" }).click()]);
  expect(decodeURIComponent(wa.url())).toContain(url);
  expect(decodeURIComponent(wa.url())).toContain("Not for construction or approval");
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);
  const drawing = (p: Page) => p.locator("#panel svg").first().evaluate((e) => e.innerHTML);
  expect(await drawing(other)).toBe(await drawing(page));
});

test("the 3D view opens, hides the roof and shows one floor", async ({ page }) => {
  await openPlan(page);
  await page.getByRole("tab", { name: "3D" }).click();
  const canvas = page.locator("[data-testid=viewer3d] canvas");
  await expect(canvas).toBeVisible();
  const shot = async () => { await page.waitForTimeout(900); return canvas.screenshot(); };
  const roof = await shot();
  await page.getByRole("button", { name: "Roof off" }).click();
  const open = await shot();
  await page.getByRole("button", { name: "Ground floor" }).click();
  const ground = await shot();
  expect(roof.equals(open)).toBe(false);
  expect(open.equals(ground)).toBe(false);
  await expect(disclaimer(page)).toBeVisible();
});

test("furniture can be hidden on the plan and in 3D, and the rooms say what fits", async ({ page }) => {
  await openPlan(page);
  const button = page.getByRole("button", { name: "Show furniture" }), drawn = () => page.locator("#panel svg").first().evaluate((e) => e.innerHTML.length);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const full = await drawn();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await drawn()).toBeLessThan(full);
  await page.getByRole("button", { name: "Site", exact: true }).click();
  await expect(button).toHaveCount(0);
  await page.getByRole("tab", { name: "Rooms" }).click();
  await expect(page.getByRole("rowheader", { name: /^Master bedroom/ }).first().getByText(/6 x 6\sft bed/)).toBeVisible();
  await page.getByRole("tab", { name: "3D" }).click();
  await expect(button).toHaveCount(0);
  await page.getByRole("button", { name: "Roof off" }).click();
  const canvas = page.locator("[data-testid=viewer3d] canvas"), shot = async () => { await page.waitForTimeout(900); return canvas.screenshot(); };
  await expect(canvas).toBeVisible();
  const empty = await shot();
  await button.click();
  expect(empty.equals(await shot())).toBe(false);
});

test.describe("before the app is saved on the device", () => {
  test.use({ serviceWorkers: "block" });
  test("a dropped connection while opening 3D can be retried", async ({ page }) => {
    await openPlan(page);
    await page.route(/\/_next\/static\/chunks\//, (r) => r.abort());
    await page.getByRole("tab", { name: "3D" }).click();
    await expect(page.getByText("The 3D view did not finish downloading.")).toBeVisible();
    await page.unroute(/\/_next\/static\/chunks\//);
    errors = [];
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("[data-testid=viewer3d] canvas")).toBeVisible();
  });
});

test("without WebGL the 3D tab falls back to the 2D plan", async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) { return t.startsWith("webgl") ? null : (g as (...x: unknown[]) => unknown).call(this, t, ...a); } as typeof g; });
  await openPlan(page);
  await page.getByRole("tab", { name: "3D" }).click();
  await expect(page.getByText("3D does not work on this device")).toBeVisible();
  await expect(page.getByRole("group", { name: /Ground floor: / })).toBeVisible();
});

test("zoom works by button, keyboard and double tap", async ({ page, hasTouch }) => {
  await openPlan(page);
  const view = page.getByRole("group", { name: /Ground floor: / }), zoom = async () => Number(await view.getAttribute("data-zoom"));
  expect(await zoom()).toBeCloseTo(1, 1);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(zoom).toBeCloseTo(1.6, 1);
  await page.getByRole("button", { name: "Fit the whole drawing" }).click();
  await expect.poll(zoom).toBeCloseTo(1, 1);
  await view.focus(); await page.keyboard.press("+"); await page.keyboard.press("ArrowRight");
  expect(await zoom()).toBeCloseTo(1.4, 1);
  await page.keyboard.press("0");
  if (hasTouch) { await view.tap(); await view.tap(); } else await view.dblclick();
  await expect.poll(zoom).toBeGreaterThan(2);
});

test("walls move by a tap or an exact size, and the change travels in the link, the file and the saved plan", async ({ page, hasTouch }) => {
  await openPlan(page);
  await page.getByRole("button", { name: /^Change this plan/ }).click();
  const bench = page.getByRole("dialog", { name: "Change this plan" }), room = bench.getByLabel("Room", { exact: true }), size = bench.getByRole("textbox"), undo = bench.getByRole("button", { name: "Undo" });
  await expect(undo).toBeDisabled();
  await room.selectOption({ label: "Kitchen, 4.01 x 3.05 m" });
  await expect(bench.getByRole("radio", { name: /Back wall/ })).toBeChecked();
  await bench.getByRole("button", { name: "Make the depth larger" }).click();
  await expect(size).toHaveValue("3.15");
  await expect(bench.getByRole("status")).toHaveText(/^Store is now 4\.01\sx\s1\.41\sm\.$/);
  await expect(room.locator("option:checked")).toHaveText("Kitchen, 4.01 x 3.15 m");
  // Too far: it stops where it must and says why.
  await size.fill("20 ft"); await size.press("Enter");
  await expect(size).toHaveValue("3.45");
  await expect(bench.getByRole("status")).toContainText("As far as it goes. The store would be");
  await expect(bench.getByRole("button", { name: "Make the depth larger" })).toHaveAttribute("aria-disabled", "true");
  await size.fill("big"); await size.press("Enter");
  await expect(bench.getByRole("status")).toContainText("Type a size in metres");
  await undo.click();
  await expect(size).toHaveValue("3.05");
  await size.fill("3,25"); await size.press("Enter");
  await expect(size).toHaveValue("3.25");
  // Tapping the drawing picks a room, and tapping near a wall picks the wall. The stairs do not move.
  const hit = async (name: string) => {
    const b = (await bench.locator("svg[role=img] text", { hasText: name }).first().boundingBox())!, px = b.x + b.width / 2, py = b.y + b.height / 2;
    if (hasTouch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py);
    await page.waitForTimeout(350);
  };
  await hit("Living room");
  await expect(room.locator("option:checked")).toHaveText(/^Living room/);
  await hit("UP");
  await expect(bench.getByRole("status")).toContainText("The stairs stay where they are");
  await bench.getByRole("button", { name: "First floor" }).click();
  await expect(room.locator("option").filter({ hasText: "Master bedroom," })).toHaveCount(1);
  await bench.getByRole("button", { name: "Done" }).click();
  await expect(bench).toBeHidden();
  await expect(page.getByText("Plan changed. Press Save here to keep it.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Change this plan/ })).toContainText("1 change");
  await expect(page.getByText("You moved inside walls after we drew this plan, to change the kitchen.")).toBeVisible();

  const kitchen = page.getByRole("row", { name: /^Kitchen/ });
  await page.getByRole("tab", { name: "Rooms" }).click();
  await expect(kitchen).toContainText("4.01 x 3.25 m");
  await more(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied.")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("&m=0.kitchen.b.20");
  await page.reload();
  await page.getByRole("tab", { name: "Rooms" }).click();
  await expect(kitchen).toContainText("4.01 x 3.25 m");
  await page.getByLabel("Project name").fill("Big kitchen");
  await page.getByRole("button", { name: "Save here" }).click();
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByRole("link", { name: /Big kitchen/ }).click();
  await page.getByRole("tab", { name: "Rooms" }).click();
  await expect(kitchen).toContainText("4.01 x 3.25 m");
  // Undo on a saved plan goes back to the first drawing.
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: /^Change this plan/ }).click();
  await undo.click();
  await expect(room.locator("option").filter({ hasText: "Kitchen, 4.01 x 3.05 m" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(bench).toBeHidden();
});

test("an outside wall moves too, stops at the setback, and the site plan and the link follow", async ({ page }) => {
  await openPlan(page);
  await page.getByRole("button", { name: /^Change this plan/ }).click();
  const bench = page.getByRole("dialog", { name: "Change this plan" }), size = bench.getByRole("textbox"), says = bench.getByRole("status");
  await bench.getByLabel("Room", { exact: true }).selectOption({ label: "Living room, 5.03 x 7.81 m" });
  await bench.getByRole("radio", { name: /Front wall/ }).check({ force: true });
  await expect(says).toContainText("The rules here ask you to leave 6 m at the front.");
  await expect(bench.getByRole("button", { name: "Make the depth larger" })).toHaveAttribute("aria-disabled", "true");
  await bench.getByRole("radio", { name: /Left wall Outside/ }).check({ force: true });
  await expect(says).toContainText("This wall is on the outside");
  await size.fill("5.43"); await size.press("Enter");
  await expect(size).toHaveValue("5.43");
  await expect(says).toContainText(/The house is now \d+\sm²\./);
  await bench.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(/^You moved walls after we drew this plan, to change the living room\. The built-up area was \d+\sm² and is now \d+\sm²\.$/)).toBeVisible();
  await expect(page).toHaveURL(/&m=0\.living\.l\.40$/);
  const site = async () => { await page.getByRole("button", { name: "Site", exact: true }).click(); return page.locator("#panel svg").first().evaluate((e) => e.innerHTML); };
  const moved = await site();
  await page.reload();
  expect(await site()).toBe(moved);
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText("Fail", { exact: true })).toHaveCount(0);
});

test("a 60 x 60 ft plot gets a home, in 2D and 3D", async ({ page }) => {
  await page.goto("/design/#plan=4_60x60ft_b_n_lagos_d4_3_2_5");
  await expect(page.getByRole("heading", { name: "Short and wide" })).toBeVisible();
  await page.getByRole("link", { name: /Open plan/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Short and wide");
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  await expect(page.getByText("Fail", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "3D", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });
});

test("a 100 x 50 ft plot is offered a bungalow in place of a duplex", async ({ page }) => {
  await page.goto("/design/#plan=4_100x50ft_b_n_lagos_d3_1_2_5");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This plot is too shallow for a duplex");
  await page.getByRole("listitem").filter({ hasText: "Build a 3-bedroom bungalow with a shared bathroom" }).getByRole("button", { name: "Draw this" }).click();
  await expect(page.getByRole("heading", { name: "Along the road" })).toBeVisible();
  await page.getByRole("link", { name: /Open plan/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Along the road");
});

test("typing a change moves the wall, asks when it is not sure, and offers new plans", async ({ page }) => {
  await page.goto("/design/#plan=4_60x120ft_b_0_lagos_d4_3_2_5&o=spine");
  await page.getByRole("button", { name: /^Change this plan/ }).click();
  const bench = page.getByRole("dialog", { name: "Change this plan" }), says = bench.getByRole("status"), box = bench.getByLabel("What should change?");
  await bench.getByRole("button", { name: "Type", exact: true }).click();
  const send = async (t: string) => { await box.fill(t); await box.press("Enter"); };
  await send("make the parlour 1 ft bigger");
  await expect(says).toContainText("The living room is now"); await expect(box).toHaveValue("");
  await expect(page).toHaveURL(/&m=/);
  const one = await says.innerText();
  await bench.getByRole("button", { name: "Try another way" }).click();
  await expect(says).not.toHaveText(one);
  await send("undo");
  await expect(says).toHaveText("The last change is undone."); await expect(page).not.toHaveURL(/&m=/);
  await send("bedroom bigger");
  await expect(says).toHaveText("Which one?");
  await bench.getByRole("button", { name: "Master bedroom" }).click();
  await expect(says).toContainText(/master bedroom/i);
  await send("hello there");
  await expect(says).toContainText("I did not understand"); await expect(box).toHaveValue("hello there");
  expect(await bench.evaluate((d) => [d, ...d.querySelectorAll("header, header button")].every((e) => e.getBoundingClientRect().right <= innerWidth && e.scrollWidth <= e.clientWidth + 1))).toBe(true);
  await send("add a borehole");
  await bench.getByRole("button", { name: "Draw new plans" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/plan/i); await expect(bench).toBeHidden();
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Change this plan/ })).toBeVisible();
});

test("a door slides, swaps its hinge and opens the other way, and the link keeps it", async ({ page, hasTouch }) => {
  await openPlan(page);
  await page.getByRole("button", { name: /^Change this plan/ }).click();
  const bench = page.getByRole("dialog"), door = bench.getByLabel("Door", { exact: true }), away = bench.getByRole("textbox"), says = bench.getByRole("status"), undo = bench.getByRole("button", { name: "Undo" });
  await bench.getByRole("button", { name: "Doors", exact: true }).click();
  await door.selectOption({ label: "Kitchen to Store" });
  const first = await away.inputValue(), plan = () => bench.locator("svg[role=img]").first().evaluate((e) => e.innerHTML), drawn = await plan();
  await bench.getByRole("button", { name: "Move the door right" }).click();
  await expect(away).not.toHaveValue(first);
  await away.fill("1.50"); await away.press("Enter");
  await expect(away).toHaveValue("1.50");
  await away.fill("20"); await away.press("Enter");
  await expect(says).toContainText("That is as far as the wall goes.");
  await expect(bench.getByRole("button", { name: "Move the door right" })).toHaveAttribute("aria-disabled", "true");
  await away.fill("1.50"); await away.press("Enter");
  const opens = await says.innerText();
  await bench.getByRole("button", { name: "Open other way" }).click();
  await expect(says).not.toHaveText(opens);
  await bench.getByRole("button", { name: "Swap hinge side" }).click();
  // All of that was one door, so one Undo takes it back.
  const changed = await plan();
  await undo.click();
  expect(await plan()).toBe(drawn);
  await expect(undo).toBeDisabled();
  await away.fill("1.50"); await away.press("Enter");
  expect(await plan()).not.toBe(changed);
  // Tapping a door on the drawing picks it.
  const arc = (await bench.locator("svg[role=img] text", { hasText: "Foyer" }).first().boundingBox())!;
  const at = { x: arc.x + arc.width / 2, y: arc.y + arc.height + 34 };
  if (hasTouch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
  await expect(door.locator("option:checked")).toHaveText("Front door");
  await bench.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("You placed this door after we drew this plan: Kitchen to Store.")).toBeVisible();
  await expect(page).toHaveURL(/&d=0\.kitchen-store\.b\.\d+\.[se][ab]$/);
  const sheet = () => page.locator("#panel svg").first().evaluate((e) => e.innerHTML), kept = await sheet();
  await page.reload();
  expect(await sheet()).toBe(kept);
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText("Fail", { exact: true })).toHaveCount(0);
});

test("a link with walls that no longer fit says so, and a damaged one is refused", async ({ page }) => {
  await page.goto(`/design/#plan=${CODE}&o=spine&m=0.kitchen.b.900`);
  await expect(page.getByText("The walls or doors moved in this link no longer fit")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Change this plan/ })).not.toContainText("change");
  await page.goto("/");
  await page.goto(`/design/#plan=${CODE}&o=spine&m=nonsense`);
  await expect(page.getByText("This link is broken")).toBeVisible();
});

test("a half plot is refused with reasons, and a tight plot offers something that fits", async ({ page }) => {
  await page.goto("/design/#plan=4_30x120ft_b_n_lagos_b3_1_2_5");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This plot is too narrow for a detached house");
  await expect(page.getByText(/3\.14\sm/).first()).toBeVisible();
  await page.goto("/design/#plan=4_40x80ft_b_n_lagos_b3_1_2_5");
  await expect(page.getByRole("heading", { name: "What would fit" })).toBeVisible();
  await page.getByRole("button", { name: /^Draw this/ }).first().click();
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
});

test("custom sizes, bad numbers, edited rules, refresh and broken links", async ({ page }) => {
  await page.goto("/design/");
  await page.getByRole("radio", { name: /Another size/ }).check({ force: true });
  await page.getByLabel("Along the road").fill("");
  await expect(page.getByText("Enter a number from 14 to 650.")).toBeVisible();
  await page.getByRole("button", { name: "Next: your house" }).click();
  await expect(page.getByLabel("Along the road")).toBeFocused();
  await page.getByLabel("Along the road").fill("62.5");
  await expect(page.locator("#plot-w-note")).toHaveText("19.05 m");
  await page.getByRole("radio", { name: "Metres", exact: true }).check({ force: true });
  await expect(page.getByLabel("Along the road")).toHaveValue("19.05");
  await page.getByLabel("Where is the land?").selectOption("other:Ogun");
  await expect(page.getByText(/^Unverified:/)).toBeVisible();
  await page.getByText("Change these figures", { exact: true }).click();
  await page.getByLabel("Front", { exact: true }).fill("5");
  await expect(page.getByText("Using the figures you typed")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Along the road")).toHaveValue("19.05");
  await expect(page.getByText("Setbacks: 5 m front")).toBeVisible();
  await page.goto("/design/#plan=nonsense");
  await expect(page.getByText("This link is broken")).toBeVisible();
  await page.goto("/rules/");
  await expect(page.getByRole("heading", { name: "Planning rules we use" })).toBeVisible();
});

test("a choice made before the script arrives is not lost", async ({ page }) => {
  await page.route(/\.js(\?|$)/, async (r) => { await new Promise((k) => setTimeout(k, 1200)); await r.continue(); });
  await page.goto("/design/", { waitUntil: "commit" });
  const state = page.getByLabel("Where is the land?");
  await expect(state).toBeDisabled();
  await state.selectOption("ekiti"); // waits until it can be used
  await expect(page.getByText("Figures from the 2017 Ekiti State regulations")).toBeVisible();
  await expect(state).toHaveValue("ekiti");
});

test("Ekiti uses its own rules, and old Ekiti links still open", async ({ page }) => {
  await page.goto("/design/");
  await page.getByLabel("Where is the land?").selectOption("ekiti");
  await expect(page.getByText("Figures from the 2017 Ekiti State regulations")).toBeVisible();
  await expect(page.getByText("Setbacks: 6 m front, 1.8 m back, 1.8 m each side. Buildings may cover 50% of the plot.")).toBeVisible();
  await page.goto("/design/#plan=1_50x100ft_b_n_other-Ekiti_b3_1_2_5");
  await expect(page.getByText(/made with an earlier version of NaijaPlan/)).toBeVisible();
  await page.goto("/rules/");
  await page.getByRole("heading", { name: "Ekiti (most areas)" }).click();
  await expect(page.getByRole("link", { name: /Source for side setback: Ekiti State Building Regulations 2017, regulation 17/ }).first()).toBeVisible();
});

test("a family can ask for bigger rooms, and the plan shows it", async ({ page }) => {
  await page.goto("/design/#from=2_60x120ft_b_0_lagos_b3_1_2_5");
  await page.waitForURL(/step=1/);
  await page.goto("/design/#step=3");
  await page.getByText("Ask for bigger rooms").click();
  await page.getByLabel("Living room", { exact: true }).selectOption("16x18");
  await page.getByLabel("Master bedroom", { exact: true }).selectOption("14x14");
  await expect(page.getByText("2 chosen").last()).toBeVisible();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await expect(page).toHaveURL(/_r-l16x18-m14x14/);
  await page.locator('a[href*="&o="]').first().click();
  await page.getByRole("tab", { name: "Checks" }).click();
  await page.getByText("Sizes you asked for").click();
  await expect(page.getByText(/You asked for at least: living room 16 x 18.ft, master bedroom 14 x 14.ft/)).toBeVisible();
});

test("saved plans compare side by side, three at most", async ({ page }) => {
  await page.goto("/saved/");
  const compare = page.getByRole("button", { name: "Compare plans" });
  for (const [i, code] of ["4_50x100ft_b_0_lagos_b3_1_2_5&o=front-back", "4_60x100ft_b_n_anambra_b3_2_2_5&o=front-back", "2_60x120ft_b_0_lagos_d4_1_2_5&o=spine", "2_60x120ft_b_0_lagos_b2_1_2_5&o=front-back"].entries()) {
    await page.goto(`/design/#plan=${code}`);
    if (i === 3) await page.getByLabel("Project name").fill("Mama's house");
    await page.getByRole("button", { name: "Save here" }).click();
    await expect(page.getByRole("status").filter({ hasText: /saved/i }).first()).toBeVisible();
    await page.goto("/saved/");
    // One plan has nothing to be compared with.
    await expect(compare).toHaveCount(i ? 1 : 0);
  }
  await compare.click();
  const boxes = page.getByRole("checkbox"), go = page.getByRole("button", { name: /^Compare/ });
  await expect(boxes).toHaveCount(4); await expect(go).toBeDisabled();
  for (const i of [0, 1, 2]) await boxes.nth(i).check({ force: true });
  await expect(boxes.nth(3)).toBeDisabled();
  await page.getByRole("button", { name: "Compare 3 plans" }).click();
  const table = page.getByRole("dialog").getByRole("table");
  for (const row of ["House", "Plot", "Rules", "Living room", "Kitchen", "Master bedroom", "Rough building cost"]) await expect(table.getByRole("rowheader", { name: row, exact: true })).toBeVisible();
  await expect(table.getByText("Anambra", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => { const d = document.querySelector("dialog[open]")!; return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(0);
  await table.getByRole("link").first().click();
  await expect(page).toHaveURL(/#saved=/);
  await expect(page.getByRole("tab", { name: "Checks" })).toBeVisible();
});

test("Anambra draws to its own sizes and parks beside the house", async ({ page }) => {
  await page.goto("/design/#plan=4_60x100ft_b_n_anambra_b3_2_2_5&o=front-back");
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText("Hall width")).toBeVisible();
  await page.getByText("Parking", { exact: true }).click();
  await expect(page.getByText(/2 spaces of 2.5 x 5\sm beside or behind the house/)).toBeVisible();
  await expect(page.getByText("Fail", { exact: true })).toHaveCount(0);
});

test("the money box says how far a sum goes, and keeps it private", async ({ page }) => {
  await openPlan(page);
  await page.getByRole("tab", { name: "Cost" }).click();
  const box = page.getByLabel("Money you have now"), says = page.getByTestId("reach"), stages = page.getByTestId("stages"), total = await page.getByTestId("cost-total").innerText();
  await expect(stages.getByRole("listitem").filter({ hasText: "so far" })).toHaveCount(7);
  await expect(stages.getByText(/Covered|Maybe|Not yet/)).toHaveCount(0);
  await box.fill("60");
  await expect(says).toContainText("₦60m should finish the decking.");
  await expect(stages.getByText("Covered", { exact: true })).toHaveCount(2);
  await box.fill("900,000,000");
  await expect(says).toContainText("₦900m should finish every stage.");
  await box.fill("lots");
  await expect(page.getByText("We could not read that.")).toBeVisible();
  await expect(says).toBeEmpty();
  await box.fill("61");
  await page.getByRole("checkbox", { name: /Do the fence first/ }).check({ force: true });
  await expect(stages.getByRole("listitem").first()).toContainText("Fence");
  await expect(page.getByTestId("cost-total")).toHaveText(total);

  // It stays on this device: not in the address, the link, the message or the project file.
  const sent: string[] = [page.url()];
  await more(page); await page.getByRole("button", { name: "Copy link" }).click(); await expect(page.getByText("Link copied.")).toBeVisible();
  sent.push(await page.evaluate(() => navigator.clipboard.readText()));
  await more(page); const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Project file" }).click()]);
  sent.push(readFileSync(await file.path(), "utf8"));
  for (const t of sent) expect(t).not.toMatch(/money|firstJobs|₦61/);
  await page.reload();
  await page.getByRole("tab", { name: "Cost" }).click();
  await expect(box).toHaveValue("61");
});

test("the rough cost follows the choices, and stays for the next plan", async ({ page }) => {
  await page.goto(`/design/#plan=${CODE}`);
  await page.getByRole("button", { name: /^Compare/ }).click();
  await expect(page.getByTestId("compare-cost")).toHaveCount(3);
  await expect(page.getByTestId("compare-cost").first()).toHaveText(/^₦\d+m to ₦\d+m$/);
  await expect(page.getByText(/Standard finish, \w+ \d{4} prices/).first()).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await page.getByRole("tab", { name: "Cost" }).click();
  const total = page.getByTestId("cost-total"), first = await total.innerText();
  expect(first).toMatch(/^₦\d+m to ₦\d+m$/);
  await expect(page.getByText("A rough guide, not a quotation")).toBeVisible();
  await expect(disclaimer(page)).toBeVisible();

  await page.getByRole("radio", { name: "High", exact: true }).check({ force: true });
  await expect(total).not.toHaveText(first);
  const high = await total.innerText();
  await page.getByRole("button", { name: "Raise prices by 5%" }).click();
  await page.getByRole("button", { name: "Raise prices by 5%" }).click();
  await expect(page.getByText("+10%")).toBeVisible();
  await expect(total).not.toHaveText(high);
  await page.getByTestId("stages").getByText("Walls up to decking").click();
  await expect(page.getByText("Outside walls, 9-inch block").filter({ visible: true })).toHaveCount(1);
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(readFileSync(await pdf.path()).length).toBeGreaterThan(10_000);

  const kept = await total.innerText();
  await page.reload();
  await page.getByRole("tab", { name: "Cost" }).click();
  await expect(total).toHaveText(kept);
  await page.getByRole("button", { name: "Go back to our assumptions" }).click();
  await expect(total).toHaveText(first);

  await page.getByRole("link", { name: "See every price and its source" }).click();
  await expect(page.getByRole("heading", { name: "Building prices we use" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the plan rises into a house as you scroll, and goes back down", async ({ page }) => {
  await page.goto("/");
  const mode = () => page.evaluate(() => document.documentElement.dataset.hero ?? "still");
  // A slow test machine may choose the still picture, and then there is nothing to scroll through.
  await expect(page.getByRole("img", { name: /Ground floor plan of a|finished house/ }).first()).toBeVisible();
  await page.waitForTimeout(1800);
  test.skip((await mode()) === "still", "this machine is too slow for the scrolling hero");
  const at = async (part: number) => { await page.evaluate((q) => { const h = document.querySelector<HTMLElement>(".hero")!; scrollTo({ top: (h.offsetHeight - innerHeight) * q, behavior: "instant" }); }, part); await page.waitForTimeout(500); };
  const ink = () => page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>(".hero-canvas")!, d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  expect(await ink()).toBe(0);
  await at(0.36); const walls = await ink();
  await expect(page.locator(".hero-says [data-on=true]")).toHaveText("Your rooms");
  await at(1); const house = await ink();
  await expect(page.locator(".hero-says [data-on=true]")).toHaveText("Your house");
  expect(walls).toBeGreaterThan(1000);
  expect(house).toBeGreaterThan(walls);
  await at(0);
  expect(await ink()).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the landing page shows the cost in building order, and its link opens a plan with the same figures", async ({ page }) => {
  await page.goto("/");
  const part = page.locator("section", { has: page.getByRole("heading", { name: "What it may cost" }) }), stages = part.getByRole("listitem");
  await expect(stages).toHaveCount(8);
  await expect(stages.first()).toContainText("Groundwork"); await expect(stages.last()).toContainText("The compound");
  await expect(part.getByText("This is a rough range, not a quotation.")).toHaveCount(1);
  const money = /₦[\d.,]+(?:m|bn)? to ₦[\d.,]+(?:m|bn)?/, here = (await stages.allInnerTexts()).map((t) => money.exec(t)![0]);
  const all = money.exec((await part.innerText()).split("All 8 stages")[1]!)![0];
  await part.getByRole("link", { name: "Open this example plan" }).click();
  await page.getByRole("tab", { name: "Cost" }).click();
  await expect(page.getByTestId("cost-total")).toHaveText(all);
  const there = (await page.getByTestId("stages").locator("summary").allInnerTexts()).map((t) => money.exec(t)![0]);
  expect(there).toEqual(here);
});

test.describe("when someone asks for less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the landing page shows the finished house at a normal height", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("img", { name: /finished house/ })).toBeVisible();
    expect(await page.evaluate(() => document.querySelector<HTMLElement>(".hero")!.offsetHeight / innerHeight)).toBeLessThan(1.5);
    // Nothing waits for scrolling: the three facts, every cost stage and the whole line are there at once.
    for (const words of ["50 x 100 ft in this example", "8 rooms and 4 bathrooms", "244\u00a0m² built up, on 2 floors"]) await expect(page.locator(".hero-says").getByText(words)).toBeVisible();
    expect(await page.evaluate(() => [...document.querySelectorAll(".oneline-words")].filter((e) => getComputedStyle(e).opacity !== "1").length)).toBe(0);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".oneline path + path")!).strokeDasharray)).toBe("none");
  });
});

test("without scripts the landing page still shows the house and the way in", async ({ browser, baseURL }) => {
  const plain = await browser.newContext({ javaScriptEnabled: false }), p = await plain.newPage();
  await p.goto(`${baseURL}/`);
  await expect(p.getByRole("img", { name: /finished house/ })).toBeVisible();
  await expect(p.getByRole("link", { name: "Draw my plans" }).first()).toBeVisible();
  await plain.close();
});

test("typed figures below the published rule are called out, on the form and on the plan", async ({ page }) => {
  await page.goto("/design/");
  await page.getByText("Change these figures", { exact: true }).click();
  await page.getByLabel("Front", { exact: true }).fill("1");
  await expect(page.getByText(/Your figures allow more than the 2019 Lagos regulations, which ask for 6 m at the front\./)).toBeVisible();
  await page.getByLabel("Front", { exact: true }).fill("7");
  await expect(page.getByText(/Your figures allow more/)).toBeHidden();
  await page.getByText("On a corner, or beside a drain or power line?").click();
  await expect(page.getByText(/We know about one road only/)).toBeVisible();
  await page.goto("/design/#plan=4_50x100ft_b_0_lagos_b3_1_2_5_1x3x3x3x60");
  await expect(page.getByText(/1 fail/).first()).toBeVisible();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText(/The 2019 Lagos regulations ask for at least 6\.00\sm/).filter({ visible: true }).first()).toBeVisible();
});

test("Lagos figures say they are partly checked, on the form, the plan and the rules page", async ({ page }) => {
  await openPlan(page);
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText(/We read these figures as quotes from the regulation/)).toBeVisible();
  await page.goto("/rules/");
  await expect(page.getByText("11 of 12 partly checked")).toBeVisible();
  await expect(page.locator("details[open]").getByText("Verified", { exact: true })).toHaveCount(0);
  await page.goto("/design/");
  await expect(page.getByText("Partly checked: figures quoted from the 2019 Lagos regulations")).toBeVisible();
});

test("people can see who made this, and email about a plan or a rule", async ({ page }) => {
  const says = async (name: string, words: string) => {
    const link = page.getByRole("link", { name }), href = await link.getAttribute("href");
    await expect(link).toBeVisible();
    expect(href).toContain(`mailto:${EMAIL}?`); expect(decodeURIComponent(href!)).toContain(words);
  };
  await page.goto("/");
  await expect(page.getByText(`Made by ${MAKER}`)).toBeVisible();
  await says(`Email us: ${EMAIL}`, "Hello NaijaPlan");
  await page.goto("/rules/");
  await says("Correct a figure or add your state", "planning rule");
  await page.goto("/prices/");
  await says("Correct a price", "building price");
  await openPlan(page);
  await says("Ask about this plan by email", `/design/#plan=${CODE}`);
});

test("a plan link opened while the form is still starting is not lost", async ({ page }) => {
  // The moment the framework arrives, which is after it has been given the address and before it writes that address back.
  await page.addInitScript((code) => {
    let next: unknown;
    Object.defineProperty(window, "next", { configurable: true, get: () => next, set: (v) => { next = v; if (!location.hash) setTimeout(() => { location.hash = `plan=${code}`; }, 0); } });
  }, CODE);
  await page.goto("/design/");
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  expect(page.url()).toContain(`#plan=${CODE}`);
});

test("one damaged saved plan does not lock away the others", async ({ page }) => {
  await openPlan(page);
  await page.getByRole("button", { name: /^Save/ }).filter({ visible: true }).first().click();
  await page.goto("/saved/");
  await page.evaluate(() => { const k = "naijaplan.projects.v1", x = JSON.parse(localStorage.getItem(k)!); localStorage.setItem(k, JSON.stringify([{ id: "x", name: "Half", savedAt: "nope", plan: { version: 1 } }, ...x])); });
  await page.reload();
  await expect(page.getByText("One saved plan cannot be opened")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Delete 4-bedroom/ })).toBeVisible();
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete it" }).click();
  await expect(page.getByText("One saved plan cannot be opened")).toBeHidden();
  await expect(page.getByRole("button", { name: /^Delete 4-bedroom/ })).toBeVisible();
});

test("old prices say how old they are", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-09-20T10:00:00Z"));
  await openPlan(page);
  await page.getByRole("tab", { name: "Cost" }).click();
  await expect(page.getByText(/These prices are \d+ months old/)).toBeVisible();
});

test("a small plot gets a terrace house, from the form to the shared link", async ({ page }) => {
  // Without the glide to the question. A click during it lands where the answer used to be.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/design/");
  await page.getByRole("radio", { name: /Another size/ }).check({ force: true });
  await page.getByLabel("Along the road").fill("30");
  await page.getByLabel("Front to back").fill("60");
  await expect(page.getByText("Too narrow for a detached house")).toBeVisible();
  await page.getByRole("button", { name: "Tell us about shared walls" }).click();
  const walls = page.getByRole("group", { name: /share a side wall/ });
  await expect(walls.getByRole("radio", { name: /^No/ })).toBeFocused();
  await walls.getByRole("radio", { name: /On both sides/ }).check({ force: true });
  await expect(page.getByText("Too narrow for a")).toHaveCount(0);
  await expect(page.getByText("Ask before you plan on this")).toBeVisible();
  await expect(page.getByText("none at the sides, where you share the walls")).toBeVisible();
  await page.getByRole("checkbox", { name: /checked this against my survey plan/ }).check({ force: true });
  await page.getByRole("button", { name: "Next: your house" }).click();
  await page.getByRole("radio", { name: /Duplex/ }).check({ force: true });
  await page.getByRole("group", { name: /^Cars/ }).getByRole("radio", { name: "1" }).check({ force: true });
  await page.getByRole("button", { name: "Next: extras" }).click();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await expect(page.getByText("30 x 60 ft, 3-bed terraced duplex")).toBeVisible();
  expect(page.url()).toContain("_w-lr");
  await page.getByRole("button", { name: "Site", exact: true }).click();
  await expect(page.locator("#panel svg").getByText("Neighbour's house").first()).toBeVisible();
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText("The house stands on the boundary on both sides")).toBeVisible();
});

test("a plot that is too narrow offers a home that shares a wall, in one tap", async ({ page }) => {
  await page.goto("/design/#plan=4_25x100ft_b_n_lagos_d3_1_1_5");
  await expect(page.getByRole("heading", { name: "This plot is too narrow for a detached house" })).toBeVisible();
  await page.getByRole("button", { name: /Build it as a terrace house/ }).click();
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  expect(page.url()).toContain("_w-lr");
});

test("two flats, from the form to the plan, the PDF and a fresh visit", async ({ page }) => {
  await page.goto("/design/");
  await page.getByRole("radio", { name: /60 x 120 ft/ }).check({ force: true });
  await page.getByRole("button", { name: /^Next: your house/ }).click();
  await page.getByRole("radio", { name: /Two flats/ }).check({ force: true });
  await expect(page.getByRole("group", { name: "Bedrooms in each flat" })).toBeVisible();
  await expect(page.getByRole("group", { name: /Cars to park.*both flats/ }).getByRole("radio", { name: "4" })).toBeChecked();
  await expect(page.getByRole("group", { name: /share a side wall/ })).toHaveCount(0);
  // Going back to one home halves the cars again.
  await page.getByRole("radio", { name: /Duplex/ }).check({ force: true });
  await expect(page.getByRole("group", { name: /Cars to park/ }).getByRole("radio", { name: "2" })).toBeChecked();
  await page.getByRole("radio", { name: /Two flats/ }).check({ force: true });
  await page.getByRole("button", { name: /^Next: extras/ }).click();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await expect(page.getByText(/60 x 120 ft, two 3-bed flats/).filter({ visible: true }).first()).toBeVisible();
  expect(page.url()).toMatch(/_f3_1_4_/);
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  for (const t of ["Two homes on one plot", "Stairs to the flat upstairs"]) await expect(page.getByRole("heading", { name: t })).toBeVisible();
  await page.getByRole("tab", { name: "Rooms", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: /^Kitchen/ })).toHaveCount(2);
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await page.reload();
  await expect(page.getByText(/60 x 120 ft, two 3-bed flats/).filter({ visible: true }).first()).toBeVisible();
});

test("a shop in front, from the form to the plan, the PDF and a fresh visit", async ({ page }) => {
  await page.goto("/design/");
  await page.getByLabel("Where is the land?").selectOption("ekiti");
  await page.getByRole("button", { name: /^Next: your house/ }).click();
  await page.getByRole("radio", { name: /Duplex/ }).check({ force: true });
  await page.getByRole("button", { name: /^Next: extras/ }).click();
  await expect(page.getByText("Ask before you plan a shop")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Shop in front" }).check({ force: true });
  await expect(page.getByText("Ask before you plan a shop")).toBeVisible();
  await expect(page.getByText(/7\.5 m in front and 3\.9 m at the sides and back/)).toBeVisible();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await expect(page.getByText(/duplex and a shop on 50 x 100 ft/).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await expect(page.locator("#panel svg").getByText("ROAD SIDE").first()).toBeVisible();
  await page.getByRole("button", { name: "Site", exact: true }).click();
  await expect(page.locator("#panel svg").getByText("SHOP", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shop on a home plot" })).toBeVisible();
  await page.getByRole("tab", { name: "Rooms", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: /^Shop/ })).toHaveCount(1);
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await page.reload();
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shop on a home plot" })).toBeVisible();
});

test("a plot with no room for a shop says so, and offers the house without it", async ({ page }) => {
  await page.goto("/design/#plan=4_40x80ft_b_n_lagos_d3_1_1_cn9");
  await expect(page.getByText(/once the shop and the 3\sm behind it are taken off/)).toBeVisible();
  await page.getByRole("button", { name: /Leave out the shop/ }).click();
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
});

test("self-contain rooms, from the form to the plan, the PDF and a fresh visit", async ({ page }) => {
  await page.goto("/design/");
  await page.getByRole("radio", { name: /60 x 120 ft/ }).check({ force: true });
  await page.getByRole("button", { name: /^Next: your house/ }).click();
  const beds = page.getByRole("group", { name: "Bedrooms", exact: true }), type = (name: RegExp) => page.getByRole("radio", { name }).check({ force: true });
  await type(/Duplex/);
  await beds.getByRole("radio", { name: "5" }).check({ force: true });
  await type(/Self-contain/);
  await expect(beds).toHaveCount(0);
  await expect(page.getByRole("group", { name: /own bathroom/ })).toHaveCount(0);
  // Changing your mind brings the house back as it was.
  await type(/Duplex/);
  await expect(beds.getByRole("radio", { name: "5" })).toBeChecked();
  await type(/Self-contain/);
  await page.getByRole("group", { name: "How many rooms?" }).getByRole("radio", { name: "6" }).check({ force: true });
  await expect(page.getByText("Ask before you plan rooms to let")).toBeVisible();
  await page.getByRole("button", { name: /^Next: extras/ }).click();
  await expect(page.getByRole("checkbox", { name: "Study" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Borehole" })).toHaveCount(1);
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await expect(page.getByText(/6 self-contain rooms on 60 x 120 ft/).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  expect(page.url()).toMatch(/_s6_0_2_/);
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Rooms to let" })).toBeVisible();
  await page.getByRole("tab", { name: "Rooms", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: /^Kitchen/ })).toHaveCount(6);
  await page.getByRole("tab", { name: "Cost", exact: true }).click();
  await expect(page.getByText("Total for each room")).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Change this plan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Type", exact: true }).click();
  await page.getByLabel("What should change?").fill("make it 4 rooms");
  await page.getByRole("dialog").getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("button", { name: "Draw new plans" }).click();
  await expect(page.getByText(/4 self-contain rooms on 60 x 120 ft/).filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText(/4 self-contain rooms on 60 x 120 ft/).filter({ visible: true }).first()).toBeVisible();
});

test("a plot too small for eight rooms offers the number that fits", async ({ page }) => {
  await page.goto("/design/#plan=4_50x100ft_b_0_lagos_s8_0_2_6bk");
  await expect(page.getByRole("heading", { name: /8 self-contain rooms do not fit/ })).toBeVisible();
  await page.getByRole("button", { name: /Build 5 rooms/ }).click();
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
});

test("a terrace plot says at once that two flats are too wide for it", async ({ page }) => {
  await page.goto("/design/#plan=4_45x100ft_b_n_lagos_f3_1_4_5");
  await expect(page.getByRole("heading", { name: "This plot is too narrow for two flats" })).toBeVisible();
  await page.getByRole("button", { name: /Build one 3-bedroom duplex/ }).click();
  await expect(page.getByRole("link", { name: "Open plan 1" })).toBeVisible();
  expect(page.url()).toContain("_d3_1_2_");
});

test("land with uneven sides, from the form to the shared link and the PDF", async ({ page, browserName }, info) => {
  await page.goto("/design/");
  await page.getByRole("radio", { name: /Another size/ }).check({ force: true });
  await page.getByRole("radio", { name: /sides differ/ }).check({ force: true });
  // A shared wall needs a boundary square to the road, so the question goes away.
  await expect(page.getByRole("group", { name: /share a side wall/ })).toHaveCount(0);
  await expect(page.getByText(/^That makes 465 m²/)).toBeVisible();
  await page.getByLabel("Along the road").fill("45");
  await page.locator("#plot-b").fill("20");
  await page.getByLabel("Right side").fill("50");
  await expect(page.getByText("These four sides cannot meet")).toBeVisible();
  // It goes to the number to fix, and not to the next step.
  await page.getByRole("button", { name: "Next: your house" }).click();
  await expect(page.locator("#plot-b")).toBeFocused();
  await expect(page.getByRole("heading", { name: "Tell us about your land" })).toBeVisible();
  // A refresh in the middle of that brings back the last plot that made sense.
  await page.reload();
  await expect(page.getByLabel("Along the road")).toBeVisible();
  await expect(page.getByText("These four sides cannot meet")).toHaveCount(0);
  await page.locator("#plot-b").fill("75");
  await page.getByLabel("Right side").fill("108");
  await page.getByRole("radio", { name: "Neither" }).check({ force: true });
  await page.getByLabel("Front left to back right").fill("121");
  await expect(page.getByText(/^That makes 572 m²/)).toBeVisible();
  await expect(page.getByText("9.38 x 21.85 m").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("radio", { name: "Metres", exact: true }).check({ force: true });
  await expect(page.getByLabel("Right side")).toHaveValue("32.92");
  await page.getByRole("radio", { name: "Feet", exact: true }).check({ force: true });
  await expect(page.getByLabel("Right side")).toHaveValue("108.01");
  await page.getByLabel("Right side").fill("108");
  await page.getByRole("checkbox", { name: /checked this against my survey plan/ }).check({ force: true });
  await page.getByRole("button", { name: "Next: your house" }).click();
  await page.getByRole("button", { name: "Next: extras" }).click();
  await page.getByRole("button", { name: "Draw my plans" }).click();
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await expect(page.getByText(/^45\.?\d* x 108 x 7\d(\.\d+)? x 100 ft, 3-bed bungalow$/)).toBeVisible();
  await page.getByRole("button", { name: "Site", exact: true }).click();
  await expect(page.locator("#panel svg").getByText("32.92")).toBeVisible();
  await page.getByRole("tab", { name: "Checks" }).click();
  await expect(page.getByText(/on the left and 3\.\d\d\sm on the right\. At least 3\.00\sm is needed/)).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect(readFileSync((await (await download).path())!).subarray(0, 5).toString(), `${browserName} ${info.project.name}`).toBe("%PDF-");
});
