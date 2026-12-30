---
id: MD-200
title: 'Report a bug, in the menu, as in Pretty Dice'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 200000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "an easy to find 'file a bug' button in the menu like we have for pretty dice. Same setup."

The setup there (PD-248, PD-480; `src/main.js` from "PD-248: Report a bug", `src/debuginfo.js`, `docs/design/bug-report-triage.md`):
- a menu item "Report a bug" with a small sheet: Open GitHub (a plain link to the short issue form in a new tab), Copy debug info, Save debug info, Close;
- the link fills in version, device, browser and where the user is; nothing is sent until they submit the form on GitHub;
- debug info is optional, and typed names are replaced unless the user says otherwise.

Here: visible in the menu itself, not inside Help. The form is `.github/ISSUE_TEMPLATE/` of this repository (two forms lie there: keep one). Debug info holds the table's state and the last events. It must have no invite code, no room id and no secret in it, and for a player only what that player may see. GitHub reports are public, and the sheet says so.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/bugreport.js; the eighth and last entry of the menu, also for players. One form is kept: `.github/ISSUE_TEMPLATE/bug.yml`. The debug info is the state every device shares (never the DM's own map or world record), the last five page errors and what the form is told; ids of people and of the table are always replaced. `unpack()` reads it back.
Tests: `tests/table-bugreport.spec.mjs`.
<!-- SECTION:NOTES:END -->
