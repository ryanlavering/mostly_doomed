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
