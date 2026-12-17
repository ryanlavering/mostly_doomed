---
id: PD-265
title: 'Game table: hidden information (DM secrets, private hands)'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 470000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Every device holds the whole op log, so hiding needs a mechanism. Options: (1) honor-system hidden flag the UI respects; (2) per-recipient encryption of op payloads using member keys (admit flow already exchanges identities); (3) private ops sent only to the intended peer and kept out of the shared log. Ties to docs/design/games-hidden-info.md for the registry games. Start with (1) clearly labelled, design (2)/(3) before any game that needs real secrecy.
<!-- SECTION:DESCRIPTION:END -->
