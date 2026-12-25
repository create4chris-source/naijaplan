# NaijaPlan

Draw the house your plot can take. Enter the size of your land and the rooms you want, and get up to three floor plans that fit, with setbacks and coverage checked. Free, no account, works on a phone.

![Three floor plans for a 60 x 120 ft plot in Lagos](docs/images/options.png)

> **Concept design only. Not for construction or approval. Must be reviewed and prepared by a registered architect and structural engineer.**

**Live demo:** https://naijaplan.pages.dev

## What it does

| | On the phone | | |
|---|---|---|---|
| <img src="docs/images/phone-house.png" width="240" alt="The landing page, where a plan rises into a house"> | <img src="docs/images/phone-plan.png" width="240" alt="Ground floor plan with dimensions"> | <img src="docs/images/phone-walls.png" width="240" alt="Moving the wall between the kitchen and the store"> | <img src="docs/images/phone-3d.png" width="240" alt="The same house in 3D"> |

- Fits bungalows (1 to 4 bedrooms) and duplexes (3 to 5 bedrooms) on any rectangular plot, in feet or metres.
- Draws two flats in one building, one upstairs and one downstairs, with 1 to 4 bedrooms each.
- Draws 2 to 8 self-contain rooms to let. Each has its own front door, kitchen and bathroom.
- Adds a shop that opens to the road, with the home behind it.
- Draws homes for shallow and narrow land too, such as a duplex on 60 x 60 ft or a 3-bedroom bungalow on 45 x 90 ft.
- Lets you ask for a living room, kitchen or bedrooms of at least a size you choose, such as 16 x 18 ft.
- Gives options that differ in idea, such as compact, garden court, or long and narrow. Each one states its best feature and its main compromise.
- Places the BQ, gatehouse, parking, generator, borehole, tank, septic tank and soakaway on the site plan.
- Shows every check as Pass, Warning or Fail, with the source of the figure.
- Gives a rough building cost in naira for each plan, as a range, with every price and its source listed. You can change the finish and the prices.
- Lets you move walls by a tap or an exact size, in metres or feet, inside the house or on its outside. A wall stops before a room gets too small, a door no longer fits or the house crosses a setback, and the app says why.
- Lets you place doors: slide one along its wall, swap its hinge, or make it open the other way. Doors in the way move over.
- Lets you type a change, such as "make the parlour 2 ft wider" or "add a study". It reads a short list of words on your phone. It is not an AI, and nothing you type is sent anywhere.
- Draws furniture at real sizes on the plan and in 3D, so you can see whether the bed and the sofas fit. You can hide it.
- Splits that cost into building stages, from the foundation to the compound, and shows how far the money you have now would go.
- Exports a PDF to scale, an image, and a project file you can open again. A link or WhatsApp message rebuilds the same plan.
- Compares two or three saved plans side by side: rooms, plot, checks and rough cost.
- Works with no network after the first visit, and installs on the home screen.
- Says why when the rooms do not fit, and offers the closest brief that does.

## Quick start

You need Node 20.9 or newer.

```bash
git clone https://github.com/create4chris-source/naijaplan.git
cd naijaplan
npm install
npm run dev
```

Open http://localhost:3000. There are no keys or settings. `npm run build` writes a static site to `out/`, which any web host can serve.

## How the engine works

1. The setbacks come off the plot. What is left is the area the house may use.
2. Written templates arrange the rooms in rows: living rooms, hall, bedrooms, wet rooms. The code tries hundreds of row orders and widths.
3. The best candidates get walls, doors, windows and stairs.
4. Each plan has to pass every hard rule: no overlaps, nothing over the setbacks, every room reachable, a window for every bedroom, living room and kitchen, no bedroom reached through another, and room for each door to swing.
5. Plans that pass are scored on air flow, west sun, hall length, wet rooms sharing walls, and the distance from the generator to bedrooms.
6. The best plan from each idea goes forward, and the top three are shown.

Walls you move by hand go through the same hard rules. The link lists the moves, so it gives the same plan on any phone.

It is plain TypeScript in [`src/engine`](src/engine). No AI model makes any dimension, and the same brief always gives the same plans. The 2D drawing, 3D view, areas and PDF are all worked out from one plan object in metres.

## How the rough cost works

The app measures the plan (wall area, roof, tiles, doors, wet rooms, fence) and multiplies by the prices in [`src/cost/prices`](src/cost/prices). It then adds a builder's profit and 15% for surprises. The answer is always a range, with the month of the prices beside it. You can change the finish, the kind of land, who runs the work, and raise or lower every price. It is not a quotation.

## How offline use works

`npm run build` ends by listing the finished files and writing `out/sw.js` from [`scripts/sw.template.js`](scripts/sw.template.js). On a first visit the phone saves the whole app, about 642 KB. The 3D code is another 250 KB, so it is saved when someone opens the 3D view, asks for it, or installs the app. A new version downloads only the files that changed and waits for the person to press "Update now".

## Tests

`npm test` runs the unit tests and 520 random briefs. Every plan that comes back must pass every hard rule, and every rejection must give reasons. `npm run test:e2e` runs the full journey at 360 px, 390 px and desktop width.

## Limits

- Lagos figures come from quoted extracts of the 2019 state regulations. We have not read the full PDF, so the app marks them "Partly checked". Confirm them with your LASPPPA district office.
- Ekiti and Anambra figures come from the 2017 and 2015 state regulations, with the page number beside each one.
- Every other state starts from unverified assumptions, which you can edit in the form.
- Plots with four sides, square or uneven. No curved sides and no more than four corners. On uneven land the house is drawn square to the road, and it cannot share a wall. On other land houses stand alone, or share a side wall on one side (semi-detached) or both (terrace). We found no rule that says where shared walls are allowed, so every such plan carries a warning.
- The cost is a rough range from prices published online, some of them unverified. A quantity surveyor has not checked them.
- No structure, drainage design or soil advice.

The full list is in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md), and the sources are in [docs/RESEARCH.md](docs/RESEARCH.md).

## Help us

Architects and planners can correct a rule or add a state from the GitHub website without writing code. Start with [CONTRIBUTING.md](CONTRIBUTING.md). What comes next is in [ROADMAP.md](ROADMAP.md).

## Licence

MIT, Copyright (c) 2026 Christian Ekong. The typefaces are under the SIL Open Font Licence: Plus Jakarta Sans by Tokotype ([licence](src/app/fonts/OFL-PlusJakartaSans.txt)) and Barlow by Jeremy Tribby ([licence](src/app/fonts/OFL-Barlow.txt)).
