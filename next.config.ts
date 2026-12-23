import type { NextConfig } from "next";

/** A plain static site: no server, no database, nothing to pay for. BASE_PATH is for hosts that serve from a sub-folder. */
const basePath = process.env.BASE_PATH ?? "";
const config: NextConfig = { output: "export", trailingSlash: true, reactStrictMode: true, images: { unoptimized: true }, ...(basePath ? { basePath } : {}), env: { NEXT_PUBLIC_BASE_PATH: basePath } };
export default config;
