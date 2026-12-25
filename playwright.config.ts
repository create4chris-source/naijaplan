import { defineConfig } from "@playwright/test";

/** Runs against the built static site: `npm run build` first. */
const phone = (width: number, height: number) => ({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
export default defineConfig({
  testDir: "tests/e2e", timeout: 40_000, fullyParallel: true, retries: process.env.CI ? 1 : 0, reporter: "list", forbidOnly: !!process.env.CI,
  use: { baseURL: "http://localhost:3123", acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"], launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
  projects: [{ name: "phone-360", use: phone(360, 740) }, { name: "phone-390", use: phone(390, 844) }, { name: "desktop", use: { viewport: { width: 1280, height: 860 } } }],
  webServer: { command: "node scripts/serve.mjs 3123", url: "http://localhost:3123", reuseExistingServer: !process.env.CI },
});
