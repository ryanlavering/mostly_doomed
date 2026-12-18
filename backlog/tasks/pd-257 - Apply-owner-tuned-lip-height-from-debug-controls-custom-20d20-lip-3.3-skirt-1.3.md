---
id: PD-257
title: >-
  Apply owner-tuned lip height from ?debug controls (custom|20d20: lip 3.3,
  skirt 1.3)
status: To Do
assignee: []
created_date: '2026-12-09T00:12:00Z'
labels:
  - feedback
  - walls
  - v5.x
dependencies: []
ordinal: 463000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner reviewed the ?debug controls (2026-12-08) and the skirt/lip adjustment feels good. Capture: combo custom|20d20, tray halfX 6.88 / halfZ 10.33, skirt 1.3 (= APRON_DEFAULT), lip override h 3.3 (repo WALLH_DEFAULT is 1.9; the last roll in the capture ran at 3.5), engine e7, 20d20 result had 3 leaning dice. ON HOLD: owner is still working with the settings; do nothing until told. Open question when taken up: per-combo built-in default vs global WALLH_DEFAULT (global needs ENGINE_VERSION e8 and a golden reset). Do not push or reset goldens; goldens reset happens at the next major round of fixes.
<!-- SECTION:DESCRIPTION:END -->

<!-- verified 2026-12-17 (4.x close-out): v5.x: tuned lip height (3.3) never applied; WALLH_DEFAULT is still 1.9; with the walls cards -->
