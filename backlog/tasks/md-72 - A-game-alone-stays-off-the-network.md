---
id: MD-72
title: 'A game alone stays off the network'
status: Done
assignee: []
created_date: '2026-12-25T15:00:00Z'
labels:
  - network
dependencies: [MD-20]
ordinal: 72000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A Just me table still contacts the public meeting points, though nobody can join it before an invite. It should open its room only when the first invite is made (or when it is resumed with other members), and work offline until then. Change in lib/game_table, so after MD-20. The page's lettering no longer comes from Google (done with MD-23).
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
`quiet` rooms in lib/game_table/src/net.js, `meta.alone` in table.js. Tables from before this stay connected. Test: tests/table-signed.spec.mjs "MD-72".
<!-- SECTION:NOTES:END -->
