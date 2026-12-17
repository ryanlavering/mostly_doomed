---
id: PD-251
title: >-
  Overhaul roll grammar: consolidate die metadata (faces, packs, seeds,
  ordering) into one coherent spec
status: To Do
assignee: []
created_date: '2026-12-08T06:20:00Z'
labels:
  - grammar
  - design
  - v4.4
  - v5.x
dependencies: []
priority: medium
ordinal: 457000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner (2026-12-08, review of the Help roll grammar): face definitions are the messiest part of the grammar ({pack#n}, #seed, !ordered, !same, limits). Overhaul them, and more broadly revisit how generic die metadata is specified (face info is only a portion of it). Consolidate like items in the grammar: one clear form for each concept, instead of separate suffixes and flags. Scope: list every die property the notation can set today (sides/shape modifiers, face labels, glyph packs, seeds, ordering, sizes, materials/designs, keep/drop and other roll rules), group them, propose a consolidated syntax with a migration path for existing notations (saved bags, URLs, tests), then update Help (src/help.js GRAMMAR), the parser, and the specs. Needs an owner design pass before code. Related: PD-249 (dreidel, needs a grammar for naming specific sides). Related: PD-258 (per-instance overrides of any style property, and per-face settings): design the two together.
<!-- SECTION:DESCRIPTION:END -->
