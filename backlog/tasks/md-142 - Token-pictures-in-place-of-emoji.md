---
id: MD-142
title: 'Token pictures of our own in place of emoji'
status: Done
assignee: []
created_date: '2026-12-28T07:50:00Z'
labels:
  - look
dependencies: []
priority: high
ordinal: 142000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-27: "Are there any open source, commercial allowed glyph/sprite sets we could use instead of emoji? I'd like to see a few previews."

Preview with a size slider: https://claude.ai/artifact/WR4haRCAYDj5NaoKFwzsEm

- Dungeon Crawl tiles (github.com/crawl/tiles, CC0, 32 px): the widest range; heroes in layers, so a token can show its armor and weapon. Leave out what TILES_UNDER_UNKNOWN_LICENSE.md lists and the files named after film and book characters.
- Tiny Dungeon and Tiny Creatures (Kenney, Clint Bellanger; CC0, 16 px): reads best when small, about 20 KB.
- game-icons.net (CC BY 3.0, credit each artist): for buttons, badges, conditions and the log.
- Fluent Emoji (Microsoft, MIT): as now, but the same on every phone.

Owner, the same day: Dungeon Crawl first, then after seeing it on a token: "too complex for our token size. Try tiny dungeon set", "I like that balance". The buttons get game-icons: MD-143.

Built: Menu > Tokens goes round simple pictures (Tiny, the first choice), detailed pictures (Dungeon Crawl; heroes are a body of the species in the clothes of the class), emoji, letters. Every monster of both rule sets has a picture in both sets; a few animals the Crawl set lacks come from the Tiny one; an unknown name keeps its letters. Who had switched the emoji off keeps the letters. On fine screens the map is drawn up to twice as sharp. A hero's initials stand at the foot of the picture, and the class badge is left out there (the skull of the dead stays). Tests: tests/map-pictures.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
