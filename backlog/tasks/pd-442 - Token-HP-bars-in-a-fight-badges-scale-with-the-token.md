---
id: PD-442
title: 'Token HP bars in a fight; damage badges scale with the token'
status: Review Complete
assignee: []
created_date: '2026-12-23T06:45:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 744000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Damage and heal badges look good on map, but need to be scaled to size of token. In battle, tokens should have a miniature hp bar (only dm sees bar for monsters, else they could show rough bar info buckets "bloodied" and the like.)"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Bar along the foot of each token during combat only: green above half, amber at half or less, red at a quarter or less, as in the fight list.
- The DM sees exact bars for everyone; players see exact bars for characters and allies. For a monster a player sees three blocks: healthy 3, bloodied 2, critical 1. They come from the health band players already get in the tracker list; no monster hit points are sent.
- A monster that is down has no bar. A monster the DM sets to show exact HP gets an exact bar.
- Badge type is 42% of the token's width on the screen, between 11 and 56 px.
- `tokenBar()` in `src/table/hppane.js`, `drawBar()` in `src/map/mappane.js`, `popSize()` in `src/table/pops.js`. Tests: `tests/table-tokenbar.spec.mjs`, `tests/table-pops.spec.mjs`.

Owner, 2026-12-23 (review page): bars and badges on the tokens: "Good".
