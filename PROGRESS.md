# Progress

Last updated 23 December 2026.

## State

v0.1 is built and passes every test. It has not been pushed or deployed, because the GitHub repository could not be reached from the build session.

| Check | Result |
|---|---|
| Lint, type check, build | Clean |
| Unit tests | 56 of 56 |
| Random briefs | 520, no hard-rule failures, every rejection gives reasons |
| Browser journeys at 360, 390 and 1280 px | 27 of 27 (9 journeys at each size) |
| Lighthouse, mobile, local server | Performance 93 to 100, accessibility 100 |
| axe accessibility scan | No findings on the home, form, options, plan, checks, rooms, saved and rules screens |
| First plans | 0.25 to 0.5 s here, 1.1 to 2.2 s with the processor slowed 6 times |

## Left to do

1. Push `main` to GitHub, make the repository public, set the description and topics.
2. Import it in Vercel (no settings needed), open the live link and run one full journey on it.
3. Put the live link in `README.md`.
4. Tag `v0.1.0` once CI is green.
5. Copy `docs/KNOWN_ISSUES.md` into GitHub Issues.

Suggested description: "Free house concept design tool for Nigerian plots. Enter your land and rooms, get floor plans that fit."
Suggested topics: `nigeria`, `lagos`, `floor-plan`, `house-plans`, `architecture`, `nextjs`, `typescript`, `threejs`.

## For the next session

Read `PLAN.md` for the folder map and `DECISIONS.md` for the reasons. Start v0.2 from `ROADMAP.md`.
