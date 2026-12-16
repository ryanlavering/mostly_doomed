---
id: PD-318
title: >-
  Undo stack from state diffs: roll back any number of changes, survives reload
  (follow-on to PD-308)
status: To Do
assignee: []
created_date: '2026-12-16T22:25:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 604000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner comment on JC-36 (2026-12-16): store a state diff per change so any number of changes can be rolled back in stack order, with less storage than snapshots. Today (PD-308) only the newest change can be undone from the log, from an in-memory closure; it does not survive a reload. Design notes: persist an inverse patch per log line (diff of the bag state without the log); apply patches newest first, then restore through the existing snapshot restore (bagSnap / undoCommit path) and re-render; the hard part is the baseline: changes made between two undoable actions (hand edits, rolls that touch state) would fold into the next line's patch unless a baseline snapshot is taken at every save. Decide arrays (whole-value or keyed by id), size cap, and what a rollback does to lines after it. Not easy, so deferred to 5.1+.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Any logged change can be rolled back, newest first, with a confirm per step
- [ ] #2 Rollback survives a reload
- [ ] #3 Storage per change is a small diff, with a cap
<!-- AC:END -->
