---
id: MD-153
title: 'Second edition rests - wounds are treated and a night is not all'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 153000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 7a of docs/design/second-edition.md. Until now a short rest healed nobody in these rules and a night healed all.

An hour: whoever is best at Medicine (trained, on their feet) treats each of the hurt once, a check against 15: 2d8, 4d8 on a critical success, 1d8 lost on a critical failure. A night: Constitution times level, spells and the font, and the treating twice. Bots do it by themselves, a person taps. The Stabilise hint names the right DC in each rule set. Tests: tests/pf2-rest.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
