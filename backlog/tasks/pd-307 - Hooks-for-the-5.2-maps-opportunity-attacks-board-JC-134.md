---
id: PD-307
title: Hooks for the 5.2 map's opportunity attacks (board JC-134)
status: To Do
assignee: []
created_date: '2026-12-15T19:21:00Z'
labels:
  - v5.0
  - hooks
dependencies: []
ordinal: 593000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Requested by the 5.1 session, not urgent until 5.2d: H1 __pd.rollAttack(cid, attackKey) through the normal roll pipeline (required); H2 __pd.attacksOf(cid) with reach (monster pack has no reach: needs monster schema v2); H3 tracker rows carry size and speed; H4 optional turn-change event. Also export acOf (see PD-300). Do these after slice 3 so the pipeline is stable.
<!-- SECTION:DESCRIPTION:END -->
