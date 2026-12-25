---
id: MD-15
title: Move the 5e rules into their own rule set folder
status: In Progress
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T17:05:00Z'
labels:
  - rules
dependencies:
  - MD-1
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/design/rule-sets.md: other rule sets (Pathfinder, our own) must be able to stand beside 5e.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First round (2026-12-25, branch md-15): check, turn and down of the table's 5e rules are in src/rulesets/5e/{check,turn,down}.js, asked for through rulesetOfTable(g) (src/rulesets/table.js). No behaviour change: tests/rules-golden.spec.mjs (five seeded fights and every rule op, hashed from the code before the move). Also rule-sets.spec (unknown rules are shown and kept, the parts import nothing) and table-boundary.spec (src/table and src/map may import rulesets/table.js). Left to do and what stands in the way: docs/design/rule-sets.md, 'Where it stands'.
Second round (2026-12-25, branch md-15): conditions, distance, rest and reward are in src/rulesets/5e/ too. No change of 5e behaviour: the golden net was extended to the four parts before the move and its hashes held. Tables of unknown rules now also refuse g/cond, g/rest, g/restans, g/resthd and g/award. Left over: rule-sets.md, 'What the second round left'.
Step 3 (2026-12-25, branch md-15): the ?debug toy has its own check, turn, down, conditions and distance (src/rulesets/toy/); tests/toy-rules.spec.mjs plays a fight won and one lost with it over the reducer. 5e golden hashes unchanged. What is still 5e only: rule-sets.md, 'Still 5e only'.
<!-- SECTION:NOTES:END -->
