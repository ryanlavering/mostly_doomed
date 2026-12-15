---
id: PD-294
title: >-
  Words on faces: custom label lists and the face block v2 grammar (d3~d6 words
  die, 8-ball d20)
status: In Progress
assignee: []
created_date: '2026-12-14T07:19:00Z'
updated_date: '2026-12-14T07:26:00Z'
labels:
  - grammar
  - feature
  - v4.4
dependencies:
  - PD-251
priority: medium
ordinal: 483000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-13: a custom die whose faces show words, not numerals. Worked examples: d3~d6{"Red","Green","Blue sky"} (a cube with three words, each on two faces) and a magic-8-ball d20 with 20 answers. Also a cleanup of the face block: bare name = set, quoted = label, ; separates clauses, #seed, [n] picks, *count, =value, ;same, pack=/faces= full form; !same/!ordered dropped. Decisions: docs/design/custom-set-grammar.md, section Revision 2026-12-13. Renderer (polygon-fit word layout) is on local main. Sub-cards cover the rest.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 d3~d6{"Red","Green","Blue sky"} types, rolls and shows the words on the cube
- [ ] #2 A 20-answer d20 (8-ball) types, rolls and shows legible words
- [ ] #3 Old !same / !ordered give a clear error naming the new spelling
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-15 4.4 cut list (proposal, owner to confirm): 4.4 = words only. In: .1-.4 and .7 (Needs Review), .5 renderer follow-ups (mostly done; real-phone check of a 20-face word die open), .8 tests. Out: .6 list editor UI moves to 4.5 (lists are typed in the custom set box; saved sets, reload, roll, export all work). Before the tag: owner review, owner answers on the 32-char label cap and number-word fill, full npm test, phone check, release steps.
<!-- SECTION:NOTES:END -->
