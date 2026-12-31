# Progress

Last updated 31 December 2026.

## The landing page, second pass

The owner approved it, and `landing-scroll` was merged into `main` on 31 December 2026.

- The rising house shows one fact at each step (plot size, rooms, built-up area) and three small bars that fill as you scroll. On phones it fills more of the screen.
- A new section, "What it may cost", draws one line through the eight building stages with the price range of each. The figures come from `src/cost` when the site is built. Its line shapes are in `src/hero/line.ts`.
- "What you take away" has no empty gap on wide screens, and "Straight talk" has a full-size heading.
- With text at 200% the landing page scrolled sideways on small phones, and on wide screens when only the text was enlarged. It no longer does. The old test looked before the offline card had grown, so there is now a test that waits for it.
- The README pictures are new. The old ones were older than the tool screens they showed.

| Check | Before | Now |
|---|---|---|
| Lint, type check, build | Clean | Clean |
| Unit tests | 394 of 394 | 396 of 396 |
| Browser tests at 360, 390 and 1280 px | 171 passed, 36 skipped by design | 179 passed, 46 skipped by design |
| Lighthouse mobile, landing page, same hour | 99, 98, 99 | 98, 98, 98 |
| Accessibility score, landing page | 100 | 100 |
| axe scan of the landing page at 320, 390 and 1280 px | Not run | Clean |
| First offline download | 689 KB | 695 KB |
| Rising house, processor slowed 6 times, 1280 px | About 25 ms a frame | About 29 ms a frame |
| Cost section, processor slowed 6 times | None | About 17 ms a frame |

Not checked: real phones, Safari and Firefox.

## Contact, honest Lagos labels and a lost link

- Lagos figures say "Partly checked", because we read them as quotes and not in the full regulation. Plans and check results did not change.
- The foot of the pages says who made this and gives an email address. Every plan and the rules page have an email link too.
- A plan link opened while the form was still starting could be wiped, and the form showed instead. Next.js wrote back the address it had read at the start. On a slowed processor 8 of 14 tries lost the link, and now none do.
- The site now waits for the tests. The test workflow copies `main` to a branch called `live` once every test has passed, and Cloudflare builds `live`. Never push to `live` by hand.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Browser tests at 360, 390 and 1280 px | 171 of 171 |

## Self-contain rooms

The form has a fourth house type: 2 to 8 rooms to let, in a row on the ground floor. Each one has its own front door, kitchen and bathroom, and opens onto a covered walkway. There are four layouts: a row down the side, a row along the road, rooms with windows front and back, and two rows that face a yard.

In Ekiti and Anambra the toilet and the shower are drawn as two rooms, because the regulations ask for it. The cost page shows the total for each room. People can also type "make it 6 rooms" or "change it to self-contain".

| Check | Result |
|---|---|
| Most rooms that fit in Lagos, with septic tank, borehole, tank, generator and 2 cars | 5 on 50 x 100 ft, 7 on 60 x 120 ft, 8 on 100 x 100 ft |
| The same in Ekiti and Anambra | 4 and 3 on 50 x 100 ft, 5 and 5 on 60 x 120 ft, 8 and 8 on 100 x 100 ft |
| 145 random briefs asked for as rooms | Every plan passes every layout rule, every refusal gives a reason |
| 140 older briefs, compared with the version before | The same plans, checks, 3D and quantities. In 11 of them a narrow front door is now drawn with one leaf |

Also fixed on the way: two flats in Ekiti were never checked against the most homes a hectare may hold. They are now, and so is a home with one bathroom where the state wants the toilet apart.

## A shop in front of the house

The extras page has a new choice, "Shop in front". One shop of about 13 x 11 ft stands on the front setback line and opens to the road with a roller shutter. The house is drawn as before, 3 m behind it, so any house type can have one. Customers come in over a paved front of their own. A fence on each side of it keeps them out of the compound, and the family has its own gate, path and car gate. Where the shop stands in front of the door, the path turns.

The shop is in the site plan, the 3D view, the room list, the cost, the PDF and the shared link. People can also type "add a shop" or "remove the shop".

| Check | Result |
|---|---|
| 6 plot sizes, 3 states, 6 homes, with a septic tank (108 tries) | 63 get plans. In Lagos 28 of 36, and none on 40 x 80 ft |
| 120 random homes, each with a shop | Every plan passes every layout rule, every refusal gives a reason |
| 120 older briefs without a shop, compared with the version before | The same plans, checks, 3D and quantities. One check has a new name, "Gap between buildings" |

