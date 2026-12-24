---
id: PD-478
title: Bots give up in front of a door they have not opened
status: Review Complete
assignee: []
created_date: '2026-12-24T01:30:00Z'
labels:
  - v5.1
dependencies: [PD-364]
priority: high
ordinal: 478000
---

## Description

Found while checking PD-476: with ten "Just me" tables on the version before the new look, one stopped with "Nothing new for 3 rounds" although two closed doors were still to be opened and a bot stood at one of them. The walk back through known rooms had used the three quiet rounds up (PD-364). Not caused by the new look.

## Acceptance Criteria

- [x] A bot's step towards a place it knows and has not seen is not a quiet one
- [x] At most 16 such steps since the last find, so a party that gets nowhere still settles
- [x] The three-round rule is unchanged for people and for bots that only follow

## Implementation Notes

`way` on a queued move (botrun.js, the explorer's step), `WAYS` and `countQuiet` in encounter.js. Tests: tests/table-quiet.spec.mjs, both "PD-478" cases; the door case fails without the change. Review Complete: a rule fix proven by test.
