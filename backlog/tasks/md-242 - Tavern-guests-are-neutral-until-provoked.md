---
id: MD-242
title: 'Tavern guests are neutral until provoked'
status: In Progress
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 242000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "In a tavern, my party met a band of nobles and others. It turned into a brawl immediately. Let us let most tavern scenes be populated with monsters that are neutral until provoked (some more prickly than others). These neutrals get no red outline or health bar until initiative. Players may talk to them ... if they dare. Some do not want you close. This is where player alignment can be a great mechanic."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan: a group of monsters is neutral (public: `calm`), with a temper only the DM device knows. No initiative on sight, no red outline, no bar. Prickly ones warn once when somebody comes too close, then fight. Talking is Persuasion shifted by alignment; attacking always provokes the group. Bots choose by alignment whether to go near.
<!-- SECTION:NOTES:END -->
