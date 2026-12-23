/** Makes public/pdf-page.webp, the picture of a real PDF on the landing page. Needs the built site (`npx serve out -l 4173 -L`) and pdftoppm. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const base = process.env.BASE ?? "http://localhost:4173", dir = mkdtempSync(join(tmpdir(), "naijaplan-"));
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await p.goto(base);
const href = await p.locator('main a[href*="#plan="]').first().getAttribute("href");
await p.goto(base + href);
await p.locator("#project-name").fill("My house");
const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Download PDF" }).click()]);
await file.saveAs(join(dir, "a.pdf"));
execFileSync("pdftoppm", ["-png", "-r", "92", "-f", "1", "-l", "1", "-singlefile", join(dir, "a.pdf"), join(dir, "a")]);
const png = readFileSync(join(dir, "a.png")).toString("base64");
const webp = await p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d").drawImage(i, 0, 0); return { d: c.toDataURL("image/webp", 0.72).split(",")[1], w: i.width, h: i.height }; }, png);
writeFileSync("public/pdf-page.webp", Buffer.from(webp.d, "base64"));
console.log(`public/pdf-page.webp ${webp.w} x ${webp.h}, ${Math.round(webp.d.length * 0.75 / 1024)} KB`);
await b.close();
