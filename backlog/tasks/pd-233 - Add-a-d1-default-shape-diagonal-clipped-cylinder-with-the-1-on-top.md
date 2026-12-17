---
id: PD-233
title: 'Add a d1 to the dice list: default shape is the diagonal-clipped cylinder, the "1" on top'
status: To Do
assignee: []
created_date: '2026-12-04T17:45:00Z'
labels:
  - feature
  - oddball
  - v4.3
  - whenever
dependencies: []
priority: low
ordinal: 430000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner request (2026-12-04): add a d1 to the More dice list. Its initial/default shape is the "diagonal clipped cylinder": a cylinder (barrel) with both ends clipped at 45 degrees so the bottom is weighted, and the single "1" label sits on the top of the barrel. A d1 always shows 1; the point is the object (a novelty die that always lands the same way), so it needs a weighted, self-righting shape that reads 1 face up every time.

Open design points: N_MIN is 2 today (src/oddball.js, grammar and More dice number list), so d1 touches the grammar (`d1`, `3d1`), the sides list and the roll pipeline (result always 1, no fairness record needed; the fairness slider must not hide it); shape family and variant naming (plain d1 = the clipped cylinder; other d1 shapes later, e.g. a ball or a coin that always lands heads); the 45 degree clip planes and a centre-of-mass offset so it always settles with the "1" cap up (check the engine's rest detection and that it never rests on a clipped end); label placement on the top face of the barrel and how numerals/rim paint treat it; thumbnail chip and description.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 d1 is listed in More dice (and parses as d1 / 3d1) with the diagonal-clipped cylinder as its default shape, labelled 1 on top
- [ ] #2 Over many throws it always rests with the 1 up (no re-rolls needed beyond normal rest detection); a spec measures it
- [ ] #3 The grammar, history, chips, design JSON and the fairness slider treat it as an exact die (never hidden by the slider)
- [ ] #4 Per-feature tests pass; goldens unaffected unless the sides list changes
<!-- AC:END -->
