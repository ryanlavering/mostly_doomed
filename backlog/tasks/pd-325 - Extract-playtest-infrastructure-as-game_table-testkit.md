---
id: PD-325
title: Extract playtest infrastructure as game_table testkit
status: To Do
assignee: []
created_date: '2026-12-17T22:32:00Z'
labels:
  - v5.1
  - testing
  - game_table
dependencies: []
ordinal: 609000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner interest (2026-12-17): keep an eye out for playtest parts reusable for other games. Plan: a testkit/ folder inside game_table (own export path), not a separate repo, extracted only after a second game needs it. Candidates: multi-seat loopback harness with per-seat storage relay (not built), leak oracle (tests/helpers/leak.mjs, parameterize 'which names/keys are public'), seeded action fuzz plus mutation-check pattern (tests/table-uifuzz.spec.mjs, mutcheck.sh), dropRefused guard (already in game_table), shared pure action plans convention (src/map/actions.js) documented as recommended structure, playtest process doc (agent brief template, findings format, severity scale, stop rule). Until then keep new test helpers free of Pretty Dice imports. Pushing to game_table pd-sync needs owner okay.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Per-seat isolated storage relay built and used by the table specs
- [ ] #2 tests/playtest/ repro scripts exist for playtest findings
- [ ] #3 Leak oracle takes a game-supplied public-keys predicate with no Pretty Dice imports
- [ ] #4 Shared-actions convention and playtest process documented
- [ ] #5 Owner okays push to game_table pd-sync before any library change
<!-- AC:END -->
