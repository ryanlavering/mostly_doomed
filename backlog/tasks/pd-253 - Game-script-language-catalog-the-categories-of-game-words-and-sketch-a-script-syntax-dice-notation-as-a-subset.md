---
id: PD-253
title: >-
  Game script language: catalog the categories of game words and sketch a script
  syntax (dice notation as a subset)
status: To Do
assignee: []
created_date: '2026-12-08T09:07:00Z'
labels:
  - grammar
  - games
  - design
  - v4.4
  - v5.x
dependencies: []
priority: medium
ordinal: 459000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner idea (2026-12-08): expand the dice grammar to describe game turns, actions, scoring, etc. Keep the catalog of game-language word categories as we add and consider games, and work out how to express them in a script-like language of which our dice notation is a subset. First pass is in docs/design/game-script-language.md (11 categories mapped onto Yacht, Farkle, Pig, Craps, Liar's dice, Story dice and the dreidel spike, plus Pig and dreidel sketched as scripts and open design questions). Next: keep the table current when a game is added, do the die/face grammar overhaul (PD-251) first, prototype Pig and dreidel as scripts compiled to the existing engine interface (info/init/status/rollSpec/act/result).
<!-- SECTION:DESCRIPTION:END -->