Also fixed on the way: a typed request such as "make the kitchen wider and add a study" did the first half and dropped the rest without a word. It now says what is left. On a narrow screen the drawing you picked slides into view.

## Two flats in one building

The form has a third house type: two flats, one upstairs and one downstairs. Both flats have the same rooms, so walls stand on walls and pipes run straight down. The stairs are at the front beside a shared entrance, and nobody walks through one flat to reach the other. Bedrooms, en-suites and extras are for each flat. Cars are for both.

A new shape, "Lounge by the garden", puts the living room at the back and the kitchen at the front.

| Check | Result |
|---|---|
| 10 common plot sizes, 3 states, 1 to 4 bedrooms (120 tries) | 98 get plans, 87 of them at least two ideas |
| 120 random flat briefs | Every plan passes every layout rule, every refusal gives a reason |
| 120 older bungalow and duplex briefs, compared with the version before | The same rooms, checks, 3D and quantities. Some best feature and compromise sentences changed |
| Smallest building | 9.12 m wide or 9 m deep. In Lagos that means a plot 50 ft wide |

One wording fix reached every plan: two options with the same share of halls no longer say "very little" and "more".

## Land with uneven sides

The app took every plot for a plain rectangle. Under "Another size" people can now say the sides differ, and type the road, back, left and right sides. Four lengths alone fit many shapes, so the form also asks which corner at the road is square, or for the distance from the front left corner to the back right one. It shows the area that comes out, to compare with the survey plan.

What follows the true shape: setbacks, plot coverage, parking, gate, path, septic tank, fence cost, site plan, 3D and PDF.

| Check | Result |
|---|---|
| 120 random uneven plots, measured again by separate code | No wall over a setback, nothing outside the fence |
| 120 plots much wider at the back than at the road, from 15 ft of road | 73 get plans, 47 get a reason, no broken rule |
| 120 random rectangles, old code against new: plans, checks, site plan, 3D and quantities | The same, byte for byte |
| Unit tests | 270 of 270 |
| Browser tests at 360, 390 and 1280 px | 144 of 144 |
| axe scan of the new form screens | No findings |

Rectangles did not change, so `ENGINE_VERSION` stays at 4.

What it does not do:

- The house stays square to the road. Where both sides lean the same way, a house turned with them would fit better.
- No plots with more than four corners, and no curves. The form says to type the largest four-sided piece inside the boundary.
- No shared walls on uneven land.
- It takes lengths, not the bearings a survey plan gives.

## Fitting every screen and text size

A layout check of the live site found four faults. All four are fixed and live.

| Fault | Now |
|---|---|
| Buttons and tabs cut off when the browser's text is set to 125% or more | Everything fits up to 200% at 360 and 390 px, and at 320 px with normal text. The row of tabs slides when it must |
| Two columns only from 1024 px, with stretched buttons below that | Two columns from 840 px. Two whole plans side by side from 768 px. Dropdowns and main buttons stop at 460 px |
| On a phone held sideways, the bottom bar hid half the drawing | The buttons sit beside the drawing on phones at least 640 px long |
| Many controls 44 px high, and source links 19 px | 48 px or more on the screens the test opens |

`tests/e2e/layout.spec.ts` opens the screens at nine window sizes and six text settings and in the wall and door editor, and names anything cut, split or too small to tap.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 253 of 253 |
| Browser tests at 360, 390 and 1280 px | 141 of 141 |
| axe scan of 19 screen and size pairs | No findings |
| Text size on 13 phone screens at 360, 390, 412 and 430 px, live site against this branch | The same for all 5,904 matched pieces of text |

Plans did not change, so `ENGINE_VERSION` stays at 4. Not tested: a real iPhone or Android phone.

## Homes that share a wall

Small plots used to end in "no plan". The form now asks if the house shares a side wall with a neighbour's: left, right or both. A new narrow shape, "Slim, light front and back", fits a 3-bedroom duplex on land 25 ft wide.

Lagos plots, 1 car, with a visitors' toilet and a store. None of these got a plan before.

