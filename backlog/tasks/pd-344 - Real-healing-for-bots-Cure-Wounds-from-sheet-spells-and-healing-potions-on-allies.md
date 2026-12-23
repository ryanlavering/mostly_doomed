---
id: PD-344
title: >-
  Real healing for bots: Cure Wounds from sheet spells and healing potions on
  allies
status: Review Complete
assignee: []
created_date: '2026-12-20T02:03:00Z'
updated_date: '2026-12-20T03:46:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 634000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PD-342 spike: support bots cast Cure Wounds from a real slot when the sheet has slots, a stand-in otherwise; they drink their own healing potion when low. Left: potions given to allies, Healing Word as a bonus action, spell choice by level.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-19: Healing Word (bonus action, 60 ft) and potions handed to adjacent allies built in the e2e spike; see docs/design/e2e-encounter.md.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-bots (a support bot heals; Cure Wounds).
