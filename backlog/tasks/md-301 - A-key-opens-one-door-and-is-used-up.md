---
id: MD-301
title: 'A key opens one door and is used up'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 301000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-02: using a key in a door uses up the key; then: leave it at key level and they get used, ignore uniqueness.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A key still fits any lock within the reach of its level, but opens one and is gone: off the ring and out of the bag of whoever carries it. The plainest key that fits is used. Going back in time gives it back. Tests: table-keys.spec.mjs, MD-301 and the Full auto one.
<!-- SECTION:NOTES:END -->
