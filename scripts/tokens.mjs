/** Writes src/theme/tokens.css from tokens.json, so the screens and the drawings share one set of colours. Run after a change: `npm run tokens`. */
import { readFileSync, writeFileSync } from "node:fs";

const t = JSON.parse(readFileSync("src/theme/tokens.json", "utf8")), kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const lines = ["dark", "light", "status"].flatMap((g) => Object.entries(t[g]).map(([k, v]) => `  --color-${kebab(k)}: ${v.toLowerCase()};`));
writeFileSync("src/theme/tokens.css", `/* Written by scripts/tokens.mjs from tokens.json. Change the JSON, then run \`npm run tokens\`. */\n@theme {\n  --color-*: initial;\n${lines.join("\n")}\n  --color-model-sky: ${t.model.sky.toLowerCase()};\n}\n`);
