---
id: PD-323
title: 'Table leak guard: drop refused ops, shared leak oracle, UI leak fuzz'
status: Review Complete
assignee: []
created_date: '2026-12-17T08:35:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 608000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest runs 10-12 each found a hidden-information leak of the same class: a DM UI action published an op the reducer refuses, and the refused op stayed in the public log with the monster's name. Fixes: (1) Table.submit drops ops the game's own reducer would refuse when game.dropRefused is set (lib/game_table, pd-game.js); (2) refusal checks before every DM place/reveal/free move in mappane.js; (3) tests/helpers/leak.mjs findLeaks oracle (DOM, game JSON, op log, stored log); (4) tests/table-uifuzz.spec.mjs, seeded random DM UI actions in a 4x4 area with canary monsters. Mutation-checked: with guard and refusal checks off the fuzz fails (seed 22); on real code it passes. Next: extract placement/move actions into a shared module for UI, fuzz and a later MCP layer; per-seat isolated storage; keep agent repro scripts in tests/playtest/.
<!-- SECTION:DESCRIPTION:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-uifuzz.
