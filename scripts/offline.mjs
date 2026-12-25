/** Runs after `next build`. Puts scripts/rescue.js at the top of every page, lists the finished files and writes out/sw.js, which keeps them on the phone. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const files = readdirSync("out", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/^out\//, "")).sort();
const text = (f) => readFileSync(`out/${f}`, "utf8"), size = (list) => Math.round(list.reduce((n, f) => n + (/\.(woff2|png)$/.test(f) ? readFileSync(`out/${f}`) : gzipSync(readFileSync(`out/${f}`))).length, 0) / 1024);

const rescue = `<script>${readFileSync("scripts/rescue.js", "utf8").replace(/^\/\*[\s\S]*?\*\/\s*/, "").replace(/^\s*\/\/.*$/gm, "").replace(/\n\s*/g, "\n").trim()}</script>`;
for (const f of files.filter((n) => n.endsWith(".html"))) {
  const page = text(f);
  if (page.split("<head>").length !== 2) throw new Error(`${f} does not have exactly one <head>. Check scripts/offline.mjs.`);
  if (!page.includes("naijaplan.retry")) writeFileSync(`out/${f}`, page.replace("<head>", () => `<head>${rescue}`));
}

const chunks = files.filter((f) => f.endsWith(".js") && f.startsWith("_next/static/"));
const later = chunks.filter((f) => text(f).includes("WebGLRenderer"));
if (later.length !== 1) throw new Error(`Expected one file holding the 3D code, found ${later.length}. Check scripts/offline.mjs.`);
if (size(later) > 300) throw new Error(`The 3D code is ${size(later)} KB. The app tells people it is about 0.3 MB, so change src/components/OfflineCard.tsx too.`);

// Old browsers fetch this one themselves, and they have no service worker.
const old = [...text("index.html").matchAll(/<script src="[^"]*?(_next\/static\/[^"]+)"[^>]*noModule/gi)].map((m) => m[1]);
const skip = (f) => later.includes(f) || old.includes(f) || /^(_headers|sw\.js|og\.png|404\.html|manifest\.webmanifest)$|^(icons|_not-found)\//.test(f);
const core = files.filter((f) => !skip(f));

const hash = createHash("sha256");
for (const f of [...core, ...later]) hash.update(f).update(readFileSync(`out/${f}`));
const template = readFileSync("scripts/sw.template.js", "utf8");
hash.update(template);
const version = hash.digest("hex").slice(0, 12), web = (list) => JSON.stringify(list.map((f) => f.replace(/(^|\/)index\.html$/, "$1")));
writeFileSync("out/sw.js", template.replace("__VERSION__", version).replace("__CORE__", () => web(core)).replace("__LATER__", () => web(later)));
console.log(`Offline: version ${version}, ${core.length} files (${size(core)} KB), 3D ${size(later)} KB`);
