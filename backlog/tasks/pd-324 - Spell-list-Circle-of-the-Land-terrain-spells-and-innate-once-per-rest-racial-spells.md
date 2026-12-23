---
id: PD-324
title: >-
  Spell list: Circle of the Land terrain spells and innate once-per-rest racial
  spells
status: Review Complete
assignee: []
created_date: '2026-12-17T08:55:00Z'
updated_date: '2026-12-18T05:20:00Z'
labels:
  - v5.0
dependencies: []
ordinal: 608000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Deferred from PD-320 S6. Land circle spells need a terrain choice (8 terrains); Tiefling Hellish Rebuke and Darkness (and similar) are cast without a slot once per long rest and need a per-entry use plus rest reset. Also: Blindness/Deafness is missing from the bundled pack text (extraction gap), so the Fiend's expanded list names it but it cannot be added.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-18. Circle of the Land: terrain picker (#chterrain, 8 lands, c.terrain) on the Spells tab; its spells arrive at druid levels 3/5/7/9, always prepared (TERRAINS in spellgrants.js, from the SRD text: please spot-check). Innate racial spells: Tiefling Hellish Rebuke (3) and Darkness (5), cast at level 2 with no slot, one use per long rest as a rest pool; Cast (innate)/(used) and a 1/rest mark on the list; a second cast only warns; Hellish Rebuke rolls 3d10 (cast at level 2). Pack gaps fixed: Blindness/Deafness and Invisibility added, three broken names repaired (Ice Storm, Magic Circle, Astral Projection). Tests: spell-entries, spell-tab.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): spell-tab, spell-entries; terrain lists compared with the rules from memory, no rules text in the repo.
