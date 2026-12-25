---
id: MD-20
title: 'Table security: signed operations and permission hardening'
status: Needs Review
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T14:23:00Z'
labels:
  - network
dependencies: []
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-266.

Since MD-21 also: a cut of the log (lib/game_table takeCut) is believed from anybody when the receiver was away, and `by` is only a claim, as the author of an op is. Signing must cover both.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-25 (branch md-20), docs/design/signed-table.md: signed actions and signed cuts, protocol 3, saved table 3. Member ids are unchanged (identity.js reads the identity Trystero stored; vendor file not rebuilt).
Tests: lib/game_table/test/signed.test.mjs (run by tests/table-signed.spec.mjs), lib/game_table/test/cut.test.mjs, tests/table-signed.spec.mjs 'a device keeps its member id'. Catch-up of 1,200 actions in the browser: 0.19 s, 0.88 s with the CPU slowed 4x. lib/game_table/test/e2e.mjs passed once on the public relays (three profiles, 2026-12-25).
Limits (library README): a member away over both a change of host and the upgrade needs a fresh invite; a former host can date actions back; two actions with one number; no rate limit. Permission hardening beyond names is not part of this.
<!-- SECTION:NOTES:END -->
