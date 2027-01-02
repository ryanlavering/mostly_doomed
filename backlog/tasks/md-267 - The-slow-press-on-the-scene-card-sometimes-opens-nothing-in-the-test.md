---
id: MD-267
title: 'The slow press on the scene card sometimes opens nothing in the test'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 267000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/deus.spec.mjs:97 (MD-61): without retries data-deusrow now and then stays at 1, about 1 run in 20, on main too (found by the tidy lane, 2026-12-31).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The test, not the game. With a probe, 13 of 60 runs failed, and in all 13 the card had been pushed down about 90 px between the hover and the press, so the press landed on "Long rest first". No press that landed on the button was lost. The test now waits until the card stays put and the pointer is on the button: 60 of 60 passed (tests/deus.spec.mjs, "a slow press on the scene card").
<!-- SECTION:NOTES:END -->
