---
id: MD-189
title: 'Rampage and Reckless: gnolls, hyenas, berserkers, minotaurs'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 189000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two traits from the list in docs/design/monster-abilities.md that the game did not play.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Reckless (berserker, minotaur): when it is about to strike in melee and has no advantage anyway, it takes advantage on its melee attacks for the turn, and everybody has advantage against it until its next. `g/stance {act: 'reckless'}`; the button for a DM who plays by hand was never on the screen until MD-202. Rampage (gnoll, giant hyena): when a melee blow of its turn drops somebody, it goes up to half its speed and bites for the bonus action; bots only; the button came with MD-202. `knacks` in src/rulesets/5e/threat.js. Tests: `tests/table-knacks.spec.mjs`; also watched two whole fights in full auto. Not done: attacks against a reckless barbarian hero do not get advantage yet.
<!-- SECTION:NOTES:END -->
