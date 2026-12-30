---
id: MD-188
title: 'Levels count fights won, not places seen'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 188000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "On leveling up, do we count stages seen, or encounters won? It should be won; seeing and fleeing a room doesn't help level up." The game counted places left on one's feet after a fight: a fled room gave nothing, but two fights won in one place counted once, and a fight won before fleeing a second one there was lost.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
`runTrail` (src/table/trail.js) now counts when a fight ends, not at `g/leave`: at least half of the foes in the order beaten or driven off, the party not fled and not defeated. The first fight won after entering a place counts, further ones there do not (owner, same day: "Only one point per room entry, even if there are multiple fights"); coming back later and beating new enemies counts again (`g.trail.here`, cleared by `g/leave` or another map). Everybody on the map who is not dead gets it, also those lying unconscious. Same numbers as before (5, then one more each level). House rule renamed "Levels for fights won"; guide changed. Tests: `tests/table-trail.spec.mjs`, `tests/deus.spec.mjs`, 'reward' in `tests/rules-golden.spec.mjs` recorded anew.
<!-- SECTION:NOTES:END -->
