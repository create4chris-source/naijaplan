# Decisions

Choices made while building v0.1, with the reason for each.

| Decision | Why |
|---|---|
| Static site, no server | Costs nothing to run, works on any host, and the plot details never leave the phone unless the user shares them |
| Layouts come from written templates (rows of rooms) that the code stretches and scores | Predictable and testable. Free-form generation gives strange rooms |
| Room sizes are measured inside the walls | That is the size people can use. Outside walls are drawn 225 mm, inside walls 150 mm |
| Up to three options, sometimes one or two | On tight plots we would rather show one good plan and say so than pad with a mirrored copy |
| Unverified figures give a Warning, never Pass or Fail | We should not tell someone they pass a rule we have not confirmed |
| A state gets its own rules only when the engine can draw to all of them | Correct setbacks with a kitchen that is too small would still be a plan the office refuses |
| State rules can raise the engine's room sizes but never lower them | A looser state still gets comfortable rooms, and plans in other states stay the same |
| A shared side wall is asked for, never assumed | No rule we read says where it is allowed, and the neighbour has to agree. We offer it when nothing else fits, with a warning |
| No window or door within 1.5 m of a side boundary with less than 0.5 m left open | It would look into the neighbour's wall. This also covers a side setback that someone typed as 0 |
| The roof of a home with a shared wall runs from side to side | Rain goes to the front and the back, never onto the neighbour |
| A shared wall cannot be moved by hand | Moved out it is on their land. Moved in it leaves a strip nobody can reach |
| At most three plans in one comparison | A fourth column does not fit a 360 px phone without breaking words |
| People pick room sizes from a short list, always as "at least" | Every size on the list has been drawn on a real plot, so nobody is offered one we cannot reach. Typing any number would give more failures than plans |
| A plot under the state's smallest size is a warning, not a fail | Many older plots are smaller, and only the office can say if one can be built on |
| Where a regulation contradicts itself, use the stricter figure and say so | Ekiti gives 30% and 50% coverage for GRAs. A plan that meets 30% meets both |
| Lagos figures say "Partly checked", not "Verified" | We found them quoted from the 2019 regulation. The full PDF was blocked. They still pass and fail plans like a verified figure, because they do come from the regulation |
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

## The redesign (branch `design-v2`)

| Decision | Why |
|---|---|
| All colours live in `src/theme/tokens.json`. A script writes the CSS from it, and a test fails if a colour is typed anywhere else in `src` | The same colours were copied into about ten files, and would drift apart again |
| A few extra tones were added next to the ones in the brief (hairlines, washes, pressed copper, model and hero tones) | Layers need steps between page and sheet. Text and controls use only the checked colours |
| One Plus Jakarta Sans file of 19 KB, cut to Latin, ₦ and the dotted Nigerian letters | Smaller than loading several subsets. The typeface has no Hausa hooked letters (ɓ ɗ ƙ ƴ), so those fall back to Arial |
| Barlow is no longer loaded ahead of time | It is only used inside drawings |
| Cost stays as a fifth tab, and Building prices as a page | They were not in the brief, but removing them would lose a feature |
| The rough cost moved from the result cards into Compare | The brief lists what a card may show. The range and its price date stay together in the table |
| "Save here" is a button beside the plan's name. Copy link, Image and Project file are under More | Saving is used most, and it needs one tap |
| Phones show no "Zoom out" button | Pinch, double tap and "Fit" do the same. The row would not fit at 360 px |
| Results are side by side from 1024 px | Below that the drawings are too small to compare |
| The Lagos note folds away behind "What could change this". Notes on unverified states never fold | A warning must not hide behind a tap |
| The roof is slate blue, not copper | Copper means "act here" |
| The hero uses the first 50 x 100 ft example, and a flat (orthographic) view | One roof shape, no overlapping roofs, and the plan on the ground can be moved with one CSS transform |
| The order the hero's walls are painted in is worked out when the site is built | The phone only draws. It takes about 1 ms a frame, or 4 to 6 ms with the processor slowed 6 times |
| Walls are pushed out by a third of a pixel instead of outlined | It hides the seams, and an outline took five times as long to paint |
| Slower phones get a less sharp hero, then a still picture | The page times one hard frame before anyone scrolls. It never changes the layout during scrolling |
| The hero follows the scroll exactly, with no smoothing | Smoothing would make the page feel slower than the finger |
| The landing drawings sit in `/drawings.svg`, and the page points to them | Written into the page they were stored four times, which added 60 KB to the offline download |
| Section movements use the browser's own scroll timelines | No library. A browser without them shows everything in place |
| The setback line animates `stroke-dashoffset`, which is not a cheap property | The brief asks for it. It is one short path, and it only runs while that section is on screen |
| The headline takes three lines on a phone | The brief fixes both the words and the size |
| The picture of the PDF on the landing page is a real export, made by `scripts/pdf-page.mjs` | It must be run again if the PDF layout changes |
| The impeccable review was done in one pass, without its two helper agents | Helpers were not asked for. Its automatic checker found nothing |

