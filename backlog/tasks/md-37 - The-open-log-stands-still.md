---
id: MD-37
title: 'The open log stands still and shows long texts whole'
status: In Progress
assignee: []
created_date: '2026-12-24T11:00:00Z'
labels:
  - table
dependencies: []
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "Reading back the detailed log is hard because it keeps jumping around. Some long text for cut off with ellipses and I wanted to know more."

Built (src/table/logview.js): while the log is open nothing in it moves; new lines are counted in a bar on top and a tap brings them. Texts are kept to 300 characters instead of 140 and 200. The device keeps the last 400 lines instead of 60, until the page is reloaded.
<!-- SECTION:DESCRIPTION:END -->
