# Known issues

Nothing here breaks a hard rule. Each item is also a GitHub Issue.

## Medium

1. **Lagos rules need a line-by-line check.** The figures come from quoted extracts of the 2019 regulation. The app marks them "Partly checked". A planner should compare them with the PDF and add page numbers. Then change `quoted` to `verified` in `lagos.json` and `lagos-vi.json`.
2. **Every state except Lagos, Ekiti and Anambra is unverified.** The app says so, but the numbers may be wrong.
3. **Small plots get little choice.** Land 50 to 60 ft deep, and bungalows on land 45 ft wide, usually get one plan. In Lagos, plots of 25 x 100, 30 x 60, 30 x 100, 40 x 60 and 50 x 50 ft get no house that stands alone. Most of them get one that shares a side wall. 25 x 60 ft still gets nothing, and 50 x 50 ft only a 1-bedroom bungalow with no extras.
   **Shared walls are not confirmed by any rule.** The Ekiti and Anambra regulations say nothing about side setbacks for semi-detached or terrace homes, and we have not read the full Lagos text. A planner should tell us where they are allowed. The app warns on every such plan.
   The fence cost still counts the stretch where the house stands on the boundary, so it is a little high for these homes.
4. **Some briefs get one or two options.** About 1 in 7 accepted briefs in the last count.
5. **Wide bungalows on 100 ft plots have a long hall,** up to 21 m. The compromise line says so.
6. **On recessed long plans the visitors' toilet can be at the far end of the hall.**

7. **Building prices need a quantity surveyor.** They were read as search extracts from sellers' and builders' websites in December 2026. Groundwork, the frame, pipes, wiring, outside doors, wardrobes, the fence, the gatehouse and the outdoor kitchen are our own workings or allowances, marked unverified.
8. **Prices go out of date.** There is no automatic update. The date is shown beside every total, a warning appears after 6 months, and people can raise or lower all prices.

## Low