## The landing page, second pass (branch `landing-scroll`)

| Decision | Why |
|---|---|
| Each step of the rising house has one fact: plot size, rooms, built-up area | They are measured from the example plan when the site is built, so they cannot drift from the drawing |
| "Rooms" counts living rooms, dining rooms, kitchens, bedrooms, lounges, studies and prayer rooms. Bathrooms are counted apart. Halls, stores and the visitors' toilet are left out | It is how people count rooms when they talk about a house |
| Phones held upright see the house a little more from the front and from higher up | The old view was wide and low, and left the middle of the screen empty |
| The cost section is the only other big moment on the page | Two are enough. The other sections stay still, apart from the small movements they already had |
| The cost line is pale, not copper | Copper means "act here" or the setback line |
| The cost section is not pinned, and it uses no script | On a phone a plain list that draws itself is easier to read. A browser without scroll timelines shows it all in place |
| The figures come from the same code as the Cost tab, when the site is built | A typed price would go out of date. A test compares the two |
| The page says how many stages rest mostly on prices we could not verify | A neat total looks more certain than it is |
| The link opens the example plan, and the page says to tap Cost | The Cost tab has no address of its own. Adding one means changing the plan screen and its links |
| On a wide screen the WhatsApp message stands under the heading. On a phone it lies over the foot of the PDF page | It fills the gap between the heading and "Works with no network" without new words |
| "Straight talk" has the same large heading as the other sections | It holds the safety message, so it must not look like the least important part |
| The fixes for very large text are on the landing page only | The Saved screen shares the offline card, and it was outside this work. See `docs/KNOWN_ISSUES.md` |

## The cost in stages

| Decision | Why |
|---|---|
| The Cost tab and the PDF show stages in building order. The Prices page still groups by trade | Two breakdowns of one total on the same screen would confuse people. A price list is easier to check by trade |
| Each stage carries its share of the builder's costs and the 15% for surprises | A stage must be the money to have in hand, and the stages must add up to the total |
| A duplex is split at the decking, using the walls that are really upstairs | It is a common place to pause, and walls with decking is the largest stage |
| The first stage is called "Groundwork", and the screen says it is the foundation | The PDF never uses structural words, so nobody takes it for an engineer's drawing. A test guards this |
| "Covered" means covered at the higher prices. "Maybe" means only at the lower ones | Running out halfway costs more than waiting |
| The money is compared with the rounded figures on screen | ₦20m should cover a stage shown as "to ₦20m" |
| "Do the fence first" also moves the gate and the borehole. It is off at the start | Guides suggest both before building, but the land may be fenced already. The total never changes |
| The money someone types stays on their device. It is not in links, messages, the PDF or project files | Those are sent to builders, who should not see the budget |
| No saving plan by month yet | It would need a guess about how fast prices rise |

## Furniture

