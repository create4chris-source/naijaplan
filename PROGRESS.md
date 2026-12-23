# Progress

Last updated 23 December 2026.

## State

v0.1 is live. The first part of v0.2, offline use, is built. Next is the naira cost estimate. The code is on GitHub. Cloudflare Pages builds `main` and serves it at https://naijaplan.pages.dev.

Pushes do not start a Cloudflare build yet. The likely cause is that the Cloudflare Workers and Pages app on GitHub has no access to this repository. Until that is fixed, start each build from the Cloudflare dashboard.

Vercel is not used. `vercel.json` only switches off builds from an unused Vercel project. Delete the file once that project is deleted.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 56 of 56 |
| Random briefs | 520, no hard-rule failures, every rejection gives reasons |
| Browser journeys at 360, 390 and 1280 px | 45 of 45 (15 at each size, 6 of them with the server switched off or changed) |
| Lighthouse, mobile, local server | Performance 93 to 100, accessibility 100 |
| Live site, v0.1 journeys | 27 of 27 |
| Lighthouse, mobile, live site | Performance 95 to 98, accessibility 100 |
| axe accessibility scan | No findings on the home, form, options, plan, checks, rooms, saved and rules screens |
| First plans | 0.25 to 0.5 s here, 1.1 to 2.2 s with the processor slowed 6 times |

## Left to do

1. On GitHub, open Settings, Applications, Cloudflare Workers and Pages, Configure, and add `naijaplan`.
2. Set the repository description and topics (text below). This needs the owner's login.
3. Open the live link on a real Android phone and an iPhone. So far only Chromium has been tested.
4. Work through the GitHub Issues, starting with the Lagos rules.

Suggested description: "Free house concept design tool for Nigerian plots. Enter your land and rooms, get floor plans that fit."
Suggested topics: `nigeria`, `lagos`, `floor-plan`, `house-plans`, `architecture`, `nextjs`, `typescript`, `threejs`.

## For the next session

Read `PLAN.md` for the folder map and `DECISIONS.md` for the reasons. Start v0.2 from `ROADMAP.md`.
