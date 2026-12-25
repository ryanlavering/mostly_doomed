---
id: MD-53
title: 'Stand or flee: when half the party is down, the rest vote'
status: Done
assignee: []
created_date: '2026-12-25T06:32:00Z'
updated_date: '2026-12-25T06:43:00Z'
labels: []
dependencies: []
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-24: in combat, when half or more of the party is down, the survivors vote whether to stand or flee to the nearest exit, carrying their wounded: one per free hand, and slower for it. Opportunity attacks as usual. Bots vote by alignment, class and species, with a roll. After a retreat the next room is entered at once, without any rest; that may mean another fight straight away.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests: tests/table-flight.spec.mjs. Decisions: D221.
<!-- SECTION:NOTES:END -->