9. Kitchens in some cross-hall plans are about 9 m². That passes the rule but feels small.
10. Septic tank sizes are a placeholder, not worked out from the number of people.
11. Offline use is tested in Chromium only. On an iPhone, the installed app may not show plans saved in Safari.
12. The plan tab, floor and zoom are not in the link, so a shared link always opens on the ground floor.
13. Tested in Chromium only. Safari on iPhone and older Android browsers need a check on real phones.
14. Letters such as ọ and ṣ in a project name lose their dots in the PDF, because it uses the built-in PDF font. They are correct on screen and in images.
15. Four price areas cover the whole country: Lagos mainland, the Island side, Abuja with Port Harcourt, and everywhere else.
16. The landing page's rising house was timed in Chromium with a slowed processor, not on real phones. Slow devices should fall back to a still picture by themselves.
17. The setback line and the cost line that draw themselves, and the sheets that slide into place, need a browser with scroll timelines. Others show them already in place.
18. The first offline download is 695 KB. There is little room left before it feels heavy on slow data.
19. The order of the building stages follows common practice and two published guides. No builder or quantity surveyor has checked it.
20. "Pipes and fittings" is one price, so toilets and basins are paid for in the pipes stage. Many people buy them later, with the tiles.
21. About 1 in 8 kitchens is drawn without a fridge, because the doors and windows leave no wall for it.
22. Furniture sizes are common shop sizes that we chose. No interior designer has checked the layouts.
23. In 3D, room names can cover small furniture. Turning or zooming the model moves them apart.
24. In Anambra a 50 x 100 ft plot takes only small homes. It is under the state's smallest plot, and the state wants bigger rooms. The app says so.
25. Cars beside the house park one behind another, so the first one in waits for the others. The drive is 2.5 m wide.
26. A room can come out longer than the size asked for, because it fills its strip of the house. A 14 x 16 ft master bedroom may be drawn 14 x 20 ft.
27. A 20 x 22 ft living room only fits in a duplex, on plots about 60 ft wide or more.
28. A link that asks for room sizes shows as broken in an old offline copy of the app, until it updates.
29. The stairs cannot be picked, and a wall moves along its whole length. In a test on 59 plans every living room could be made larger, but not always on the side people want: many houses already stand on the front setback.
30. After a wall moves, a door on it may shift to stay clear of the corner. People can put it back by hand. They cannot add a door, remove one, or make one wider, and windows move by themselves to stay clear of doors.
31. An old offline copy of the app opens a link with moved walls or doors as the plan before they were moved, and may not say so. It cannot open a project file where only doors were moved.
32. Typing a change reads a short list of English words. It does not read Pidgin, Yoruba, Hausa or Igbo yet, and it will miss some ways of saying things. We made up the test sentences ourselves. A hard request can take a few seconds on a slow phone.
33. An old offline copy of the app says that a house on shallow or narrow land does not fit, when someone opens a link to one of the newer shapes. It works after the app updates.
34. The app knows one road. On a corner plot the second road may need its own setback, and people have to type it in. The same goes for drains, canals and power lines.
35. On about 1 plot in 30 the septic tank or soakaway cannot stand 1.5 m from everything. The checks say so. Outside Anambra we have no figure from the state.
36. We do not check Ekiti's rule that a front fence stands 0.9 m inside the boundary. Its rule of a toilet and bathroom in every 3 main rooms can be read in two ways. Below the looser reading the check fails, and between the two it warns.
37. A project file can still be edited to carry other room names or remarks. The rule checks are worked out afresh, but the words are not. A PDF can be edited too, so neither proves anything.
38. People can report a mistake by email or on GitHub. Many families would rather use WhatsApp, and there is no number for that yet.
39. When a script file is lost on a weak network the page loads itself again. A choice made in the first moments, before the page works, cannot be lost, because the form is locked until then. We have only tested this with files we dropped ourselves.
40. Flats come as two only, both with the same rooms. A block of four, or a small flat over a large one, is not possible yet.
41. The upstairs flat has one way out. We found no fire rule for it in Lagos. A planner and the fire service have to say if that is enough.
42. Two flats need a building about 9 m wide, so a 45 x 100 ft plot in Lagos and a 50 x 100 ft plot in Anambra get none.
43. Water, light meters and waste pipes for two families are not drawn or priced apart.
44. We found no Lagos figures for a home with a shop, so the setbacks there are the ones for a home. The office may ask for more.
45. In Anambra a commercial building needs 9 m in front and 6 m at the sides and back. The regulations do not say if that applies to a home with a shop. We use the home figures and say so in the note under that check.
46. There is one shop, of one size, with no toilet. It cannot be moved or made bigger, and on a wide plot it still pushes the whole house back.
47. The price of the roller shutter is our own allowance. We found no published price that gives a size.
48. Customers who drive have nowhere to park on the land. The plan says so.
49. Self-contain rooms stand on the ground floor only. With more than one home upstairs, Anambra and Ekiti ask for two staircases, and we have no layout with two.
50. In a row, only the two end rooms get windows on two sides. The layout with windows front and back fixes that, but it takes more length, so it often does not fit.
51. A self-contain plan in Ekiti nearly always breaks the figure of 36 homes on a hectare. The tenement clause may allow more, but it keeps the ground floor for cars. We cannot say which one an office will use, so the plan shows a warning.
52. We read nothing on self-contain rooms in the Lagos rules. The figures there are the ones for a home, and the parking figure of 2 cars for each home may not be meant for one room.
53. One septic tank of a common size is drawn and priced for all the rooms. An engineer has to work out the real size.
54. Meters, water and waste pipes for each room are not drawn or priced apart.
55. With text at 200% on a small phone, the Saved screen scrolls sideways a little once the app is saved, because of the card about offline use. The landing page had the same fault and is fixed.
56. The cost link on the landing page opens the example plan on its drawing, not on the Cost tab.
