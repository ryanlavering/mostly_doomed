---
id: PD-390
title: >-
  SRD pack: older monsters have attack lists and types that differ from the SRD
  text
status: Review Complete
assignee: []
created_date: '2026-12-22T06:40:00Z'
updated_date: '2026-12-22T08:09:00Z'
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
- [x] #1 Every attack list and type matches the SRD text, with the diff reviewed
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-21: attacks borrowed from a neighbour removed for Lizardfolk, Merfolk, Assassin, Adult Black Dragon, Adult Copper Dragon and a double Bite on Giant Rat (spec in tests/packs.spec.mjs). The other differences are still open.
2026-12-22: scripts/packs/fix-attack-lists.py compares every stat block with the pack. Added 46 missing attacks (most often the last one of a block: Worg, Basilisk, Gargoyle), removed 7 that belonged to a neighbour, repaired 5 types cut at a comma and 2 broken alignments; the whole diff was read against the text. Flat damage of 1 is stored as 1d1. Attacks without damage (webs, tendrils, Smother) stay out, since a pack attack needs damage dice.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): packs.
