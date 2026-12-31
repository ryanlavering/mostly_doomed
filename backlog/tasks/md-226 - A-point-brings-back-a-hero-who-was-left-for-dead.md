---
id: MD-226
title: 'A point brings back a hero who was left for dead'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: high
ordinal: 226000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "I'd like a way to spend a DeM point on a fallen player after they have been left behind (I imagine this as: We left them for dead, but it turns out our medicine check was... less than accurate, and they were resuccitated by an offscreen hand and came (after many wrong turns) to catch up with the party. Revived players do not gain levels since their death."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The star in the corner of the map (score sheet) and the card of the next scene list whoever was left for dead, also when a newcomer has taken their place. One point brings them back between fights with half their HP, at the level they had. In a later place they walk in where the party came in and say something about it. The party can be larger than four then.
The dead who still had a seat could be brought back from the star before too, but did not appear on the map until the next place.
Tests: `tests/deus.spec.mjs`.
<!-- SECTION:NOTES:END -->
