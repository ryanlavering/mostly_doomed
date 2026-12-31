# Room features (MD-24)

Owner, 2026-12-18: maps and rooms have 5 to 10 features the DM describes or the players discover: chests, furniture, wall hangings, a bar; outside graves, trees, wells. Placed with the map, with notes for the DM only and a found / not found state.

Status: built (`src/map/features.js`, `src/table/feats.js`, `settleFeats` in `src/map/mappane.js`, the map editor's "Things"; `tests/room-features.spec.mjs`).

## What it is

A feature is a thing on one square with a name ("a cracked altar"), a sentence anybody sees who looks at it, and for some of them something hidden: a sentence, a prize, or a secret door it points to.

| | In play |
|---|---|
| Seen | The square comes into sight: a small mark on the map, the name in the Describe box and in the log once ("Vex sees a cracked altar"). |
| Looked over | Somebody next to it searches it: Investigation (Perception outdoors) against a DC of 10 to 15 by danger. Once for each character. |
| Found | What it hid is told, and a prize goes the way of all prizes (`g/loot`, `g/take`). |

- About one feature in three hides something; of those half a sentence only, a third a small prize (the `less` prizes), the rest a secret door on this map.
- Secret rooms (MD-236, `src/map/vault.js`, house rule `vault`): about two built maps in five and one cave in four have a closed room behind a hidden door, with an item and riches far above the usual, and no monsters or mimic. One feature or person always hints at it (DC 9 at most): `hides.clue` = the door, on the DM's device only; what everybody gets is `hunch`, a square within 10 ft of it, drawn as a dashed ring. Bots search there up to eight rounds, open the door and go in (`src/table/secrets.js`). A hidden door that only joined two known places is no longer made in scenes.
- How many: one for about 60 squares of floor, 2 to 9 (no name comes twice, and a list has nine). A tiny map gets 2 or 3, a huge one 9.
- Which: a list for each place in `src/map/features.js` (14 places, at least 8 each, two sentences each).
- Where: against a wall or on cover for furniture, on open ground for graves and wells; never on a way in or out, in a door, or where it would close a passage. A feature does not block movement.

## Who does what

- **Full auto**: after a fight, and when a place is quiet, bots look over what they stand next to, and go up to 15 ft aside for what nobody has looked at. It counts as a find, so the quiet rounds start again; each is searched at most twice.
- **Big moments**: the same. No question: it is no decision.
- **Manual, and with friends**: the character's own action, "Look over the altar"; the DM sees what it hides beforehand and may tell it without a roll.

## State

- DM's device: `m.feats = [{id, x, y, name, text, dc, hides}]` beside `m.loot`, saved with the place, so coming back finds it as it was left (`journey.js`).
- Shared: `g.feats = [{id, x, y, name, text, by: {cid: total}, told}]`, only what the party has seen. Ops: `g/feats` (the DM's device puts those in sight on the board), `g/featlook` (a search: who, total), `g/feattold` (what it showed).
- `hides` and `dc` are never sent, and neither is that a search failed because of the DC rather than because there was nothing: both say "nothing more to see".
- House rule: features on (start value) or off.

## In steps

1. The lists, choosing and placing: pure, over all places, layouts and sizes, like the map generator's tests.
2. On the board: hidden until seen, the mark, Describe, the log line. A canary test that nothing hidden is sent.
3. Looking one over, by hand and by bots; prizes and secret doors.
4. The DM: place, rename and remove one in the map editor.

## Guests who may turn nasty (MD-242)

In a tavern that is no safe stop, five times in six, the monsters the scene would have are guests: people (`who`) with a public `kind` (the creature) and, once they have warned somebody, `wary`. They take no part in initiative and have no red ring or bar. The DM's record adds `foe: {crew, temper, pal?, mad?}` (`src/map/patrons.js`); it never leaves the DM's device.

- Temper, one per crew: easy (DC 9), touchy (DC 11, minds somebody next to them), surly (DC 14, minds two squares). The first time somebody comes too close they say so; each time after that a brawl may follow (5% or 10%: a party of four walks past often).
- A talk is Persuasion plus rapport: 2 for each axis of alignment they share, minus 2 for each they do not. Won over: a tip or a drink, and the crew is at ease. Below the DC: they turn away. Far below (9, or 6 for the chaotic): an insult, which is a warning, or a brawl when they were warned or are surly.
- A brawl (`src/table/brawl.js`, `g/patron`) takes the crew out of the people and stands them on the board as monsters; from there everything is as in any fight. Other crews stay out of it.
- Not peaceful: ambushes, captives, hard and sneak rooms, bosses, the villain. House rule `patrons`.
