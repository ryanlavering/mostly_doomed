---
id: PD-277
title: 'Table: tap any object for an info sidebar with a link to its stats page'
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
  - PD-274
  - PD-264
ordinal: 480000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-12. Tapping anything on the table (dice, trays, player and enemy models, terrain, grid cells) brings up info and/or a link to the relevant stats page in a sidebar (character sheet, enemy stat block, die design, set/bag entry). Needs: ray picking on touch and mouse, and a cursor or controller-phone pick on a TV; a kind + id on every placed object mapped to its info page (PD-274 data model); sidebar as a bottom sheet on phones; visibility follows permissions and hidden info (PD-264, PD-265), e.g. enemy stats DM-only; selection is local, optional shared ping/highlight later. See docs/design/game-table-integration.md, Tap for info.
<!-- SECTION:DESCRIPTION:END -->