| Decision | Why |
|---|---|
| Furniture is worked out from the finished plan and never saved | Old links and project files get it too, and the plans themselves do not change |
| Beds are named by mattress size in feet, such as 6 x 6 ft | That is how they are sold here |
| Nothing is placed in a door's way, and there is always a way at least 55 cm wide from door to door | Furniture that blocks a door would make a good plan look bad, or hide a bad one |
| Wardrobes, shelves and fridges are kept off windows | They would block light and air |
| A bedroom gets a smaller bed only when that makes room for a proper wardrobe | People need both |
| When nothing fits, the item is left out | An honest gap says more than a squeezed-in fridge |
| Furniture is on at the start, with one button to hide it. The PDF and the image follow the button | Most people read a room by its furniture. An architect may want it bare |
| The small pictures and the landing page show fittings only | Furniture is too fine to read at that size, and it would add weight |
| Room names move to empty floor, and shrink a little if they must | A name on top of a bed is hard to read |
| 3D shows furniture only with the roof off, on the floor you can see into | It is hidden otherwise, and phones would still have to draw it |
| No furniture in the cost | The estimate already says so. Kitchen worktops and wardrobes were priced before and have not changed |

## Moving walls

| Decision | Why |
|---|---|
| Outside walls move too, and the site is checked again after each move | Many living rooms could only grow outwards. Setbacks, coverage and the gap to the boys' quarters are the same hard rules as before |
| An outside wall moves as one flat face, with the floor above or below where they line up | Moving part of it would leave a step in the roof and a floor with nothing under it |
| Cars and tanks stay put unless the house reaches them or their safe gaps get worse. Then the whole site is set out again | People should see the change they made and nothing else |
| The screen offers an inside wall first | It changes the least |
| Where the doors jam at one size but work a little further on, the wall steps past that size and says so | Otherwise it would look like the end of the road when it is not |
| A straight run of wall moves as one piece, with every room along it | Moving part of it would leave a step in the wall that nobody asked for |
| Moved plans pass the same hard rules and room sizes as plans we draw | A plan people changed is still a plan they take to an architect |
| When a wall cannot go as far as asked, it goes as far as it can and says what stopped it | "No" does not help. The size that works does |
| Doors stay where they were unless the wall under them has gone | People should see the change they made and nothing else |
| The plan is always worked out again from the first drawing and the list of moves | A link, a file and a saved plan then agree to the centimetre |
| A saved plan also keeps the first drawing | People can go back to it, even after the engine changes |
| The link lists the moves after `&m=`. It does not raise `ENGINE_VERSION` | Plans without moved walls are the same as before |
| A room, a wall and one size, with no dragging | A finger covers the wall it drags, and one pixel on a phone is about 5 cm |
| Sizes show in metres with feet beside them, and people can type either | The drawing is in metres, but rooms are talked about in feet |
| Shapes for shallow and narrow land are tried only when no other shape fits | Every plan and link people already have stays the same |
| Typed changes are read by a list of words in the app, not by an AI model | It is free, works offline, sends nothing anywhere, and gives the same answer every time. An AI would read more sentences but needs a server, a key and money for each request |
| A typed request for a different house offers new plans and waits for a tap | New plans start without the walls and doors people moved |
| "Bigger" with no number means 30 cm, about 1 ft | Small enough to try again, big enough to see |
| A door slides, swaps its hinge or opens the other way, but always joins the same two rooms | New doors between other rooms could lead through a bedroom or leave a room with no way in |
| A placed door comes first and the others make way | The person chose it. The screen says which doors moved |
| A door keeps its distance from the corner of its room | It stays in place when a wall moves later |
| Doors have their own part of the link, `&d=` | Links with moved walls stay as they were |
| The wall jumps to its place with no animation | People tap many times in a row, and movement would slow them down |
| A typed figure looser than a confirmed rule fails the check, even if the family has a reason | The office may agree to less, but the plan must not look as if it meets the regulation |
| Septic tank and soakaway keep 1.5 m from buildings and the fence in every state | It is the one Nigerian figure we found. A must in Anambra, a strong wish elsewhere |
| Saved plans we cannot read stay in storage | They may come from a newer version, and they belong to the person |
| A page that loses a script file reloads itself at most twice, then asks | Reloading for ever would eat data. A page that already works is never reloaded |
| The reload script is added to the finished pages by `scripts/offline.mjs`, not in the layout | It must run before anything else, and in the layout it cost 18 KB or more of extra files |
| Old links warn only when their plans can really differ | A warning on every old link teaches people to ignore it |

