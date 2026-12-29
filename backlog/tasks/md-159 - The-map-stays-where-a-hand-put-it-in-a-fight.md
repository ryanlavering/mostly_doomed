---
id: MD-159
title: 'The map stays where a hand put it during a fight, and badges stay on their tokens'
status: Done
assignee: []
created_date: '2026-12-29T05:00:00Z'
labels:
  - bug
  - map
  - phone
dependencies: []
priority: high
ordinal: 159000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "If I've repositioned the map by hand (pinch zoom or drag pan), zooms during fights seem to make the map jump around." And: "In that case I also see the die and hit badges misplaced."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- A map moved by hand was left alone only until the next turn, about a second with bots: then it zoomed (after a drag) or slid to whoever was up (after a pinch), even under the finger. Now it stays until the fight is over, until the next map, or until Follow is tapped, a button that shows only while the map is held.
- A zoom made before the fight is kept; the fight is brought into view once, as it begins.
- A map still gliding from a finger is no longer set back to where it was a moment before.
- The badges were laid over the page and put after the map in every frame, which lags where a phone scrolls or zooms by itself. They now lie in a layer of the map (.hpops) and move with it. The misplacement itself was not seen in Chromium; an iPhone has to show whether it is gone.

Tests: tests/map-frame.spec.mjs (MD-159), tests/table-watch.spec.mjs, tests/table-pops.spec.mjs.
<!-- SECTION:NOTES:END -->
