---
id: PD-420
title: Monster attacks use their reach, extra damage and saves
status: Review Complete
assignee: []
created_date: '2026-12-22T12:25:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 721000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest 14, actions 021 and 022: a Giant Poisonous Snake could not bite at 10 ft, and nothing mentioned its venom. scripts/packs/add-attack-details.py reads reach, range, extra damage, the text after the damage and its save from the SRD PDF text into the pack (461 of 470 attacks). At the table a save becomes a card on the target with its damage, "knocked prone" works, and the text is in the event list. Pack Tactics, Martial Advantage and charges (Charge, Pounce, Trampling Charge) are automatic; grapples come with the hit (Break free is an action), poisoned, paralyzed and the like with a failed save, and a save that repeats each turn comes back by itself. Not done: the bonus attack on a target knocked prone, size limits and exempt creatures (the DM decides).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Attacks use the reach and range of the stat block
- [x] #2 Extra damage of another type is rolled and applied
- [x] #3 A save that comes with a hit is a card on the target, and a failed save knocks prone where the text says so
- [x] #4 Traits that add to an attack (Trampling Charge, Pounce, Pack Tactics) are used or told
- [x] #5 Grapples and other conditions from a hit are set at the table
<!-- AC:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-conditions, table-monster-riders.
