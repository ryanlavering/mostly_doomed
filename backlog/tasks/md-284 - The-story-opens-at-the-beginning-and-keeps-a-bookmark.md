---
id: MD-284
title: 'The story opens at the beginning and keeps a bookmark'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 284000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: start at the beginning and scroll down; the furthest line read is the bookmark for next time; it can be placed by hand and then does not move.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Rules in docs/design/chronicle.md (Where it opens). Latest jumps to the newest line without moving the bookmark. Tests: chronicle.spec.mjs 'MD-284' at 390 and 320 px.
<!-- SECTION:NOTES:END -->
