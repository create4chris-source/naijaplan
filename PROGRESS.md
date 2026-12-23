# Progress

Last updated 23 December 2026.

## State

v0.1 is live. Two parts of v0.2 are built: offline use and the naira cost estimate. Next is the phased building budget. Costs are already grouped by stage (`stages` in `src/cost/estimate.ts`), so it can start from there. The code is on GitHub. Cloudflare Pages builds `main` and serves it at https://naijaplan.pages.dev.

Pushes do not start a Cloudflare build yet. The likely cause is that the Cloudflare Workers and Pages app on GitHub has no access to this repository. Until that is fixed, start each build from the Cloudflare dashboard.

Vercel is not used. `vercel.json` only switches off builds from an unused Vercel project. Delete the file once that project is deleted.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 86 of 86 |
| Random briefs | 520, no hard-rule failures, every rejection gives reasons |
| Browser journeys at 360, 390 and 1280 px | 48 of 48 (16 at each size, 6 of them with the server switched off or changed) |
| Lighthouse, mobile, local server | Performance 93 to 100, accessibility 100 |
| Live site, journeys with the cost estimate | 30 of 30. A run in the first minute after the deploy had 3 blank pages. We could not repeat it in 102 later loads |
| Lighthouse, mobile, live site | Performance 93 to 98, accessibility 100 |
| axe accessibility scan | No findings on the home, form, options, plan, checks, rooms, cost, saved, rules and prices screens |
| First plans | 0.25 to 0.5 s here, 1.1 to 2.2 s with the processor slowed 6 times |

## Left to do

1. On GitHub, open Settings, Applications, Cloudflare Workers and Pages, Configure, and add `naijaplan`.
2. Set the repository description and topics (text below). This needs the owner's login.
3. Open the live link on a real Android phone and an iPhone. So far only Chromium has been tested.
4. Work through the GitHub Issues, starting with the Lagos rules.
5. Ask a quantity surveyor to correct the price file. `CONTRIBUTING.md` says how.

Suggested description: "Free house concept design tool for Nigerian plots. Enter your land and rooms, get floor plans that fit."
Suggested topics: `nigeria`, `lagos`, `floor-plan`, `house-plans`, `architecture`, `nextjs`, `typescript`, `threejs`.

## For the next session

Read `PLAN.md` for the folder map and `DECISIONS.md` for the reasons. Continue v0.2 from `PLAN.md`.
