---
id: MD-105
title: 'A torch flares up and flickers'
status: Done
assignee: []
created_date: '2026-12-26T11:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 105000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Lighting a torch: I'd like to see the scene start dark (or just dark vision) and then see the torch "flare" into effect e.g. the light should fade in from dim to bright, with colors following a low ruddy orange up through the kelvin temps to the full level we have now. If we could have the torchlight flicker occasionally that would be awesome. Do it in a deliberate, clunky "stage blink" way to suit the lo fi style"
<!-- SECTION:DESCRIPTION:END -->

## Notes

`src/map/flare.js`: seven visible steps in about a second and a half (sputter, out, red to orange), then a short blink every several seconds, each torch on its own. Only a torch being struck flares; one that is burning already is carried into the next place full bright. Bots wait a second and a half before they strike a light. Only the picture: who sees what is settled at once by the table, and squares the light has not reached yet are black in the party's view, with whatever stands there. A spell comes up in the same steps, cold, and burns steadily. A foe's torch blinks but does not flare. Nothing plays after a reload, with motion off, or with reduced motion. The board redraws only when a step is due.

Test: `tests/map-flare.spec.mjs`.

Owner, 2026-12-26: "If a lit torch walks into the room, it comes full bright (with flickers). The flare is upon lighting the torch. If the party is resting between stages, that should be assumed to happen before leaving the safety of the previous room, which affects timing of new torches etc. if the party is leaving a dark room after a rest, they don't light a torch just to exit." The rest between two scenes is taken before the next place opens, so its hours burn the old torch down, and a new one is struck in the new place, if that is dark. In a dark place they had light in and are done with, bots strike no new one (`tickLamps`).

Owner, 2026-12-26, after seeing it live: "Torch flicker is no good. Remove." The blinks are gone; the flare when a torch is struck stays.

Owner, 2026-12-26: "Torches flashing to light should go a little faster." The flare takes 1 s instead of 1.5.
