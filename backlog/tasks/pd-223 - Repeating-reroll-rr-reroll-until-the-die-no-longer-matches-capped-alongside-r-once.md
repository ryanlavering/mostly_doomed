---
id: PD-223
title: >-
  Repeating reroll: rr (reroll until the die no longer matches, capped)
  alongside r (once)
status: Needs Review
assignee: []
created_date: '2026-11-24T23:37:00Z'
labels:
  - v4.3
  - v4.5
dependencies: []
ordinal: 416000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner question 2026-11-24 on Dev v29: r is once per die today (PD-142.42.1, halfling d20r1). Proposal: rr<cond> keeps rerolling while the die matches, cap ~100 attempts, breakdown shows each discarded value, rejects conditions that match every face (already done for r). Open: accept Roll20 aliases (ro = once)? Grammar choice pending owner. Related: roll-triggers chained-roll draft (PD-142.42.2/.3).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

Built 2026-12-17: `rr<cond>` (4d6rr1, 4d6rr<=2kh3): keeps rerolling while the die matches, capped at 100 throws; breakdown shows each discarded value (1→3→14). Works in quick rolls and in the physics re-throw (ring, then throw, repeated). Prints back as typed. Not added: Roll20 aliases (ro). Tests: notation-reroll.spec (rr parse and chain, physics rr).

Roll20 alias added 2026-12-17: ro = r (reroll once); prints back as r.
