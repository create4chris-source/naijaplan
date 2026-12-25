import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { expect, test as base, type Page } from "@playwright/test";

const CODE = "3_60x120ft_b_0_lagos_d4_3_2_5";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ts": "text/javascript" };

/** Our own server, so a test can pull the plug on it or publish a new version. */
class Site {
  server!: Server; port = 0; hits: string[] = []; changed = new Map<string, string>(); broken: RegExp | null = null;
  get url() { return `http://localhost:${this.port}`; }
  async up() {
    this.server = createServer((req, res) => {
      const path = decodeURI(new URL(req.url!, "http://x").pathname), file = path.endsWith("/") ? `${path}index.html` : path, full = join("out", file);
      this.hits.push(path);
      if (this.broken?.test(path)) { res.writeHead(500).end(); return; }
      const head = { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": path.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache" };
      const swap = this.changed.get(file);
      if (swap !== undefined) { res.writeHead(200, head).end(swap); return; }
      if (!existsSync(full) || !statSync(full).isFile()) { res.writeHead(404, { "content-type": "text/html" }).end(readFileSync("out/404.html")); return; }
      res.writeHead(200, head); createReadStream(full).pipe(res);
    });
    await new Promise<void>((done) => this.server.listen(this.port, "localhost", done));
    this.port = (this.server.address() as AddressInfo).port;
  }
  async down() { this.server.closeAllConnections(); await new Promise((done) => this.server.close(done)); }
}
const test = base.extend<{ site: Site }>({ site: async ({}, provide) => { const s = new Site(); await s.up(); await provide(s); if (s.server.listening) await s.down(); } });
let crashes: string[] = [];
test.beforeEach(({ page }) => { crashes = []; page.on("pageerror", (e) => crashes.push(e.message)); });
test.afterEach(() => { expect(crashes).toEqual([]); });

const cut = async (page: Page, site: Site) => { await site.down(); await page.context().setOffline(true); };
const back = async (page: Page, site: Site) => { await site.up(); await page.context().setOffline(false); };
const firstVisit = async (page: Page, site: Site) => { await page.goto(`${site.url}/`); await expect(page.getByText("The app is saved on this device.")).toBeVisible(); };
const canvas = (page: Page) => page.locator("[data-testid=viewer3d] canvas");

test("after one visit the whole app works with the server gone", async ({ page, site }) => {
  await firstVisit(page, site);
  await cut(page, site);
  await page.goto(`${site.url}/design/`);
  await expect(page.getByText("You are offline. You can keep drawing, saving and making PDFs.")).toBeVisible();
  await page.goto(`${site.url}/design/#plan=${CODE}`);
  await page.getByRole("link", { name: "Open plan 1" }).click();
  await expect(page.getByRole("group", { name: /Ground floor: / })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await page.getByRole("button", { name: "More ways to save or send" }).click();
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Image" }).click()]);
  await page.getByRole("button", { name: "Share on WhatsApp" }).click();
  await expect(page.getByText("WhatsApp needs a connection to open from here.")).toBeVisible();
  await page.getByRole("button", { name: "Save here" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  // By link inside the app, then by a fresh load of each page.
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved plans" })).toBeVisible();
  await expect(page.getByText("4-bedroom duplex on").first()).toBeVisible();
  for (const [path, title] of [["/rules/", /rules/i], ["/prices/", /Building prices/], ["/", /Draw the house/], ["/saved/", /Saved plans/], ["/saved", /Saved plans/], ["/no-such-page/", /There is no page here/]] as const) {
    await page.goto(site.url + path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
});

test("the form makes plans offline, and a file saved offline opens again", async ({ page, site }) => {
  await firstVisit(page, site);
  await cut(page, site);
  await page.goto(`${site.url}/design/#plan=${CODE}`);
  await page.getByRole("link", { name: "Open plan 2" }).click();
  await expect(page.getByRole("tab", { name: "Plan", exact: true })).toBeVisible();
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("button", { name: "More ways to save or send" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Project file" }).click()]);
  await page.goto(`${site.url}/saved/`);
  await page.getByLabel("Project file").setInputFiles({ name: "x.naijaplan.json", mimeType: "application/json", buffer: readFileSync((await file.path())!) });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
});

test("3D explains itself when it is not saved, and works offline once it is", async ({ page, site }) => {
  await firstVisit(page, site);
  await cut(page, site);
  await page.goto(`${site.url}/design/#plan=${CODE}&o=spine`);
  await page.getByRole("tab", { name: "3D" }).click();
  await expect(page.getByText("The 3D view is not saved on this device yet.")).toBeVisible();
  await back(page, site);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(canvas(page)).toBeVisible();
  await cut(page, site);
  await page.reload();
  await page.getByRole("tab", { name: "3D" }).click();
  await expect(canvas(page)).toBeVisible();
  await page.goto(`${site.url}/saved/`);
  await expect(page.getByText("The 3D view is saved too.")).toBeVisible();
});

test("a new version waits for the button, keeps 3D, and downloads only what changed", async ({ page, site }) => {
  await firstVisit(page, site);
  await page.getByRole("button", { name: "Save 3D too" }).click();
  await expect(page.getByText("The 3D view is saved too.")).toBeVisible();
  site.changed.set("/index.html", readFileSync("out/index.html", "utf8").replaceAll("What you take away", "What you get now"));
  site.changed.set("/sw.js", readFileSync("out/sw.js", "utf8").replace(/VERSION = "\w+"/, 'VERSION = "nextone"'));
  site.hits = [];
  await page.reload();
  await expect(page.getByText("A new version is ready.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What you take away" })).toBeVisible();
  expect(site.hits.filter((h) => h.startsWith("/_next/static/"))).toEqual([]);
  await page.getByRole("button", { name: "Update now" }).click();
  await expect(page.getByRole("heading", { name: "What you get now" })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("A new version is ready.")).toBeHidden();
  await expect(page.getByText("The 3D view is saved too.")).toBeVisible();
  expect(await page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  await cut(page, site);
  await page.goto(`${site.url}/design/#plan=${CODE}&o=spine`);
  await page.getByRole("tab", { name: "3D" }).click();
  await expect(canvas(page)).toBeVisible();
});

test("a download that breaks off is reported, and the next visit finishes it", async ({ page, site }) => {
  site.broken = /^\/rules\/$/;
  await page.goto(`${site.url}/`);
  await expect(page.getByText("The app is not saved yet.")).toBeVisible();
  site.broken = null;
  await page.reload();
  await expect(page.getByText("The app is saved on this device.")).toBeVisible();
});

test("it can be installed: manifest, icons and the install button", async ({ page, site }) => {
  await firstVisit(page, site);
  const href = await page.locator("link[rel=manifest]").getAttribute("href");
  const m = await (await page.request.get(site.url + href)).json() as { start_url: string; display: string; icons: { src: string; sizes: string }[] };
  expect(m.display).toBe("standalone");
  for (const i of m.icons) {
    const png = await (await page.request.get(site.url + i.src)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(i.sizes);
  }
  await expect(page.locator("link[rel=apple-touch-icon]")).toHaveCount(1);
  // Stands in for Chrome's own prompt, which test browsers do not show.
  await page.evaluate(() => { const e = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: () => { document.title = "asked"; return Promise.resolve(); } }); dispatchEvent(e); });
  await page.getByRole("button", { name: "Add to home screen" }).click();
  await expect(page).toHaveTitle("asked");
  await page.evaluate(() => dispatchEvent(new Event("appinstalled")));
  await expect(page.getByText("The 3D view is saved too.")).toBeVisible();
  await expect(page.getByText("Put it on your home screen")).toBeHidden();
});
