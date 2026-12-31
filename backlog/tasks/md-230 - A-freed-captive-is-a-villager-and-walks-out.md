---
id: MD-230
title: 'A freed captive is a villager and walks out'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 230000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "When a captive is saved, 1) their badge should have a villager or basic human type picture, not letters, and 2) when they flee, they should be shown leaving through an exit (preferably toward the surface level)."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Captives have a plain human picture, one of four by their name: on a light blue disc while they are held, with the green ring once freed, and in the ring of a speech bubble. With the token setting on letters they keep letters.
Whoever is freed stays to be seen until their words are read, then walks out: under ground by a way up, from an upper floor down, else by a way that stays level, else any. Only ways the party has seen and that can be reached; with none they are gone at once, as before. It is only for show: nobody waits for it. With reduced motion there is no walk.
Tests: `tests/captive-leaves.spec.mjs`.
<!-- SECTION:NOTES:END -->
