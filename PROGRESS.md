# Progress

Last updated 24 December 2026.

## Typing a change

"Change this plan" (it used to say "Move walls and doors") has a third side, Type. People write what they want, such as "make the parlour 2 ft wider", "kitchen 12 x 14 ft" or "swap the hinge on the store door". The app moves the wall or door under the same rules as the buttons, and says what else changed. When a name fits several rooms it asks which one. When there is more than one way to do it, "Try another way" shows the next. A request for a different house, such as "add a study" or "5 bedrooms", offers new plans and draws them only after a tap. It is on the branch `type-changes` and waits for the owner to approve it.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 197 of 197. Typed changes run on 24 random briefs, and every room on 8 more is asked for by name |
| Browser tests at 360, 390 and 1280 px | 93 of 93 |
| axe scan of the typing side at 320, 360, 390, 768 and 1280 px, and a phone held sideways | No findings |
| First offline download | 625 KB, 8 KB more than before |

The same branch fixes a fault that is on the live site. On a slow connection a choice made on the first step before the script arrived was lost, so someone who picked Ekiti could go on with Lagos. The step is now locked until it is ready.

Still to do: see what real people type, and add the words we miss. Try it on a real phone.

## Placing doors

"Move walls and doors" has a Walls and a Doors side. People pick a door from a list or tap it on the drawing. They slide it with the arrows or type how far it is from the corner, swap its hinge, or make it open the other way. A back door can go on another outside wall. The door always joins the same two rooms. Doors in the way move over, and the screen says so. The change goes into the link as `&d=`, and into the file, the saved plan, the PDF, 3D and the checks. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 181 of 181, with doors moved on plans from 24 random briefs |
| Browser tests at 360, 390 and 1280 px | 87 of 87 |
| 50 random briefs with no doors moved, before and after | The same plans, and the same result for every wall move |
| axe scan of both sides at 320, 360, 390, 768 and 1280 px, and a phone held sideways | No findings |
| First offline download | 617 KB, 5 KB more than before |

Still to do: try it on a real phone.

## Moving outside walls

"Move walls" now moves every wall except the stairs' own and a court's. Moving an outside wall makes the house larger or smaller. The whole flat face moves, with the floor above or below where the two stand on one line. The wall stops at the setback, the plot coverage limit and 3 m from the boys' quarters. Cars, tanks and the rest stay where they were if they still fit, and are set out again if not. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 171 of 171 |
| Browser tests at 360, 390 and 1280 px | 84 of 84 |
| 200 random briefs with no walls moved, before and after | The same 461 plans, drawn about 18% faster |
| 3,039 single moves of inside walls, before and after | The same plans, so links people have shared still hold |
| Living rooms that can grow, on 59 plans | 59 of 59. It was about 6 in 10 |
| axe scan of the editor at 320, 360, 390, 768 and 1280 px, and a phone held sideways | No findings |
| First offline download | 612 KB, up from 587 KB. The plan screen now loads the code that sets out the site |

Still to do: try it on a real phone.

## Moving inside walls

On the Plan tab, "Move walls" opens the drawing on the whole screen. People pick a room and one of its walls, then tap plus or minus, or type a size in metres or feet. The wall stops before a room gets too small or a door no longer fits, and the screen says why. The change goes into the link, the project file, the saved plan, the PDF, 3D, the checks and the cost. The work is in `src/engine/edit.ts` and `src/components/MoveWalls.tsx`. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 165 of 165, with walls moved on plans from 40 random briefs |
| Browser tests at 360, 390 and 1280 px | 81 of 81 |
| 60 random briefs with no walls moved, before and after | The same plans, byte for byte |
| axe scan at 320, 360, 390, 768 and 1280 px, and a phone held sideways | No findings |
| First offline download | 587 KB, 11 KB less than before |

## Comparing saved plans

On the Saved page, people tick two or three plans and see them in one table: house, plot, rules, built-up area, main room sizes, checks and rough cost. The table on the results page has the room sizes too. What the plans share is left out. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 153 of 153 |
| Browser tests at 360, 390 and 1280 px | 75 of 75 |
| First offline download | 598 KB |

## Asking for room sizes

People can ask for a living room, kitchen, master bedroom or other bedrooms of at least a size they choose, in feet. Only plans that reach the sizes are shown. The sizes travel in the link and the project file, and appear in the checks and the PDF. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 152 of 152, with 100 random briefs that ask for sizes |
| Browser tests at 360, 390 and 1280 px | 72 of 72 |
| 120 random briefs with no sizes asked, before and after | The same plans, byte for byte |
| First offline download | 603 KB, 14 KB more than before |

## Checked rules for Anambra

Anambra has its own rules from the 2015 state regulations. A state file can now ask for larger rooms, wider halls, deeper stairs, higher ceilings, a store, more toilets, a different setback on each side, and cars beside or behind the house. The engine draws to all of these. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 143 of 143, with 80 random Anambra briefs |
| Browser tests at 360, 390 and 1280 px | 69 of 69 |
| 150 random briefs in Lagos, Ekiti and an unchecked state, before and after | The same plans, byte for byte |
| First offline download | 589 KB, 14 KB more than before |

Next: check the Lagos figures against the full PDF, once someone can download it.

## Checked rules for Ekiti

Ekiti now has its own setbacks and coverage, read from the 2017 state regulations, with a second set for GRAs. Old Ekiti links still open and say the plan may differ. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 135 of 135 |
| Browser tests at 360, 390 and 1280 px | 66 of 66 |
| First offline download | 575 KB |

## Furnished interiors

Every plan is drawn with furniture at real sizes, in 2D, 3D and the PDF. One button hides it. The Rooms tab lists what fits in each room. The work is in `src/engine/furniture.ts`. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 129 of 129 |
| Browser tests at 360, 390 and 1280 px | 63 of 63. The new test failed at first because of a mistake in the test, and passed once that was fixed |
| Plans from 40 random briefs | A bed in every bedroom, sofas in every living room, a table in every dining room, no blocked doors |
| First offline download | 582 KB, 11 KB more than before |

Still to do: look at it on a real phone, and ask an interior designer about the layouts. With this, every part of v0.2 is built. Next is checked rules for more states, or v0.3.

## The cost in stages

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

v0.1 is live. Three parts of v0.2 are built: offline use, the naira cost estimate and the cost in building stages. The owner approved the stages, and they went into `main` on 23 December 2026. The code is on GitHub. Cloudflare Pages builds `main` and serves it at https://naijaplan.pages.dev.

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
