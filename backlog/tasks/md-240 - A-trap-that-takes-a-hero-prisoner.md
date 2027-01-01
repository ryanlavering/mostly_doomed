---
id: MD-240
title: 'A trap that takes a hero prisoner'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 240000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Sometimes trigger one on one, and if the trapped player fails they are blind and taken to a future encounter (next new map) as a prisoner that must be saved."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
For version 2.0, with quests (owner, 2026-12-31).
Plan: one hero alone against the trap; on a failure they are blinded and gone, and lie as the captive in the next new place; freed there, they are back in the party. House rule to switch it off.

Built 2027-01-01: a snare waits for a hero with no friend within 25 ft; who fails a Dexterity save is taken, and is the captive of the next new place with monsters, guarded; freed, they are back in the party on the spot. House rule "Snares that carry a hero off". Tests: tests/traps.spec.mjs; unattended games with a snare in every place: taken, found and freed again, no errors.
<!-- SECTION:NOTES:END -->
