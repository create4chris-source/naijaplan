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

## Where things are

| Folder | What it holds |
|---|---|
| `src/engine` | Data model, templates, search, validation, scoring, checks. No browser code |
| `src/rules/states` | Planning rules, one JSON file per set |
| `src/draw` | Turns a plan into lines and text for SVG, image and PDF |
| `src/export` | PDF and image writers |
| `src/three` | Turns a plan into 3D boxes and roofs |
| `src/components`, `src/app` | Screens |
| `tests` | Unit tests, random briefs, browser journeys |
