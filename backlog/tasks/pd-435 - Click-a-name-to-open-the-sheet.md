---
id: PD-435
title: 'Clicking a character name opens their sheet'
status: Review Complete
assignee: []
created_date: '2026-12-23T01:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 736000
---

## Description

Owner, 2026-12-22: "Clicking a character''s name from anywhere should bring up their full sheet. On desktop, sheet shows in the left hand bar. On mobile it could be there or jump straight to bag."

Plan: a show-sheet call beside window.__pd.playAs in src/main.js (selectChar, chars.go sheet, dockSheet); on a phone close the table pane first. Only sheets this device holds can open in full; for another player''s character show the public card.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-sheetlink.
