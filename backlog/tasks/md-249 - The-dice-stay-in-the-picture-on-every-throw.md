---
id: MD-249
title: 'The dice stay in the picture on every throw'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 249000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
With I throw mine, every throw after the first could be an empty mat: the total came, the dice were not seen.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Put away (display:none) the frame of Pretty Dice had no size, its camera divided nought by nought, and the view never came back until a reload. src/table/dicemat.js: away, the frame keeps its size but is not visible, and its drawing waits until it is shown. Found while taking pictures for the 1.0 review. The same guard belongs in Pretty Dice (resize in src/main.js with a stage of no size). Test: tests/table-dicemat.spec.mjs (MD-249, and the real throw page when a checkout is beside this one).
<!-- SECTION:NOTES:END -->
