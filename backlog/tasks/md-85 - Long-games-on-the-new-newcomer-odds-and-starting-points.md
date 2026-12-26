---
id: MD-85
title: 'Long games on the new newcomer odds and starting points'
status: In Progress
assignee: []
created_date: '2026-12-26T06:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 85000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Since MD-80 and MD-81 a dead companion is replaced only by chance and a game starts with 3, 3, 2, 1 or 0 deus ex machina points. Nobody has played many scenes in a row with them. Play long Full auto games at several dangers; report how many scenes a party lasts, deaths, newcomers and final party size, and fix what turns up.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Full auto, new party of four at level 1, 380 s at the fastest speed (~/playtests/pd-348/long-games). One game per row, over three builds, so a rough picture only. Bots never spend deus points.

| Danger, seed | Build | Scenes | Fights | Deaths | Came | End |
|---|---|---|---|---|---|---|
| easy 71 | 7aa19/1bf6 | 17 | 20 | 0 | 0 | alive |
| easy 71 | b5face6d | 13 | 16 | 0 | 0 | alive, level 3 |
| easy 71 | 22eb5bfd | 16 | 18 | 0 | 0 | alive, level 3 |
| medium 74 | 7aa19/1bf6 | 15 | 21 | 3 | 3 | alive |
| medium 74 | b5face6d | 9 | 11 | 0 | 0 | alive, level 2 |
| medium 74 | 22eb5bfd | 8 | 10 | 2 | 1 | alive, three left |
| hard 72 | 7aa19/1bf6 | 6 | 8 | | | lost |
| hard 75 | 7aa19/1bf6 | 1 | | | | lost |
| hard 72 | 22eb5bfd | 10 | 12 | 4 | 0 | lost |
| hard 76 | 22eb5bfd | 10 | 14 | 4 | 4 | alive, level 2-3 |
| hard 78 | 22eb5bfd | 13 | 16 | 1 | 1 | alive, level 3 |
| easy 71 | a4dbb659, dark caves | 17 | 19 | 0 | 0 | alive, level 3 |
| medium 74 | a4dbb659, dark caves | 7 | 8 | 3 | 2 | alive, three left |
| hard 76 | a4dbb659, dark caves | 8 | 9 | 3 | 0 | alive, one left |
| hard 78 | a4dbb659, dark caves | 9 | 10 | 0 | 0 | alive, level 2 |
| easy 71 | e5799628, Multiattack | 14 | 16 | 0 | 0 | alive, level 3 |
| medium 74 | e5799628, Multiattack | 9 | 11 | 3 | 1 | alive, two left |
| hard 76 | e5799628, Multiattack | 0 | 1 | 4 | 0 | lost in the first fight, to six nobles (who have no Multiattack) |
| hard 78 | e5799628, Multiattack | 10 | 12 | 0 | 0 | alive, level 2 |
| deadly 73 | 7aa19/1bf6 | 1 | | | | lost |
| deadly 77 | 22eb5bfd | 2 | 5 | 4 | 0 | lost |
| doomed 70 | 7aa19/1bf6 | 0 | | | | lost |

Waits for the owner: is this the difficulty wanted?
<!-- SECTION:NOTES:END -->
