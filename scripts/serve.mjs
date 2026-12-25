/** Serves the built site the way Cloudflare does, with the headers from public/_headers, so the tests meet the same security policy as visitors. */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import handler from "serve-handler";

const everywhere = readFileSync("public/_headers", "utf8").split(/\n(?=\/)/).find((b) => b.startsWith("/*\n"));
const headers = everywhere.split("\n").slice(1).filter((l) => l.trim()).map((l) => { const i = l.indexOf(":"); return { key: l.slice(0, i).trim(), value: l.slice(i + 1).trim() }; });
const port = Number(process.argv[2] ?? 3123);
createServer((req, res) => handler(req, res, { public: "out", headers: [{ source: "**", headers }] })).listen(port, () => console.log(`http://localhost:${port}`));
