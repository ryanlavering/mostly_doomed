---
id: MD-201
title: 'Fewer hordes, more mini-bosses with a few helpers'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - game
dependencies: []
priority: high
ordinal: 201000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "I see an awful lot of fights against 4-6 of the same enemy, which are okay but feel like a slog. Vs. fights against few (or one) large foes flanked by perhaps some lower-level creatures. I haven't really noticed the boss fights when I've watched, maybe the party fled. But I think perhaps more mini-boss style fights would be good."

- Measure first: over many rolled scenes per party level, how often is it 4 or more of one kind, one big foe alone, one big foe with helpers, a mix; and how many rounds each takes.
- Add a mini-boss shape to the encounter roll (one strong foe, zero to three weaker ones that fit it) and make it common; make 4-6 of one kind rarer. Same difficulty budget, so not harder overall.
- Check why boss fights go unnoticed: how often one is rolled, how often the party flees it, and whether the screen says so once the boss is seen.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Measured over every place, four heroes, hard: four or more of one kind made up 17 to 51% of ordinary fights by level, one leader with helpers 18 to 27%. Now 3 to 5% (26% at level 8, where many places have nothing big in the book) and 25 to 59%. The worth of the average fight stayed the same (level 1 a little more).
src/map/scene.js: `MINI` (45%: `pickBoss` with up to three helpers, 80% of the budget, never one that fells a level 1 or 2 hero in one average hit), `HORDE` (a fifth of the rest may be more than four, or more than three of one kind; also when fewer would be too weak). Nests, hard rooms and captives' guards keep their own rules.
Real bosses (one per level): a banner "A boss!" on every device when the party sees it (src/table/cheer.js); one the party left without seeing no longer counts as had.
Tests: `tests/table-boss.spec.mjs` (MD-201).
<!-- SECTION:NOTES:END -->
