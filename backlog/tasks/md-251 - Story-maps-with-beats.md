---
id: MD-251
title: 'Story maps with beats'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 251000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "premade named 'story maps' that are placed in the world that contain scripted keyframe portions of the story", opened by what the party has understood from story artifacts and quest rewards; "let things unfold organically while maintaining reasonable control over the plot and progression".
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First step landed: src/map/storymap.js, src/table/saga.js, sagapane.js, docs/design/story-maps.md; tests/story-maps.spec.mjs. To try: menu, Party or Story, Journal, Story maps. Still to come: walking people, doors, light, strength of a fight by level, placing a map in the world by what the party knows (MD-244).
<!-- SECTION:NOTES:END -->
