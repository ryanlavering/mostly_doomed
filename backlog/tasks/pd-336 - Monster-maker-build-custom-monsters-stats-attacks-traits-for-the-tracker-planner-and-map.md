---
id: PD-336
title: >-
  Simple monster picker: add monsters from the SRD tables to the tracker and map
  in a few taps
status: Review Complete
assignee: []
created_date: '2026-12-19T01:20:00Z'
updated_date: '2026-12-19T18:41:00Z'
labels:
  - dm-kit
  - idea
  - owner-feedback
dependencies: []
ordinal: 620000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner clarification 2026-12-18: what was wanted is a simple way to add monsters picked from the tables (the SRD monster pack), not a full maker yet. Pick by name/CR/type from the pack list, set a count, and add straight to the tracker (group add) and, optionally, place on the map with the right footprint size. Reuse the existing pack search and tracker group-add where they exist; make it reachable from the table/DM view without hunting. Feeds the encounter planner (PD-142.14.21) and scenario generator (PD-331). Custom monsters are the separate, later card for the full maker.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-18: Browse button in the tracker add form (src/monsterbrowse.js pure filter, panel in src/main.js initAddForm, css in app.css). CR band + kind + name filter, count box, one tap adds N rows with pack ref, HP, AC. Tests tests/monster-browse.spec.mjs; screenshots test-results/shots/monster-browse*.png. Placing on the map still uses the Place token tool, which lists tracker monsters; a direct add-and-place is a follow-up.

Owner 2026-12-19: adding monsters in the initiative tracker is for on-the-fly changes only. The primary place to create/prepare monsters is the map builder (PD-338 placement tools); reuse this Browse picker there.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): monster-browse.
