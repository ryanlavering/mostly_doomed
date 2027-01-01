---
id: MD-280
title: 'The world map after hundreds of maps: complete, clear and quick'
status: To Do
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 280000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: the score card says 300 maps and 211 wins, but the world map does not show that; with many maps it gets slow and jumbled.

Owner, same day: handle several levels on top of each other better. Perhaps a colour for each level's tiles; perhaps the scroll position ghosts the upper levels when one looks at, say, Below 2. On desktop the world map belongs in the main view and the place picked in the side bar; something similar on a phone if it makes sense.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Seen in the code, not measured yet: the score counts every place left, also the same one again; g.world keeps 200 places at most, the newest 60 with a picture (worldstate.js); the slanted map draws every slab and picture anew whenever the map of the place changes (drawIso in worldpane.js); floors are pushed down below each other, so a wide world gets very tall (isoLayout). The owner was asked for the saved game. The banner about unsent changes showed in Just me on the same picture: look at it too.
<!-- SECTION:NOTES:END -->
