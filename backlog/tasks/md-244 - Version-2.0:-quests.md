---
id: MD-244
title: 'Version 2.0: quests'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 244000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "In version 2.0 we introduce quests: real short-to-mid-term objectives the players can obtain that are considered during planning and decisions. These can be obtained in the world."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
After 1.0. A design note comes first (docs/design/quests.md). To settle there: who gives them (tavern guests MD-242, innkeepers, captives, letters, notices), what kinds (fetch, find somebody, clear a place, deliver, escort), how a quest names a place of the world map, what it pays, when it lapses; and how bots weigh one: which way they go (onward.js, worldway), whether they stand or flee, what they buy, when they rest. How it lives beside the story (MD-33).

Owner, 2026-12-31: version 2 "is when we start making our own stories within those rules". Quests serve that: the design note starts from stories, not from rewards.

Design note docs/design/quests.md written 2026-12-31. Owner, same day: the plots go in a side repository (private, mostly_doomed_campaigns) that can be brought in with git subtree, whole or one campaign at a time. The owner judges the plots and six decisions first. Parts: MD-251 story maps, MD-252 people who come back, MD-253 animals, MD-238 to 240 traps.

Built 2026-12-31: facts and carriers, story maps heard of and placed in the world, the party makes for them, the campaign row at New game (docs/design/quests.md, "As built"; tests/campaign.spec.mjs). Then the quests: twelve of five kinds, asked for by people and notes, a goal on the world map, the Quests page, what bots make of them (tests/quests.spec.mjs). Left over, in the design note: other pay than coins, captives who ask, taste by alignment.
<!-- SECTION:NOTES:END -->