| Plot | One shared wall | Two shared walls |
|---|---|---|
| 30 x 60 ft | Nothing | 3-bedroom duplex |
| 25 x 100 ft | Nothing | 3-bedroom duplex |
| 40 x 60 ft | 3-bedroom duplex | 1 or 2-bedroom bungalow, 4-bedroom duplex |
| 30 x 100 ft | 1 or 2-bedroom bungalow, 3 or 4-bedroom duplex | 3 or 4-bedroom duplex |
| 50 x 50 ft | Nothing | 1-bedroom bungalow, only without the toilet and store |
| 25 x 60 ft | Nothing | Nothing |

Shared sides have no windows, doors or eaves, and the cost leaves those eaves out. The checks judge the open side only, and always ask the owner to speak to the planning office and the neighbour first.

| Check | Result |
|---|---|
| 200 random briefs for homes that stand alone, before and after | 159 get the same plans as before, 41 still get none. 8 of the 41 now get advice that works |
| 220 random briefs with a shared wall | 106 get plans, 237 plans in all, and none breaks a hard rule. The slowest answer took 5.7 seconds on our test machine |
| Two cars, as Lagos asks | Fit on every plot and house we tried that fits one |
| Lint, type check, build | Clean |
| Unit tests | 253 of 253 |
| Browser tests at 360, 390 and 1280 px | 123 of 123 |
| axe scan of the 4 changed screens | No findings |

`ENGINE_VERSION` is now 4. Only links with a typed side setback under 0.5 m are flagged, because those walls lost their windows.

## Lost files on weak networks, and the Ekiti rules we missed

After the audit went live, one of 108 browser tests failed on the live site: a script file came back as "not found" once. We dropped each script file once to see what a visitor gets. The form and shared plans looked normal but nothing could be tapped, or stayed empty, until someone reloaded by hand.

Now a small script at the top of every page loads it again, at most twice. If that fails, or 15 seconds pass, a strip says so and offers "Try again".

We also draw and check the parts of Ekiti regulation 35 that we had left out: bathrooms of 2.7 m² and 1.5 m wide, stores of 2.6 m² and 1.2 m wide, and a toilet and bathroom for every 3 main rooms. Merged into `main` on 25 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 242 of 242 |
| Browser tests at 360, 390 and 1280 px, with the live headers | 117 of 117 |
| Each of 14 script files lost once, on 4 pages | All 56 loads recover without help |
| 149 random Ekiti briefs, before and after | 120 get plans, as before. Options went from 337 to 333 |
| 71 random briefs for other places | All the same as before |
| axe scan of the changed screens | No findings |
| First offline download | 642 KB, 5 KB more than before |

`ENGINE_VERSION` is now 3. Old links used to warn everybody. Now only links whose plans can differ do: homes with a septic tank from version 1, and homes in Ekiti from version 1 or 2. In 86 briefs without a septic tank, version 1 and now give the same plans.

## An audit of the whole project

We looked for ways a plan could seem better than it is, and fixed the ones below. Merged into `main` on 25 December 2026.

| What was wrong | What happens now |
|---|---|
| Anambra regulation 4(14) keeps septic tanks and soakaways 1.5 m from any building or fence. We had missed it, and 35 of 41 test plans broke it | None of 40 breaks it. In other states 126 of 183 plans were closer than 1.5 m, now 6, and those get a warning |
| Someone could type a 0 m setback for Lagos and only get a warning that never named the 6 m rule | The check fails and names the rule. The form says so while they type |
| A project file changed by hand could show loose setbacks as "verified" | Those figures show as typed in, and fail where they break a rule. A file with another plot size is refused |
| One damaged saved plan stopped the Saved page from opening, and saving could drop plans it could not read | The others open as usual. Nothing is deleted unless the person asks |
| The home page said every plan "fits the rules" | It says which three states have published rules, and that the rest start from Lagos figures |
| Nothing warned about corner plots, drains and power lines | A note under the road question |
| Prices could be years old with only a date to show it | From 6 months on, the cost tab and the PDF say how old they are |
| Anambra asks for cross-ventilation in every main room. The app could say "pass" with some rooms on one side | A warning that names the rooms |
| The PDF named one regulation for every figure from the same document | It lists them all |
| No content security policy | Added, and the browser tests now run with it |

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 239 of 239 |
| Browser tests at 360, 390 and 1280 px, with the live headers | 108 of 108 |
| 300 random briefs, before and after | Outside Anambra all 193 that got plans have the same houses. In Anambra 38 of 40 do, and nobody lost their plans |
| axe scan of the changed screens | No findings |

The septic tank, soakaway, borehole and water tank can stand in new places, so `ENGINE_VERSION` is now 2 and old links say that the plan may differ.

