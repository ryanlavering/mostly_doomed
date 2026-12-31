---
id: MD-247
title: 'A swarm read a rulebook paragraph into the log with every hit'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 247000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in long unattended games (seeds 103, 105, 106): each hit of a swarm logged "Beaks on X: Variant: Insect Swarms Different kinds of insects can gather in swarms...". The next section of the rulebook had run on into the text of the attack.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The run-on section is cut from the attack before it is used. Test: tests/table-monster-riders.spec.mjs (every swarm in the pack).
<!-- SECTION:NOTES:END -->
