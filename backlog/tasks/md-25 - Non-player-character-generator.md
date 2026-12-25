---
id: MD-25
title: Non-player character generator
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T00:43:00Z'
labels:
  - dm
dependencies: []
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-329.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Landed with src/map/people.js (tests/people.spec.mjs). Captives in rolled scenes are made up by place; the DM puts down a person in the map editor under Things, and edits name, look, wants, knows, prize and DC in the list. Left for later: a captive who is unconscious when the party moves on never tells what they knew; people as standing parts of a place come with MD-32.
<!-- SECTION:NOTES:END -->
