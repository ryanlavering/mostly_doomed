---
id: MD-147
title: 'Monster abilities: how much of the stat blocks the game plays'
status: To Do
assignee: []
created_date: '2026-12-28T21:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 147000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "Add a backlog card. I'd like a general sweep of stat blocks to find out what our gap from handling all monster special abilities lies."

The count is in docs/design/monster-abilities.md; `node scripts/monster-gap.mjs --list` counts again. 115 of 318 monsters miss nothing that changes a fight, 104 of the 206 at CR 4 and below (96 and 89 before MD-148). Not played at all: breath weapons and other actions that are not attacks, reactions, legendary actions, Magic Resistance, monsters' spells.

Follow-ups: MD-148 (wrong numbers), MD-149 (Split), MD-150 (area actions). After those, in this order unless the owner chooses otherwise: the rest of "when hurt or at 0 HP" (Undead Fortitude, Relentless, Regeneration, Heated Body), save helpers (Magic Resistance and others), bonus actions and edges, auras and gazes, monsters' spells, legendary actions. The verdict for each trait name was set by hand and still wants a review.
<!-- SECTION:DESCRIPTION:END -->
