---
id: MD-94
title: 'Exits drawn smaller and softer'
status: Done
assignee: []
created_date: '2026-12-26T07:10:00Z'
labels:
  - playtest
dependencies: []
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Exits are a little heavy handed in the drawing. Let's make them more subtle or smaller."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A soft arrow (or steps with one) inside its own square, no box, a small name: src/map/waymark.js drawExit. The loud mark stays for the way out of a flight and for "This way".

Tested: tests/map-entries.spec.mjs
<!-- SECTION:NOTES:END -->
