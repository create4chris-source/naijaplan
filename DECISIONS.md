# Decisions

Choices made while building v0.1, with the reason for each.

| Decision | Why |
|---|---|
| Static site, no server | Costs nothing to run, works on any host, and the plot details never leave the phone unless the user shares them |
| Layouts come from written templates (rows of rooms) that the code stretches and scores | Predictable and testable. Free-form generation gives strange rooms |
| Room sizes are measured inside the walls | That is the size people can use. Outside walls are drawn 225 mm, inside walls 150 mm |
| Up to three options, sometimes one or two | On tight plots we would rather show one good plan and say so than pad with a mirrored copy |
| Unverified figures give a Warning, never Pass or Fail | We should not tell someone they pass a rule we have not confirmed |
| "Verified" for Lagos means we found the figure quoted from the 2019 regulation | The full PDF was blocked. The app and the docs both say this |
| The house keeps to the setbacks. Parking, generator, tanks and soakaway may sit inside them | The Lagos extracts allow parking there. Users should still confirm the others |
| Septic tank and soakaway are ticked at the start | Most streets have no public sewer, and leaving them out makes a site plan look roomier than it is |
| North can be left as "not sure" | Many people will not know. The drawing then says "North not set" and sun is not judged |
| The share link holds the brief, not the plan | Short enough for WhatsApp. The engine always redraws the same plans. A version number warns when the engine has changed |
| The project file and saved plans hold the whole plan | They must not change when the engine does |
| Our own small PDF writer | Vector drawings to scale in about 30 KB. PDF libraries weigh hundreds of KB |
| Porch supports are missing in 3D, and the outdoor kitchen has no cover | Where supports go is the engineer's decision |
| Barlow typeface, served from our own files | Looks like drawing lettering, stays clear at small sizes, and needs no outside request. SIL Open Font Licence |
| Playwright pinned to 1.63.0 | Matches the browser on the build machine |
| The cost adds up the work in the plan, and does not use a price per m² | Published prices per m² for the same finish run from ₦120,000 to ₦640,000. Prices for a wall, a tile or a window agree far better |
| The cost is always a range, with two figures | A single figure would claim more than these prices can support |
| Groundwork, frame and upper floor are money per m² of floor | Their sizes are the engineer's decision, so the app never counts them |
| A builder's profit and 15% for surprises are in the total | Leaving them out is how cheap-looking estimates happen |
| Cost choices are kept on the phone, and left out of links and WhatsApp messages | A naira figure passed around without its warnings would be read as a quotation |
| Saved plans do not store a cost | It is worked out again each time, so it follows the newest prices |
| Prices say "Published", never "Verified" | They come from sellers' websites, read as search extracts. No official list was found |
| No analytics | Not asked for, and it would add weight and a privacy question |
| Hosted on Cloudflare Pages, built from GitHub | The owner asked for Cloudflare and GitHub, and not Vercel |
| Our own offline worker, about 90 lines, and no library | The site is a fixed list of files, so a list and a cache are enough |
| Pages open from the phone first, and updates wait for a button | Fast on slow data, and a page never mixes two versions |
| 3D is saved only when opened, asked for or installed | It is a third of the total download |
| The update button drops the old worker after 4 seconds | A browser can hold back the switch while an old request is still open |
| The build id comes from the source files | A change to the docs does not make phones download the app again |