## Screen and text sizes

| Decision | Why |
|---|---|
| The plan and its buttons sit side by side from 840 px | Google's Material 3 guide puts two panes there. Result cards still wait for 1024 px, because three drawings need more room |
| Width breakpoints are in rem | Someone who sets larger text gets the phone layout sooner, so words still fit |
| Below 640 px long, a phone held sideways keeps the bottom bar | There is no room for a side panel, so the bar is only made thinner |
| Controls are 48 px high | Google asks for 48 and Apple for 44. One size passes both |
| At very large text some headings stop growing, and "Download PDF" becomes "PDF" | A whole word in slightly smaller letters is easier to read than a split one. Screen readers still hear the full name |

## Land with uneven sides

| Decision | Why |
|---|---|
| Four lengths plus one more fact, and never a guess | Four lengths can be pushed into many shapes, like a picture frame with loose corners |
| The form shows the area | Every survey plan states it, so a wrong number is easy to catch |
| The house goes in the largest square-cornered part inside the setbacks. If nothing fits there, a wider part and a deeper part are tried | The room layouts are made for a rectangle, so they did not need to change |
| Setbacks are measured square to each boundary, from the nearest corner of the house | That is the real gap. Straight left or right gives a larger figure on a slanted side |
| When someone moves an outside wall, the true boundary is the limit, not the part we chose | The land beyond it is theirs to use |
| The link holds the four sides: `50x100x48x92lft` is road, left, back, right, and a square left corner | Old links stay as they were |
| Four sides that make a rectangle become a plain rectangle | Both ways of typing it then give the same plans and the same link |
| Two flats only, not four | The Anambra (4(9)) and Ekiti (35(12)) rules ask for two staircases when more than one home is above the ground floor. We have no layout with two |
| Both flats have the same walls | Walls above walls and pipes above pipes cost less and leak less. People can still move an inside wall in one flat |
| The shared stairs are at the front, beside an open entrance | Each family has its own front door, and nobody passes through the other home |
| The upstairs flat has no back door | There is nothing outside it to step on. The checks say it has one way out |
| Where no stair rule was found, the check is a warning | Silence in our notes is not a permission |
| Changing to flats drops a shared side wall, and the form says so | We have no flats with a blank side yet |
| The shop is a building of its own, 3 m in front of the house | Every house shape works behind it with no change, and smoke, noise and customers stay out of the home. A shop inside the house would need new shapes |
| The shop stands on the front setback line, not at the fence | Many shops in Nigeria stand at the fence. The regulations we read ask for a setback, so we keep to it |
| Land with a shop uses the mixed-use figures where a state has them | Ekiti 17(1)(d) takes the average of the home and shop setbacks. Anambra 14(4) allows 40% coverage. Of two Anambra figures we use the lower |
| "Shop on a home plot" is always a warning | Both regulations decide each shop on its merits, so no drawing can pass by itself |
| Self-contain rooms are 2 to 8, on the ground floor | Above 8 homes Anambra 7(c) asks for a town planner's report. Upstairs rooms would need two staircases |
| Every room has windows and a front door on open air. No dark hall with rooms on both sides | Rooms on a middle hall get air from one side only and share one way out |
| The toilet and the shower are two rooms in Ekiti and Anambra | Ekiti 35(5)(ii) and Anambra 4(5) ask for it where a home has only one of each. The rule was missing for houses with one bathroom too, and is now a warning there |
| Homes for each hectare and rooms to let are warnings, not failures | The rules allow exceptions that only the office can grant |
| Parking for self-contain rooms is a warning when it is short | The figures were written for whole homes. On a 50 x 100 ft plot 2 cars for each room would leave no room to build |
| Changing from a house to rooms and back brings the house back | One wrong tap should not lose the bedrooms and extras someone chose |
| The cost for each home is shown for flats and rooms | People who build to let compare it with the rent |
| A front door 0.9 m wide is drawn with one leaf | The space for it was always kept for one leaf. The drawing showed two of 45 cm |
| One shop, one size | It keeps the choice to one tap. A second shop leaves no road front for the family on a 50 ft plot |
