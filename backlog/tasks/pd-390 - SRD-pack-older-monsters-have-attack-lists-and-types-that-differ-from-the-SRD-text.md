---
id: PD-390
title: 'SRD pack: older monsters have attack lists and types that differ from the SRD text'
status: To Do
assignee: []
created_date: '2026-12-22T06:40:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 716000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while doing PD-369. About 30 older records have attack lists that differ from a fresh parse of the SRD 5.1 PDF: Adult Black Dragon and Adult Copper Dragon each carry two extra attacks taken from the Young dragons that were missing. Imp, Quasit, Wererat, Wereboar and Weretiger have the type cut at a comma (type "humanoid (human", alignment "shapechanger), lawful evil"). Needs a reviewed diff, not a blind regeneration: a full rebuild from the current PDF text fails on the magic items. Notes in docs/packs/FORMAT.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every attack list and type matches the SRD text, with the diff reviewed
<!-- AC:END -->
