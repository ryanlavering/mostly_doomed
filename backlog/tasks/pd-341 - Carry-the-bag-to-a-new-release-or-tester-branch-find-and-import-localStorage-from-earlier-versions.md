---
id: PD-341
title: >-
  Carry the bag to a new release or tester branch: find and import localStorage
  from earlier versions
status: To Do
assignee: []
created_date: '2026-12-19T19:03:00Z'
labels:
  - ux
  - idea
  - owner-feedback
dependencies: []
ordinal: 625000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-19, for later. When I visit a new release/tester subpage (e.g. a new branch preview) my bag should come along, without hand export/import. Idea: detect existing Pretty Dice storage from earlier releases and offer 'Import your bag from <version>?' on first visit.
Things to check first (not yet verified): localStorage is per ORIGIN, not per path. Pages previews at one host share one origin across subpaths (/v5.1-dev/, /v4.2/ ...), so they may already see the same keys (prettydice.v1 and friends); the real gaps are likely other origins (localhost ports, artifact hosts, a custom domain), a branch that bumps a storage key or schema version, and keys one branch writes that another ignores or overwrites. Also decide what 'import' must not do: never silently overwrite a newer bag with an older one; take a backup copy before importing; run the existing schema migrations; skip huge or per-device items (map picture blobs, table identity).
Options: (a) same-origin: scan keys, show versions found, 'Import' button with preview of counts (dice sets, characters, bag items); (b) cross-origin: a small bridge page on the old origin plus postMessage from a hidden iframe, or a one-tap export file/QR; (c) at least make Export/Import bag one obvious button on the start screen. Related: the bag Save/Load/Copy JSON buttons (PD-128), PD-53, the v5.0 replay/debug blob.
<!-- SECTION:DESCRIPTION:END -->
