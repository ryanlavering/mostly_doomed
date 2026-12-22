---
id: PD-369
title: SRD monsters missing from the pack
status: To Do
assignee: []
created_date: '2026-12-22T03:25:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 695000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while importing resistances, 2026-12-21: the pack has 307 monsters. In the SRD 5.1 text but not in the pack: Avatar of Death, Giant Fly, Young Black Dragon, Young Copper Dragon, Gorgon, Hell Hound, Merrow, Ochre Jelly, plus Werebear and Werewolf, whose stat blocks have an unusual heading that the parser in scripts/packs/make-srd51-pack.py misses. Two names also carry a stray space (Awake ned Tree, Liza rdfolk). Check the full list against the SRD index.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every SRD 5.1 stat block is in the pack, or the reason is written down
<!-- AC:END -->
