---
id: PD-258
title: >-
  Per-instance overrides in the grammar: any style property on one die, and
  per-face settings
status: To Do
assignee: []
created_date: '2026-12-10T20:50:00Z'
labels:
  - grammar
  - design
  - v5.x
dependencies:
  - PD-251
priority: medium
ordinal: 464000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner (2026-12-10), to be designed together with the face grammar (PD-251): a way to say that ANY die style property is changed for just this die term (or this one die), overriding the base value. This is different from `@design`, which sets the whole style. Per-face settings are included: a face can override the same properties for itself.

Example the owner gave: "this die is green, face 6 is extra large, face 1 shows a pip". Candidate shape (not decided): `1d6@bone[color=green]{6:[size=1.4], 1:pip}` or similar; the point is one consistent override form at two levels (die, face), not a new flag per property.

Scope for the design pass: (1) list every style property a design carries today (substrate, colours, font, numeral size, relief, filigree, d6 pip style, radius, panel, and so on) and say which may be overridden per die and which per face; (2) resolution order: base design < set < die override < face override (compare custom-set-grammar.md: set face content overrides a design's default faces); (3) syntax that stays inside the single notation (no second language), round-trips through fmtNotation, saved bags (bag v2 only if needed) and URLs; (4) per-face settings beyond style: label, glyph, value, pip versus numeral, size; (5) how the Design tab shows an instance that carries overrides, and how a per-instance override differs from "Save as copy". Needs an owner design pass before code.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Design note agreed by owner (syntax, resolution order, property list)
- [ ] #2 Parser and fmtNotation round trip; unknown property or face gives a clear error
- [ ] #3 The example works: a green die with face 6 extra large and face 1 as a pip
- [ ] #4 Help (src/help.js GRAMMAR) and specs updated
<!-- AC:END -->

Owner 2026-12-17: the real solution is the ability to override ANY option, which means naming all the options, then reviewing and adjusting them. That is 5.x (or when needed), not 4.5.
