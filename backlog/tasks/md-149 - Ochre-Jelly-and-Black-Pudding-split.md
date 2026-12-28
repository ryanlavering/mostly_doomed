---
id: MD-149
title: 'Ochre Jelly and Black Pudding split'
status: Done
assignee: []
created_date: '2026-12-28T21:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: high
ordinal: 149000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "Party fought an ochre jelly and it didn't split. Is that supported?" It is not.

Medium or larger, at least 10 HP, hit by lightning or slashing (0 damage counts: they are immune): two new ones, one size smaller, each with half the HP rounded down. Needs a free square beside it, an HP row of its own and a place in the turn order right after the original; a line in the log; bots keep off slashing and lightning unless they have nothing else. Tests: size limit, 10 HP limit, no free square, splitting again. More in docs/design/monster-abilities.md.

**Built.** `src/table/split.js`, on the DM's device, after the blow is told: from weapons (a player's own phone sends `cut` with g/hit), from spells with that damage. The second one joins the fight like any late arrival, at the same initiative. No free square: it stays whole. The pieces bring no XP of their own (the rules do not say; decision D316). Bots leave slashing and lightning once they have seen the immunity. Damage typed in by the DM has no type, so that does not split it. Tests: tests/table-split.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
