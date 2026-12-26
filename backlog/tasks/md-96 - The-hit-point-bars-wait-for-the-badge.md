---
id: MD-96
title: 'The hit point bars wait for the badge'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "plus and minus badges sometimes come late, a moment after the effect is shown on e.g. hit bars."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The bars were early: a badge waits until the blow lands. The bar of a token waited too, but not for spells and saves; the one in the party row never did.

Tested: tests/table-tally.spec.mjs
<!-- SECTION:NOTES:END -->
