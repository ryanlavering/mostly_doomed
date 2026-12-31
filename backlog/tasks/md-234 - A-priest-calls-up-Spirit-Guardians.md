---
id: MD-234
title: 'A priest calls up Spirit Guardians'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 234000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Part of MD-147. A priest casts Spirit Guardians from its two third-level slots: spirits 15 ft around it that go where it goes. A foe that begins its turn there, or walks in on its turn, makes a Wisdom save (once a turn): 3d8 radiant, half on a save. Steps there cost its foes double. It ends when the priest falls or loses concentration.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cast with two foes within 15 ft (after a walk if need be), or for a last foe above half its hit points; before the Spiritual Weapon. Drawn as pale wisps on the floor. Also fixed: spiders, ettercaps and driders no longer pay double in webs. Heroes cannot yet lay the spell on the table. Tests: MD-234 in tests/table-foecast.spec.mjs.
<!-- SECTION:NOTES:END -->
