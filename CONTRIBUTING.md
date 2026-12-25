# Contributing

Architects, planners and surveyors: the most useful thing you can do is correct a planning rule or add your state. You can do it on the GitHub website, even on a phone.

## Correct a rule

1. Open the folder [`src/rules/states`](src/rules/states). `lagos.json` covers most of Lagos, `lagos-vi.json` covers Victoria Island, Ikoyi and Lekki, `ekiti.json` and `ekiti-gra.json` cover Ekiti, `anambra.json` covers Anambra, and `other.json` holds the assumptions for every other state.
2. Tap the file, then the pencil icon.
3. Find the rule and change these lines:

```json
"setbackFront": {
  "value": 6,
  "unit": "m",
  "status": "verified",
  "source": "Lagos State Physical Planning Permit Regulations 2019, page 14",
  "url": "https://link-to-the-document",
  "checked": "2026-12-23",
  "note": "Not less than 6 m, including 900 mm of soft landscaping."
}
```

4. Tap "Commit changes", then "Propose changes". GitHub sends it to us for review.

Prefer not to edit files? [Open an issue](https://github.com/create4chris-source/naijaplan/issues/new) with the state, the figure, the page number and a link or photo of the page.

### What the words mean

- `verified`: you have seen the figure in an official document and can link to it. Give the page number.
- `quoted`: you have seen the figure quoted from an official document, but not in the document itself. The app shows it as "Partly checked".
- `unverified`: anything else, including what "everybody knows". Please do not guess. An honest "unverified" is more use than a wrong "verified".
- `checked`: the date you looked, written year-month-day.
- `maxCoverage` is a fraction, so 60% is `0.6`.

## Add a state

1. Copy `lagos.json` to a new file such as `ogun.json`.
2. Change `id`, `state`, `label`, `regulation` and `note`, then every rule. `regulation` finishes the sentence "Figures from ...". Mark any figure you cannot source as `unverified`.
3. In `src/rules/index.ts`, import the file, add it to `RULE_SETS`, remove the state from `STATES_WITHOUT_RULES`, and add it to `MOVED_STATES` so old links still open.

If step 3 is new to you, stop after step 2 and say so in the pull request. We will do it.

Some states have rules others do not, such as the narrowest hall or the smallest store. They are listed as `EXTRA_KEYS` in `src/rules/index.ts`. Leave out the ones your state does not have. When a state asks for larger rooms than we draw, the engine draws them larger by itself.

## Correct a price

Quantity surveyors and builders: the prices are in [`src/cost/prices`](src/cost/prices), in a file named after its month. Edit it the same way as a rule.

```json
"screed": {
  "label": "Floor screed",
  "stage": "finishes",
  "unit": "m2",
  "rate": { "basic": [4000, 4500], "standard": [4000, 4500], "high": [4000, 4500] },
  "status": "sourced",
  "note": "Under the tiles.",
  "sources": [{ "id": "planlab", "says": "₦4,200 per m² in Lagos" }],
  "checked": "2026-12-23"
}
```

- `rate` is the low and high price in naira for one unit, on the Lagos mainland, before the builder's profit.
- `sourced` needs at least one source. Add new ones to the `sources` list at the top of the file, with a link and a date.
- `unverified` is for anything worked out from other figures, or an allowance.
- Prices for the groundwork, the frame and the upper floor stay as money for each m² of floor. Please do not add quantities for them.

## Change the code

```bash
npm ci
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test           # unit tests and 520 random briefs, about 3 minutes
npm run build && npm run test:e2e
```

Rules for the engine:

- No AI model may create a dimension. The same brief must always give the same plans.
- A plan that breaks a hard rule in `src/engine/validate.ts` is never shown.
- After changing a layout, run `npm run render` and look at the pictures in `renders/`. Tests cannot see an awkward hall.
- If a change alters existing plans, raise `ENGINE_VERSION` in `src/lib/share.ts` and add a line to `CHANGED` there for the plans that differ, so only their old links say so.
- Never draw or count foundations, beams, columns, slabs or reinforcement.

By contributing you agree that your work is shared under the MIT licence.
