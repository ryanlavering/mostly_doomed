---
id: MD-60
title: 'Boss fights: one big foe with helpers, just before somebody levels'
status: In Progress
assignee: []
created_date: '2026-12-25T07:34:00Z'
updated_date: '2026-12-25T07:52:00Z'
labels: []
dependencies: []
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-24: 'I see lots of packs of smaller creatures, but fewer bigger ones so far and my party is level 3. We should consider having a boss fight (focus on one large enemy with helpers) show up before a character is about to level.'

Plan. pickMonsters (src/map/scene.js) prefers packs 85% of the time and fills them up to six, so the budget goes into numbers. A boss pick: the biggest foe that takes about 60-85% of the budget by itself (up to two CR above the party's level, never one that can fell a full-health character in a single average hit at levels 1-2), then small helpers of its band. When: the next new scene once somebody's XP is within one such fight of the next level (or the milestone level is due), once per level. Not in places already known, not in a quiet scene. It guards the prize, the prize is a step better, the log says that something big is here only when it is seen. House rule: bosses before a level: on / off. Also: outside boss scenes a lone big foe a bit more often (PACK .85 to about .7).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built on branch boss: pickBoss in src/map/scene.js, src/table/boss.js (due, once per level, the line when seen), prizes with more, house rule boss. Tests: tests/table-boss.spec.mjs.
<!-- SECTION:NOTES:END -->
