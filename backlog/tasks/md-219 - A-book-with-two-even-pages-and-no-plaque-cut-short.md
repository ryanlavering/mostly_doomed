---
id: MD-219
title: A book with two even pages, and no plaque cut short
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 219000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Books should stay symmetrical around spine -- saw an odd long one. Print should run on both pages in two columns, if we can make that work. / I saw some cases in free-movement where one would come up and almost immediately be dismissed by a second. Think there's a wrinkle in the wait loop if two players are moving at once."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Book: two columns of the same width with the spine in the gap; the print runs from the left page to the right one and is shared out evenly, so a long text makes both pages longer.
Cut short: since MD-218 a plaque with only a description gave way at once to the next words, so two characters looking at things together wiped each other's. Now each has its full time or a tap. A description still holds nobody up while it is alone; with something waiting behind it, play waits until all are read. A trader's new word still replaces the last one from the same trader.
Test: `tests/table-moments.spec.mjs`.
<!-- SECTION:NOTES:END -->
