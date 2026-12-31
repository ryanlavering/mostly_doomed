---
id: MD-129
title: 'Guests at a running game: join, take over a hero, leave'
status: Done
assignee: []
created_date: '2026-12-27T07:30:00Z'
labels:
  - multiplayer
dependencies: []
ordinal: 129000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, reading the guide: "we absolutely need a 'Connecting to a running game' option. A central, long running game might be going on a home computer, ipad or smart TV (the 'table'), and guests can temporarily 'join the table' on their devices to optionally take over bots, play turns, add their characters, influence the adventure, etc."

Design and order of work: docs/design/guests.md.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Built: a Just me table runs on with guests there (`party.js` `isSolo`); taking and giving back a hero (`guests.js`, `guestpane.js`); the time limit (`guestclock.js`); the door and the code (`door.js`), the screen kept on (`awake.js`); orders by guests (`orders.js`); the guide's "Connecting to a running game".

Tests: `guests`, `table-orders`, `guide`; `lib/game_table/test/invite.test.mjs`.

To try on real devices (tested only with pages in one browser): scan the code from a phone, take a hero, play a turn, leave. Is 45 seconds right? Is the code beside the map the right size on a TV?

Not built: a guest's own character coming in during a fight (it waits for the next scene).

Owner, 2026-12-31 (1.0 review): scan, take a hero, play, leave works on real devices; 45 seconds and the size of the code are right.
<!-- SECTION:NOTES:END -->
