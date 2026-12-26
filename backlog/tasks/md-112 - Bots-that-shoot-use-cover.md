---
id: MD-112
title: 'Bots that shoot use cover'
status: Done
assignee: []
created_date: '2026-12-26T19:30:00Z'
labels:
  - feature
dependencies:
  - MD-104
ordinal: 112000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Does cover impact attacking? I don't see bots preferring cover as often as I'd expect."
<!-- SECTION:DESCRIPTION:END -->

## As it was

Cover counted on attacks (half +2 AC, three-quarters +5, `coverOf` in `src/table/range.js`), but no bot looked at it when it chose where to stand.

## Built (2026-12-26)

- Whoever fights at range, characters and monsters alike, moves to the square within its walk that has the most cover from the nearest six foes, less the cover its target has from there (`post` in `src/table/bots.js`). It stays put unless the gain is worth at least a point of AC.
- It must still have its shot from there. It does not walk past a foe, and does not come nearer to foes within 30 ft.
- Melee fighters go in as before: cover does not help against somebody next to you.
- Measured on the 18 built-in maps, 450 random set-ups: AC from cover 1.18 on average before, 2.36 after; attacks made 409 and 414.

- Two recorded fights in `tests/fixtures/rules-golden.json` were recorded again for it: the bots stand elsewhere.
- Cover on Dexterity saves: MD-113.

Tests: `tests/table-cover.spec.mjs`.
