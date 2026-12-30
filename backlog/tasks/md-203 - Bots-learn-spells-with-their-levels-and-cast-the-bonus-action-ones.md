---
id: MD-203
title: 'Bots learn spells with their levels and cast the bonus action ones'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 203000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-197: bots did not cast Shield of Faith, Divine Favor, Hunter's Mark or Mass Healing Word. On the way it came out why some of them could never come up: in Full auto a new level brought no new spells, so bot paladins and rangers had none at all.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Learning: `moreSpells` (src/startkit.js) fills the room the class has, with spells the bots or the table can use; `settle` gives them to bots in Full auto and the log says which. A wizard's spellbook and a person's own character are left alone. New paladins and rangers of level 2 and up come with theirs.
Casting (src/table/bots.js): a hunter's mark or divine favor before a weapon blow, in a fight that will last; when the marked foe falls the mark moves on for a bonus action without a slot; a shield of faith on whoever has the most foes at their side; Mass Healing Word when three are at half their hit points or less, or two and one of them badly off. One concentration at a time, and who heals keeps a slot back.
The table adds what they do (src/table/boons.js): +2 to AC, a d4 radiant or a d6 more on a weapon hit. A person casts them from the palette too, where they used to be "the DM says what happens".
Left: higher slots add nothing to Hunter's Mark (it lasts one fight at most); bots of these rules still cast no damage spells that cost a slot.
Test: `tests/table-bonus-spells.spec.mjs`.
<!-- SECTION:NOTES:END -->
