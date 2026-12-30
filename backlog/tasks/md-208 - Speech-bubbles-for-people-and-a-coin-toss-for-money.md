---
id: MD-208
title: Speech bubbles for the people of a place, and a coin toss for money
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: medium
ordinal: 208000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "When players interact with NPCs I'd like to see a generic speech bubble from the NPC. If they have something specific to say (story) let's see if we can have that in the bubble. When players purchase or find coin, I'd like to see a coin flip animation."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/moments.js, on every device, from the public events alone. An event may carry `say` {x, y, t}: who stands there speaks. Somebody talked to says what they tell (story clues, thanks and rumours too), or three dots when it is nothing worth hearing; a trader has a line for every deal; a freed captive says "Thank you!" and then what they know. The bubble stays inside the visible map and goes after the time it takes to read it (3 to 11 s).
A coin (gold, silver or copper) is tossed over the hero who buys, sells, pays for a bed or finds money in a body, a chest or a hand; over the purse when the trader's sheet is open. A gem "worth 50 gp" tosses none.
Found by the tests: an animation running for as long as the bubble stood slowed every redraw; only its coming and going move now.
Test: `tests/table-moments.spec.mjs`, `tests/shops.spec.mjs`, `tests/people.spec.mjs`.
<!-- SECTION:NOTES:END -->
