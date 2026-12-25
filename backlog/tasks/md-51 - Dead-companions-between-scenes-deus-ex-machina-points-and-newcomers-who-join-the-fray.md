---
id: MD-51
title: >-
  Dead companions between scenes: deus ex machina points, and newcomers who join
  the fray
status: Done
assignee: []
created_date: '2026-12-25T00:56:00Z'
updated_date: '2026-12-25T02:35:00Z'
labels:
  - rules
dependencies: []
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-24: "When the party finishes a room but some have died, we could consider: 1. User gets 3 "deus ex machina" points (plus one for every 5 stages, max 3) to reanimate a dead party member between stages. Or 2. New party member(s) arrive shortly after the next stage starts, joining the fray (and replacing the dead companions). New party members should be one level below avg of the rest of the party but close to leveling up."

Proposed (waiting for the owner): both, as one house rule: both / points only / newcomers only / neither; start value both. Points: 3 at the start, +1 per 5 scenes survived, never more than 3 held; spent between scenes, the dead one is back with the party for the next scene. Anybody not brought back is replaced: a newcomer walks in by the way in during round 2 of the next fight (or after a few quiet rounds when there is none), rolls initiative, and takes the role the party lacks. Level: average of the living minus one, at least 1, one scene short of the next level. Full auto: newcomers only, points are left for the player. Today the dead are left behind and the party just gets smaller. Pieces there already: g/join (late initiative), pickClasses and fillParty (party.js), runTrail and dueLevel (trail.js).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner said yes 2026-12-24. Built: src/table/deus.js, trail.js (points, g/deus, g/recruit), house rule 'dead'; tests/deus.spec.mjs; decisions D219.
<!-- SECTION:NOTES:END -->
