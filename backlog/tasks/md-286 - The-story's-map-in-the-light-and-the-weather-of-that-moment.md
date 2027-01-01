---
id: MD-286
title: 'The story's map in the light and the weather of that moment'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 286000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: 'In the story, I'd like to keep track of the time of day and weather so story maps render like the party saw them at that time in the story.'
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Each picture in the record keeps the hour and the weather; a new one is taken when they change. Older stories read them from the name of the place and the clock. Not yet: torchlight in dark places. Tests: moment.spec.mjs 'MD-286'.
<!-- SECTION:NOTES:END -->
