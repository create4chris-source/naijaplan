import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** The build id comes from the source, so a change to the docs alone does not make phones download the app again. */
function sourceId() {
  const hash = createHash("sha256");
  for (const f of readdirSync("src", { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`).sort()) hash.update(f).update(readFileSync(f));
  return hash.update(readFileSync("package-lock.json")).digest("hex").slice(0, 16);
}

/** A plain static site: no server, no database, nothing to pay for. BASE_PATH is for hosts that serve from a sub-folder. */
const basePath = process.env.BASE_PATH ?? "";
const config: NextConfig = { output: "export", generateBuildId: sourceId, trailingSlash: true, reactStrictMode: true, images: { unoptimized: true }, ...(basePath ? { basePath } : {}), env: { NEXT_PUBLIC_BASE_PATH: basePath } };
export default config;
