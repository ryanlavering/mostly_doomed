// D&D 5e's familiar (MD-253, SRD 5.1 "Find Familiar"): a spirit in the shape of an animal. It helps, does not attack, and is gone when it is struck down, until the spell is cast again.
// Pure, no imports (src/rulesets/table.js hands it to the game).

/** Whoever has this spell on their sheet can call one. Cast as a ritual: an hour and ten minutes, no slot; it burns charcoal, incense and herbs for 10 gp. */
export const SPELL = 'Find Familiar', COST = 1000, SECS = 4200;
/** The shapes of the spell's list that the game has a picture for (src/map/beasts.js), with the armour class of each; one hit is too much for any of them. `slips`: it gives nobody an opening when it flies off (the owl's Flyby). */
export const FORMS = { owl: { ac: 11, slips: true }, cat: { ac: 12 }, raven: { ac: 12 }, rats: { ac: 10 }, frog: { ac: 11 }, lizard: { ac: 10 }, crab: { ac: 11 } };
