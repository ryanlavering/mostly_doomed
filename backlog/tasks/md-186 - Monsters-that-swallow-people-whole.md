---
id: MD-186
title: 'Monsters that swallow people whole'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 186000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A behir, a remorhaz, a purple worm, a kraken, the tarrasque, a giant frog and a giant toad only bit. Their stat blocks say that they swallow.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A bite on somebody the monster holds swallows them (the purple worm: a failed Dexterity save). Whoever is inside is blinded and restrained, goes where the monster goes, takes its acid at the start of each of its turns, and only they and the monster can reach each other. Out, prone: when it falls or leaves, or when it took enough damage from inside in one turn and failed its save. Also fixed: a kraken's bite asked its victim for the Constitution save that is the kraken's own. State, moves and ways out: src/table/gullet.js; acid and save on the DM's device: src/table/gutrun.js. Tests: `tests/table-swallow.spec.mjs`; also watched two whole fights in full auto (behir, four toads).
<!-- SECTION:NOTES:END -->
