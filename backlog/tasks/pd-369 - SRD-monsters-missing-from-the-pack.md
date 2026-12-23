---
id: PD-369
title: SRD monsters missing from the pack
status: Review Complete
assignee:
  - '@cleanup-35f0f2'
created_date: '2026-12-22T03:25:00Z'
updated_date: '2026-12-22T08:09:00Z'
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
- [x] #1 Every SRD 5.1 stat block is in the pack, or the reason is written down
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'pretty_dice backlog status' [35f0f2] (4ad60830), branch v5.1-cleanup, worktree pretty_dice-cleanup.

Built: 11 monsters added (Bandit and Bandit Captain were also missing), two names mended, old misspellings still resolve; 318 in the pack. Avatar of Death is left out: its HP is half its summoner's (docs/packs/FORMAT.md). Giant Fly has no CR or XP in the SRD. Six alignments had stray hyphen characters, fixed. Attack-list differences in older records: PD-390. Specs: packs.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): packs.
