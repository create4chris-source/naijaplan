# Progress

Last updated 23 December 2026.

## The cost in stages, on branch `phased-budget`

The Cost tab and the PDF show the cost in the order a house is built, and how far a sum of money goes. The work is in `src/cost/phases.ts` and `src/components/Cost.tsx`.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 119 of 119 |
| Browser tests at 360, 390 and 1280 px | 60 of 60 |
| axe scan of the Cost tab at 320, 360, 390, 768 and 1280 px | No findings |
| First offline download | 571 KB, 3 KB more than before |

Still to do: a builder or quantity surveyor should check the order of the stages.

## The redesign

All five steps are built. The owner approved it, and `design-v2` was merged into `main` on 23 December 2026.

| Check | Before | Now |
|---|---|---|
| Lint, type check, build | Clean | Clean |
| Unit tests | 86 of 86 | 88 of 88 |
| Browser tests at 360, 390 and 1280 px | 48 of 48 | 57 of 57 |
| Lighthouse mobile, landing page, 3 runs | 89, 93, 88 | 95, 91, 98 |
| Accessibility score, landing page | 100 | 100 |
| axe scan, 12 screens at 390 and 1280 px | Clean | Clean |
| First offline download | 495 KB | 568 KB (limit for this work: 575 KB) |
| Words to read on the landing page | 411 | 203 |

Where things are: colours in `src/theme`, the rising house in `src/hero`, the landing page in `src/app/page.tsx`, the reasons at the end of `DECISIONS.md`.

After a change: `npm run tokens` for colours, `npm run icons` for icons. For `scripts/pictures.mjs` and `scripts/pdf-page.mjs`, build and serve `out` on port 4173 first.

Next: check the hero on a real cheap Android phone and an iPhone, then better 3D.

## State of the live app

v0.1 is live. Three parts of v0.2 are built: offline use, the naira cost estimate and the cost in building stages. The stages are on branch `phased-budget` and wait for the owner's yes before they go into `main`. Next in the plan is furnished interiors, but checked rules for more states would help people more. The code is on GitHub. Cloudflare Pages builds `main` and serves it at https://naijaplan.pages.dev.

Every push to `main` starts a Cloudflare build and goes live in about a minute (first seen working on 23 December 2026). Cloudflare does not wait for the GitHub tests, so keep unfinished work on another branch.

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

1. Set the repository description and topics (text below). This needs the owner's login.
2. Open the live link on a real Android phone and an iPhone. So far only Chromium has been tested.
3. Work through the GitHub Issues, starting with the Lagos rules.
4. Ask a quantity surveyor to correct the price file. `CONTRIBUTING.md` says how.

Suggested description: "Free house concept design tool for Nigerian plots. Enter your land and rooms, get floor plans that fit."
Suggested topics: `nigeria`, `lagos`, `floor-plan`, `house-plans`, `architecture`, `nextjs`, `typescript`, `threejs`.

## For the next session

Read `PLAN.md` for the folder map and `DECISIONS.md` for the reasons. Continue v0.2 from `PLAN.md`.
