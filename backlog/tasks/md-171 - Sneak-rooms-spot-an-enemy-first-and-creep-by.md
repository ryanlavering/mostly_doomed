---
id: MD-171
title: 'Sneak rooms: the party spots an enemy first and tries to creep by'
status: To Do
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - adventure
dependencies: []
priority: high
ordinal: 171000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "And sneak rooms where they spot an enemy first and try to creep by."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Built on the flee vote (`flight.js`, as `flight.big` of MD-170), not on free movement:
1. `src/table/sneak.js`, like `hard.js`: the DM's device marks a new scene as a sneak room (own house rule; never hard, boss, villain, stop or a place known already) and forgets it when the next scene is laid out.
2. Its first fight begins as usual (initiative), then an op opens the vote with `flight.quiet`, before anybody moves (call it where `tickHard` is called in `tablepane.js`): "They have not noticed you. Creep by, or attack?" Ten seconds and the last word in Full auto.
3. Creep by: the party goes for a way out as in a flight, one other than the way they came in when they have seen one. Monsters pass their turns while unaware. Each hero rolls Stealth as they move, against the passive Perception of the enemies that could notice them (`notices` in `lurk.js`; rolls and Perception stay with the DM's device).
4. Heard: `quiet` ends, the log says who was heard, and the fight goes on from there. The usual flee vote can still come.
5. Attack: the enemies are surprised, by the rule set's own rule for it.
6. All out: the next place, with words of its own ("crept by", not "got away"), and nobody chasing them.
Check: `carry`, `g/unstep`, snapshots (`cleanFlight`), orders (stand, flee), guests, pf2 and toy rule sets, texts at 320 px, guide.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Read 2026-12-29, nothing built yet. Where it hooks in:
- `src/table/flight.js`: a new op beside `g/overwhelm` that sets `quiet: true` on the flight (as `big`). `runFlight` drops an open vote with nobody down unless `f.big`: `f.quiet` needs the same. Words in `decide`, `escaped` ("got away") and `g/flightway`.
- `src/table/flightpane.js`: `tieId` and the `id` in `tickFlight` (`big` is in both), the question and the two buttons, the "got away" card. `src/table/fleebot.js`: `standChance`; `nearestWay` needs a variant that prefers another way than the one they came by.
- `src/table/tablepane.js`: beside `tickHard`, before `tickFlight` and `tickBots`.
- `src/table/encpane.js` `populate`: beside `hard`, `hardLaid`; a chest is fine there, and a mimic too.
- Monsters that pass their turns: `botrun.js`, before a monster is played. Hearing: `notices` in `src/map/lurk.js`; Stealth against passive Perception is in `stance.js` ('hide').
- The game has no surprise rule (flow step `surprise` is 'missing'), so "attack" needs one: simplest is that the unaware monsters pass their first turn.
- A new house rule shows in `tests/table-house.spec.mjs` and the guide's table; a new op needs a literal `case` and a step in `flow.js`.
<!-- SECTION:NOTES:END -->
