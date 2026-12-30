---
id: MD-211
title: Only a tied vote is asked about, and a coin settles it
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
  - ui
dependencies: []
priority: high
ordinal: 211000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "In overwhelm, if the party is 3:1 then player vote doesn't matter. Tie with no player vote gets coin flip."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
All three votes (overwhelmed, half the party down, creep by or attack). A majority decides at once: no buttons, no ten seconds, and it cannot be overruled. On a tie whoever watches a Full auto game has ten seconds; with no answer, or with "Ask me at major moments" off, a coin decides (it used to be: stand). A tie at a table with several players is settled by the coin too. The log says so: "by the toss of a coin (2 to flee, 2 to stand)".
The coin falls on the DM's device and travels in the op (`g/flightvote {count, coin}`), so every device has the same result.
Test: `tests/table-flight.spec.mjs`, `tests/table-hard.spec.mjs`, `tests/table-sneakroom.spec.mjs`.
<!-- SECTION:NOTES:END -->
