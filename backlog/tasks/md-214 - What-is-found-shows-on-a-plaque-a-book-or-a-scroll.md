---
id: MD-214
title: What is found shows on a plaque, a book or a scroll
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 214000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "I'd like a similar effect for waypoint messages, except the message should show up like a plaque rather than a speech bubble." And: "We could also do a book and a scroll effect, if the info is in a book. / or a scroll"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Waypoints are taken to be the starred things in a room that somebody looks over. What the look shows now stands over the thing, with its name: on a wooden plaque, on two pages of an open book (books, ledgers, diaries) or on a scroll (letters, notes, lists, maps). `src/table/writing.js` tells which from the public words alone. A ring marks the thing; there is no tail, for nobody speaks.
They share the queue of the speech bubbles: one at a time, play waits, a tap goes on, and the time grows with the length.
Nothing found: the first who looks gets the thing's own description, the next one nothing new.
Test: `tests/table-moments.spec.mjs`.
<!-- SECTION:NOTES:END -->
