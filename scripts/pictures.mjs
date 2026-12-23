/** Takes the README pictures and the link-preview image from the built site. Run `npm run build` first, then `npx serve out -l 4173 -L`. */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.env.BASE ?? "http://localhost:4173", code = "1_60x120ft_b_0_lagos_d4_3_2_5";
mkdirSync("docs/images", { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const open = async (opts, path) => { const p = await (await b.newContext(opts)).newPage(); await p.goto(base + path); await p.waitForTimeout(600); return p; };
const plan = async (opts) => { const p = await open(opts, `/design/#plan=${code}`); await p.getByRole("link", { name: "Open plan 1" }).click(); await p.locator("#project-name").waitFor(); return p; };
const save = (p, name) => p.screenshot({ path: `docs/images/${name}.png` });

await save(await open(phone, "/"), "phone-home");
await save(await open(phone, "/design/"), "phone-form");
const r = await open(phone, `/design/#plan=${code}`); await r.getByRole("link", { name: "Open plan 1" }).waitFor(); await save(r, "phone-options");
const p = await plan(phone); await p.evaluate(() => scrollTo(0, 200)); await p.waitForTimeout(300); await save(p, "phone-plan");
await p.getByRole("tab", { name: "3D" }).click(); await p.locator("canvas").waitFor(); await p.waitForTimeout(2500); await save(p, "phone-3d");
await p.getByRole("tab", { name: "Checks" }).click(); await p.waitForTimeout(300); await save(p, "phone-checks");
const desk = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };
const d = await open(desk, `/design/#plan=${code}`); await d.getByRole("link", { name: "Open plan 1" }).waitFor(); await d.setViewportSize({ width: 1280, height: 1040 }); await save(d, "options");

const o = await open({ viewport: { width: 1200, height: 630 } }, "/");
await o.evaluate(() => {
  const svg = document.querySelector("figure svg").outerHTML;
  document.body.innerHTML = `<div style="display:grid;grid-template-columns:1fr 500px;height:630px;background:#e6ebe6"><div style="padding:70px 30px 0 64px"><p style="font:600 34px var(--font-head)">NaijaPlan</p><p style="font:600 76px/1.02 var(--font-head);margin-top:48px">Draw the house your plot can take</p><p style="font-size:29px;line-height:1.35;margin-top:28px">Floor plans that fit Nigerian land. Free, no sign-up.</p></div><div style="background:#fff;border-left:2px solid #17231f;padding:20px;display:grid;place-items:center">${svg}</div></div>`;
  const s = document.querySelector("svg"); s.style.height = "590px"; s.style.width = "460px";
});
await o.waitForTimeout(200); await o.screenshot({ path: "public/og.png" });
await b.close();
