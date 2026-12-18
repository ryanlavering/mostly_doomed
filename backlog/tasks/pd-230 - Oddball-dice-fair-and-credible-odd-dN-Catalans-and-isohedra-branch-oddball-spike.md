---
id: PD-230
title: >-
  Oddball dice: fair and credible odd dN, Catalans and isohedra (branch
  oddball-spike)
status: Done
assignee: []
created_date: '2026-12-03T22:28:00Z'
updated_date: '2026-12-03T22:37:00Z'
labels:
  - oddball
  - v4.3
dependencies: []
priority: high
ordinal: 419000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Umbrella card for the oddball dice work, owner request 2026-12-02. Branch oddball-spike (origin), design and results in docs/design/oddball-dice-design.md, owner review artifact https://claude.ai/artifact/GCE3ajPmWBds5Jc9KEUA31, decision log in session memory (pretty-dice-oddball-decisions). Goal: every fair 'regular' polyhedron plus credibly fair odd dN (d1 parked) for any N up to 120, with a More dice control, dN~variant grammar and measured fairness. Related: PD-229 (specialty non-numeric face sets).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Pass 6a: tray-wide low-apron walls adopted after visual and code-path check; seeded spec failures (farkle, yahtzee hold, hold rings, oddball d5/d61, bag thumbnails) fixed or explained; full suite clean
- [ ] #2 Numeral pass: antipode glyph ink-centering, underline on numerals that read differently rotated 180 degrees (setting, on by default everywhere), filigree masked around numerals, ~long = face-numbered layout (~longface retired)
- [ ] #3 Gum/gem pass: ~barrel rename of the odd truncated spheres, ~gem (tuned polygon) and ~gum (round flats) variants, generic tuned d7, recalibration under the current engine version, fairness slider ('Allow approximate dice with fairness at least X%', default 98%), dN defaults to tuned only when it passes the threshold else exact mapped
- [ ] #4 Calibration farm for ~gum and ~gem up to N=100 with stored chi2, p-value, samples and TV bound per die, stamped with engine version
- [ ] #5 Merge to main only on owner go: full npm test, backlog cards moved, worktree cleaned
- [ ] #6 STL and 3MF export (PD-23, with true relief PD-80): mm size, watertight solid, engraved numerals and underlines, face-panel and filigree insets, fairness/print notes (solid, 100% infill) in the spec sheet
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done so far (branch oddball-spike, origin head 85f0465 plus later work in progress): Phase 0 to 2 shapes and any-N mapped carriers, More dice two-column control and grammar, antipode numerals, coin flick spin, contact-order solver, no-nudge lean/reroll, name audit, rounder kis-type dice and roundness slider, coin apron walls (engine e4), glare fix. Known open: d7~gum polygon pooled chi2 61.4 (experimental), tuned dice N>=37 fail chi2 under older calibration, d48 ratio 0.881 near its family ceiling 0.886. Not merged.
<!-- SECTION:NOTES:END -->
