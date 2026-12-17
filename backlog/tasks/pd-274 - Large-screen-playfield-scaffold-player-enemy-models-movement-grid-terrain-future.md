---
id: PD-274
title: >-
  Large screen: playfield scaffold (player/enemy models, movement grid, terrain)
  - future
status: To Do
assignee: []
created_date: '2026-12-12T22:32:00Z'
labels:
  - v5.0
  - game-table
  - large-screen
  - v5.x
milestone: m-3
dependencies:
  - PD-264
ordinal: 477000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Placeholder for the common middle area content, to be added incrementally: model objects (player, enemy) with owner and permissions (DM moves enemies and terrain, players move their own), a movement grid with snap and distance, terrain pieces, and their ops in the shared log with the character sheet links (PD-264). First step is only the data model for placed objects (id, kind, owner, position, facing, home) so Dense mode can reset them; visuals and tools come later.
<!-- SECTION:DESCRIPTION:END -->
