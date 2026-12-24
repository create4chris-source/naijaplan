# Plan for v0.1

1. Research: rules, other tools, room habits, climate. Done, see docs/RESEARCH.md
2. Data model: one plan object in metres, checked with Zod. Done
3. Layout engine: templates, search, hard rules, scoring, site items, suggestions. Done
4. Planning rules as data files. Done
5. 2D drawings from the plan object. Done
6. App: form, results, plan screen, saved plans, rules page. Done
7. 3D view. Done
8. Exports: PDF, image, project file, link, WhatsApp. Done
9. Tests: unit, 520 random briefs, phone and desktop journeys, Lighthouse. Done
10. Two audit rounds. Done, leftovers in docs/KNOWN_ISSUES.md
11. Launch: public repository, live site, v0.1.0 tag. See PROGRESS.md

## Version 0.2

1. Offline use and installing on the phone. Done
2. Naira cost estimate, with prices in dated data files like the rules. Done
3. Building budget split into phases. Done
4. Furnished interiors. Done

## Version 0.3

1. Asking for room sizes. Done
2. Comparing saved plans. Done
3. Moving inside walls. Done
4. Moving outside walls. Done
5. Placing doors by hand. Done
6. Typing a change. Done

## Where things are

| Folder | What it holds |
|---|---|
| `src/engine` | Data model, templates, search, validation, scoring, checks. No browser code |
| `src/engine/furniture.ts` | Places furniture and fittings in a finished plan. `src/draw/furniture.ts` and `src/three/furniture.ts` draw them |
| `src/engine/edit.ts` | Moves walls by hand, and sets the site out again where the outside changed. `realise.ts` puts the doors and windows back, and `src/components/MoveWalls.tsx` is the screen |
| `src/engine/doors.ts` | Places doors by hand. `src/components/MoveDoors.tsx` is the screen, and `Bench.tsx` holds it, the walls screen and the typing screen, with Undo and Done |
| `src/lib/ask.ts` | Reads a typed change and picks the wall or door to move. `src/components/TypeChange.tsx` is the screen |
| `src/rules/states` | Planning rules, one JSON file per set |
| `src/cost/prices` | Building prices, one dated JSON file. `quantities.ts` measures the plan, `estimate.ts` multiplies, `phases.ts` puts the cost in building order |
| `src/draw` | Turns a plan into lines and text for SVG, image and PDF |
| `src/export` | PDF and image writers |
| `src/three` | Turns a plan into 3D boxes and roofs |
| `src/theme` | Every colour, in `tokens.json`. Run `npm run tokens` after a change |
| `src/hero` | The landing page's rising house: the boxes, the painter and the scrolling stage |
| `src/components`, `src/app` | Screens |
| `src/lib/offline.ts`, `scripts/sw.template.js`, `scripts/offline.mjs` | Offline use, updates and installing |
| `tests` | Unit tests, random briefs, browser journeys |
