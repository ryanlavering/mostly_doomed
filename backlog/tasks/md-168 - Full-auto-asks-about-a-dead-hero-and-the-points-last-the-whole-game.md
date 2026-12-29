---
id: MD-168
title: Full auto asks about a dead hero, and the points last the whole game
status: Done
assignee: []
created_date: '2026-12-29T23:00:00Z'
labels:
  - party
dependencies: []
priority: high
ordinal: 168000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Yes, full auto should ask about DeM point spend. We might end up taking that feature out -- games last pretty long as is. Or maybe DeM points phase out over time, so you can save a rough start but the mid to end game plays normally. […] or maybe you only get 3 for the whole run (no recharge)."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- In Full auto the game stops once the fight is over and nobody else is dying, and asks: Bring them back or Leave them. It waits for the answer (ten seconds since MD-169).
- Each death is asked about once. Leave them holds in later scenes too, in every setting; the score sheet still has the button.
- No points are earned any more. The starting points (3, 3, 2, 1, 0 by danger) are for the whole game. Saved games keep what they have.
- To take the feature out later: the house rule for the dead already has settings without points.

Tests: tests/deus.spec.mjs, tests/table-tally.spec.mjs.
<!-- SECTION:NOTES:END -->
