---
id: PD-434
title: 'A dead character is labelled wherever the name is printed, cheekily'
status: Needs Review
assignee: []
created_date: '2026-12-23T01:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 735000
---

## Description

Owner, 2026-12-22: "We need better labeling when a player is marked as dead. Basically everywhere their name is printed it should include (dead). We can get lively with it by providing a list of synonyms, like deceased, croaked, toasted, gone, departed, etc. Get cheeky with it."

Plan: one helper (g.dying[key].st is dead) with a stable synonym per character; use it in the nameOf functions and the places that print card.name. Do not change card.name itself.
