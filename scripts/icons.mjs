/** Makes the browser and home-screen icons from the mark, in the colours of tokens.json. Run after a change: `npm run icons`. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const { midnight, mist, copper } = JSON.parse(readFileSync("src/theme/tokens.json", "utf8")).dark;
const mark = `<path d="M8 25H3V3h22v5M25 27V22" fill="none" stroke="${mist}" stroke-width="4"/><path d="M25 8v14H11A14 14 0 0125 8z" fill="none" stroke="${copper}" stroke-width="2"/>`;
/** `share` is how much of the square the mark fills. Android may crop a maskable icon to its middle 80 percent. */
const icon = (size, share, file) => {
  const box = 26 / share, pad = (box - 26) / 2 - 1;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}"><rect width="${box}" height="${box}" fill="${midnight}"/><g transform="translate(${pad} ${pad})">${mark}</g></svg>`;
  writeFileSync(file, new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
};
mkdirSync("public/icons", { recursive: true });
icon(192, 0.64, "public/icons/icon-192.png");
icon(512, 0.64, "public/icons/icon-512.png");
icon(512, 0.5, "public/icons/icon-maskable-512.png");
icon(180, 0.6, "src/app/apple-icon.png");
writeFileSync("src/app/icon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="${midnight}"/><g transform="translate(6 6)">${mark}</g></svg>\n`);
