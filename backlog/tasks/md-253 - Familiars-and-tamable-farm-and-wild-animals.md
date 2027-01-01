---
id: MD-253
title: 'Familiars and tamable, farm and wild animals'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 253000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "we should definitely add familiars, tamable wild, farm, and wild animals to the game."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
For 2.0. Design: docs/design/quests.md, Animals: three steps (animals in places; animals that come along; familiars by the book).

Step 1 built 2026-12-31: 18 sorts of animals live in the places. Hens scatter, deer run, a boar warns first. Win one over with Animal Handling. House rule "Animals in the places". Tests: tests/herd.spec.mjs. 

Step 2 built 2027-01-01: an animal won over comes along, learns to trust its hero night by night, gets a name and is of use; farm animals can be bought. House rule "Animals that come along". Tests: tests/herd.spec.mjs; two unattended games without errors.

Step 3 built 2027-01-01: a wizard with Find Familiar calls one (10 gp, 70 minutes, or during a rest), it helps once every round and with searching, never attacks, and is gone when a foe hits it. Bots do it when they rest. Tests: tests/herd.spec.mjs; one of two unattended games had a bot call and use one, no errors in either. Not built: seeing through its eyes, touch spells through it, Find Steed.
<!-- SECTION:NOTES:END -->
