---
id: MD-227
title: 'Every tavern has an inn upstairs'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - world
dependencies: []
priority: high
ordinal: 227000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Long rests any time: A tavern should always have an inn upstairs, which provides private (usually monster free) rooms with beds that give the party access to a long rest at any time. The party must pay for their beds from the innkeep, who always is availble in the tavern."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Every tavern has an innkeeper by the bar, also one with a fight in it; a tavern visited before this change gets one when the party comes back. Paying gives the whole party a long rest at any time of day. Bots pay when somebody is badly hurt, worn out or out of spells and one of them has the money for all.
Every new tavern has stairs up. When the party moves on by itself, the floor above a tavern is without monsters three times in four. The rest itself is never disturbed.
Not changed: with the house rule "Things to look over in a room: none" there are no people, so no innkeeper either.
Tests: `tests/shops.spec.mjs`, `tests/map-gen.spec.mjs`.
<!-- SECTION:NOTES:END -->
