/** Every colour in the app comes from tokens.json. `npm run tokens` writes the same names into tokens.css for the screens. */
import tokens from "./tokens.json";

export const { dark, light, status, drawing, model, night, hero } = tokens;

/** The pale drawing on midnight, for the landing page. Same lines and labels, other colours. */
export const NIGHT: Record<string, string> = {
  [light.ink]: dark.mist, [light.slate]: dark.haze, [light.white]: dark.midnight, [light.copperDeep]: dark.copper, [status.pass]: dark.haze,
  [drawing.hall]: night.hall, [drawing.wet]: dark.navy, [drawing.grid]: night.grid, [drawing.porch]: night.hall, [drawing.court]: dark.navy, [drawing.plot]: dark.navy, [drawing.zone]: night.zone, [drawing.road]: night.road,
  [drawing.bay]: dark.navyLift, [drawing.path]: night.path, [drawing.gatehouse]: dark.navyLift, [drawing.generator]: dark.navyLift, [drawing.water]: dark.navyLift, [drawing.septic]: dark.navyLift, [drawing.outdoorKitchen]: dark.navyLift,
};
