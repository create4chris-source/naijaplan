/** Takes the README pictures and the link-preview image from the built site. Run `npm run build` first, then `npx serve out -l 4173 -L`. */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.env.BASE ?? "http://localhost:4173", code = "2_60x120ft_b_0_lagos_d4_3_2_5";
mkdirSync("docs/images", { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const open = async (opts, path) => { const p = await (await b.newContext(opts)).newPage(); await p.goto(base + path); await p.waitForTimeout(600); return p; };
const plan = async (opts) => { const p = await open(opts, `/design/#plan=${code}`); await p.getByRole("link", { name: "Open plan 1" }).click(); await p.locator("#project-name").waitFor(); return p; };
const save = (p, name) => p.screenshot({ path: `docs/images/${name}.png` });

const home = await open(phone, "/"); await save(home, "phone-home");
await home.evaluate(() => { const r = document.querySelector(".hero"); scrollTo({ top: r.offsetHeight - innerHeight, behavior: "instant" }); }); await home.waitForTimeout(500); await save(home, "phone-house");
await save(await open(phone, "/design/"), "phone-form");
const r = await open(phone, `/design/#plan=${code}`); await r.getByRole("link", { name: "Open plan 1" }).waitFor(); await save(r, "phone-options");
const p = await plan(phone); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await save(p, "phone-plan");
await p.getByRole("button", { name: /^Change this plan/ }).click(); await p.getByLabel("Room", { exact: true }).selectOption({ index: 4 }); for (let i = 0; i < 2; i++) await p.getByRole("button", { name: /larger/ }).click(); await p.waitForTimeout(300); await save(p, "phone-walls"); await p.getByRole("button", { name: "Done" }).click();
await p.locator(".toast").waitFor(); await p.locator(".toast").waitFor({ state: "detached" }); // It would lie over the safety notice.
await p.getByRole("tab", { name: "3D" }).click(); await p.locator("canvas").waitFor(); await p.waitForTimeout(2500); await save(p, "phone-3d");
await p.getByRole("tab", { name: "Checks" }).click(); await p.waitForTimeout(300); await save(p, "phone-checks");
const desk = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };
const d = await open(desk, `/design/#plan=${code}`); await d.getByRole("link", { name: "Open plan 1" }).waitFor(); await d.setViewportSize({ width: 1280, height: 1040 }); await save(d, "options");

// The link preview: the finished hero house, the headline and the mark.
const o = await open({ viewport: { width: 1200, height: 630 } }, "/");
await o.evaluate(async () => {
  const mark = document.querySelector("header svg").outerHTML;
  document.body.innerHTML = `<div data-theme="dark" style="position:relative;height:630px;overflow:hidden;font-family:var(--font-sans)"><img src="/hero-house.svg" style="position:absolute;right:-60px;top:36px;height:620px;width:auto;mask-image:linear-gradient(to right,transparent,#000 12%)"><div style="position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:14px;font-size:34px;font-weight:700;letter-spacing:-.02em" id="m">${mark}NaijaPlan</div><p style="position:absolute;left:64px;top:216px;width:520px;font-size:76px;font-weight:700;line-height:1;letter-spacing:-.035em;margin:0">Draw the house your plot can take</p><p style="position:absolute;left:64px;top:520px;font-size:28px;color:var(--muted);margin:0">Free floor plans for Nigerian land</p></div>`;
  const s = document.querySelector("#m svg"); s.setAttribute("width", 40); s.setAttribute("height", 40);
  await Promise.all([...document.images].map((i) => i.decode()));
});
await o.waitForTimeout(200); await o.screenshot({ path: "public/og.png" });
await b.close();