## Land 50 ft deep, and a faster engine

A 100 x 50 ft plot got no plan, and the app said it was too shallow for any house. A new shape, "Along the road", is one room deep. It gives that plot a bungalow with 1 to 3 bedrooms, and a 120 x 50 ft plot up to 4. A finer search also fits a 2-bedroom bungalow with a shared bathroom on 60 x 60 ft. When the land is too shallow for a duplex, the app now says so and offers a bungalow.

We also fixed the first page of the PDF. When the description of a house shape ran to three lines or more, it was printed over "Best feature".

The engine is faster too. It worked out the same strips of rooms again and again, so now it keeps them. Every plan stays the same. Merged into `main` on 25 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 226 of 226 |
| Browser tests at 360, 390 and 1280 px | 99 of 99 |
| New shapes: 300 random briefs, before and after | All 254 that got plans get the same plans |
| Faster engine: 630 random briefs, before and after | Every answer is the same, also each "no" and its advice |
| Time for 48 random briefs | 41 s before, 28 s now. The slowest took 8.8 s, now 3.9 s |
| First offline download | 628 KB, 2 KB more than before |

These times are from our test computer. A cheap phone will be slower, and we have not timed one.

## Homes for shallow and narrow land

We counted which common plot sizes got a plan. A 60 x 60 ft plot got none, for any house, although the setbacks leave 12.3 x 9.3 m to build on. Our house shapes were too deep, most of them by less than a metre. Three new shapes and a slimmer "Wide front" fix that. "Short and wide" is a duplex with the living room beside the stairs and the dining and kitchen across the back. "Compact, dining behind" is a bungalow for the same land. "Master suite at the back" is a bungalow for plots about 45 ft wide. They are tried only when no other shape fits. The advice after a "no" is better too: it no longer offers the same house twice, and it can suggest fewer bedrooms and fewer bathrooms together. Merged into `main` on 25 December 2026.

| Plot, Lagos rules | Before | Now |
|---|---|---|
| 60 x 60 ft | Nothing | Duplex with 3 to 5 bedrooms, 1-bedroom bungalow |
| 50 x 60 ft | Nothing | 3-bedroom duplex with one en-suite |
| 120 x 60 ft (wide side on the road) | Nothing | Bungalow with 1 to 4 bedrooms, duplex with 3 to 5 |
| 45 x 90 ft | 1-bedroom bungalow, duplex | Also a 2 or 3-bedroom bungalow |

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 214 of 214 |
| Browser tests at 360, 390 and 1280 px | 96 of 96 |
| 300 random briefs, before and after | All 232 that got plans get the same plans. 5 more now get one |
| First offline download | 626 KB, 1 KB more than before |

Still nothing for 50 x 50, 30 x 60 or 25 x 100 ft. The setbacks leave too little, so those need terraces or semi-detached houses, and the rules for those must be checked first.

## Typing a change

"Change this plan" (it used to say "Move walls and doors") has a third side, Type. People write what they want, such as "make the parlour 2 ft wider", "kitchen 12 x 14 ft" or "swap the hinge on the store door". The app moves the wall or door under the same rules as the buttons, and says what else changed. When a name fits several rooms it asks which one. When there is more than one way to do it, "Try another way" shows the next. A request for a different house, such as "add a study" or "5 bedrooms", offers new plans and draws them only after a tap. Merged into `main` on 24 December 2026.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 197 of 197. Typed changes run on 24 random briefs, and every room on 8 more is asked for by name |
| Browser tests at 360, 390 and 1280 px | 93 of 93 |
| axe scan of the typing side at 320, 360, 390, 768 and 1280 px, and a phone held sideways | No findings |
| First offline download | 625 KB, 8 KB more than before |

The same merge fixed an older fault. On a slow connection a choice made on the first step before the script arrived was lost, so someone who picked Ekiti could go on with Lagos. The step is now locked until it is ready.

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

v0.1 is live. Three parts of v0.2 are built: offline use, the naira cost estimate and the cost in building stages. The owner approved the stages, and they went into `main` on 23 December 2026. The code is on GitHub. Cloudflare Pages builds the `live` branch and serves it at https://naijaplan.pages.dev.

A push to `main` goes live about 9 minutes later, once the GitHub tests have passed. If a test fails, the site stays as it is. To go back to the old way, set the production branch to `main` in the Cloudflare Pages settings.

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
