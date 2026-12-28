---
id: MD-143
title: 'Drawn icons in buttons, badges and the log'
status: Done
assignee: []
created_date: '2026-12-28T08:40:00Z'
labels:
  - look
dependencies:
  - MD-142
priority: high
ordinal: 143000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-27: "Agree that buttons can get the game icons art."

game-icons.net, CC BY 3.0: every artist whose icon is used is named in NOTICE.md and on the About screen. One colour, so they take the colour of the text. To replace: class icons (src/table/classicon.js, also the badge on emoji and letter tokens), the log, menu entries, map buttons, conditions, the cheers. The words beside them stay. Then take the pictures of the guide again (they still show emoji on the tokens).
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
`src/art/icons.js` says which drawing stands for what; `scripts/art/build-icons.mjs <copy of game-icons>` writes `src/art/paths.js` and the guide's `src/guide/icons.svg`. Artists (Lorc, Delapouite, Sbed, Skoll, Guard13007) are in NOTICE.md and on the About screen. In the log the colour of the icon says what sort of news it is. An effect without an icon of its own shows the magic one, where four letters of its name pushed the level off the tile. Test: `icons`.

The guide's pictures are new, and the numbers of its example round are those of the new pictures. How they were taken: `~/playtests/pd-348/guide-tour/README.md`.
<!-- SECTION:NOTES:END -->
