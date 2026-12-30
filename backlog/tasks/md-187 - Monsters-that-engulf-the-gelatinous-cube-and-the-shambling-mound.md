---
id: MD-187
title: 'Monsters that engulf: the gelatinous cube and the shambling mound'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 187000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The gelatinous cube only slapped and the shambling mound only slammed. Both are known for wrapping people up.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The cube uses its action to flow over whoever its next step would cover: a Dexterity save each, up to four inside, restrained and shut in, acid each turn. The mound engulfs whom both slams of a turn hit: one at a time, blinded and restrained, still within everybody's reach, a Constitution save against the damage each turn. Whoever is inside breaks free with an action; a friend beside a cube can pull them out (`g/pull`) and is burnt. A DM who plays by hand has an Engulf button. Built on MD-186 (src/table/gullet.js, gutrun.js, `laySweep` in castrun.js). Bots do not pull yet. Tests: `tests/table-swallow.spec.mjs`, `tests/table-engulf-ui.spec.mjs` (390 and 320 px); also watched two whole fights in full auto.
<!-- SECTION:NOTES:END -->
