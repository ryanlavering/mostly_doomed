---
id: PD-278
title: 'Table: zoom to any player''s tray or the common middle'
status: To Do
assignee: []
created_date: '2026-12-12T22:33:00Z'
labels:
  - v5.0
  - game-table
  - large-screen
  - v5.x
milestone: m-3
dependencies:
  - PD-275
ordinal: 481000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-12. Any player's tray area or the common middle can be zoomed to: animated camera framing of that region and a way back to the whole table. Works in Sparse and Dense (in Dense the regions are zones of the shared area). Entry points: tap/double-tap a region, a region list or minimap, "my tray" and "whole table" shortcuts, and "zoom here" from the info sidebar (PD-277). View is local per device, not synced; optional follow-the-roller auto-zoom. Needs region bounds from the layout cards (PD-275, PD-276) and must keep picking and the sidebar working while zoomed. See docs/design/game-table-integration.md, Zoom to a tray.
<!-- SECTION:DESCRIPTION:END -->
