import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import tokens from "@/theme/tokens.json";

describe("colours", () => {
  const css = readFileSync("src/theme/tokens.css", "utf8");
  it("tokens.css matches tokens.json (run `npm run tokens` after a change)", () => {
    for (const group of [tokens.dark, tokens.light, tokens.status]) for (const [k, v] of Object.entries(group)) expect(css).toContain(`--color-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v.toLowerCase()};`);
  });
  it("no screen, drawing or export has a colour of its own", async () => {
    const { globSync } = await import("node:fs");
    const files = globSync("src/**/*.{ts,tsx}").filter((f) => !f.includes("theme"));
    expect(files.length).toBeGreaterThan(40);
    for (const f of files) expect(readFileSync(f, "utf8").match(/["'`(]#[0-9a-f]{6}\b/gi), f).toBeNull();
  });
});
