---
id: MD-111
title: 'Emoji off centre on the iPhone'
status: Done
assignee: []
created_date: '2026-12-26T19:10:00Z'
labels:
  - bug
dependencies:
  - MD-109
ordinal: 111000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26, with screenshots: "Minor badge icons are sometimes off center" and "Player icons too."
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- Off centre were ⚔️, 🗡️ and 🧑‍🌾, all made of several codes; 🥷, 💂 and 🌿, of one code, were right. So the phone most likely measures the first kind wrongly when text is centred on a canvas. This was read off the screenshots, not measured on an iPhone.
- `src/map/glyph.js` draws each emoji once on its own, finds the drawn pixels and centres those. Token faces and class badges both use it.

Test: `tests/map-emoji.spec.mjs`, with the wrong measuring imitated.
