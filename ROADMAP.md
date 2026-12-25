# Roadmap

Version 0.1 covers detached bungalows (1 to 4 bedrooms) and duplexes (3 to 5 bedrooms) on rectangular plots. Later versions add shared walls, uneven plots and two flats in one building.

| Version | Planned |
|---|---|
| 0.2 | Works offline and installs on the phone (done). Naira cost estimate (done). Building budget split into stages (done). Furnished interiors (done) |
| 0.3 | Asking for room sizes (done). Moving inside and outside walls by exact dimensions (done). Placing doors by hand (done). Typing a change (done). Comparing saved plans (done) |
| 0.4 | House shapes for shallow and narrow plots (done). Semi-detached and terrace homes (done). Plots with four uneven sides (done). Two flats, one up and one down (done). A shop in front of the house (done). Self-contain rooms, 2 to 8 on the ground floor (done). Blocks of four or more flats, rooms on two floors, more than one shop, plots with more corners or curves |
| 0.5 | Checked rules for more states (Ekiti and Anambra done), Pidgin, Yoruba, Hausa and Igbo |

## Already prepared in the data model

- A plan holds a list of buildings, and each building holds a list of storeys, so flats and shops do not need a new model.
- The plot has a `kind`: `rect`, or `quad` for four uneven sides. A plot with more corners becomes a third kind.
- Rooms, walls, doors and windows have their own ids, which editing by dimension needs.
- State rules are data files, one per state.
- Every plan carries a version number, so old project files can be converted.
