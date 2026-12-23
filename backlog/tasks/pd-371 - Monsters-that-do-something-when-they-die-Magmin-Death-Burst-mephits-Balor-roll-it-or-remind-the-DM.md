---
id: PD-371
title: >-
  Monsters that do something when they die (Magmin Death Burst, mephits, Balor):
  roll it or remind the DM
status: Review Complete
assignee:
  - '@cleanup-35f0f2'
created_date: '2026-12-22T05:50:00Z'
updated_date: '2026-12-22T08:09:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 697000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 012: the Magmin's Death Burst (each creature within 10 ft, DC 11 Dex save, 2d6 fire, half on a success) was not rolled and the DM got no reminder. The pack has no trait text, so this needs a small table of death effects (Magmin, dust/ice/magma/steam mephits, Balor, Gas Spore), reusing the area and save flow.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The DM gets a prompt with the area, save and damage when such a monster dies
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'pretty_dice backlog status' [35f0f2] (4ad60830), branch v5.1-cleanup, worktree pretty_dice-cleanup.

Built (src/table/burst.js, burstpane.js); numbers checked against the SRD 5.1 text. Decisions: nothing is rolled or applied without a DM tap; the area ignores walls, as spell areas already do; damage is rolled once and halved per save; a blinded condition (Dust Mephit) is a reminder only; Gas Spore is not in the SRD pack. Known gap: a monster already at 0 HP when the page loads is not announced. Specs: table-burst.

Found in review by the v5.1-e2e session: when the last foe dies its token leaves the map before the poll, so a lone Magmin gets no card. That session is fixing it while merging.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-burst.
