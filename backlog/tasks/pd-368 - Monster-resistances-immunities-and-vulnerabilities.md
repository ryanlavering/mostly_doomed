---
id: PD-368
title: Monster resistances, immunities and vulnerabilities
status: Review Complete
assignee: []
created_date: '2026-12-22T00:12:00Z'
updated_date: '2026-12-22T03:36:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 694000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 8 friction 006: a Magmin took full damage from a nonmagical weapon; in 5e it resists nonmagical bludgeoning, piercing and slashing and is immune to fire. The SRD pack carries no such data for any monster (src/hooks.js resistancesOf already applies it when a row has resist / immune / vulnerable). Import the fields from an SRD 5.1 source, checked against the text, and apply them in table attacks with a line that says so.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every SRD monster in the pack carries its damage resistances, immunities and vulnerabilities, including the nonmagical-weapon condition
- [ ] #2 Table attacks by people and bots halve, ignore or double damage and the event list says why
<!-- AC:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-resist.
