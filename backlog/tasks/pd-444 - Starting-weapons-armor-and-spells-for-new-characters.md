---
id: PD-444
title: 'Starting weapons, armor and spells for new characters'
status: Review Complete
assignee: []
created_date: '2026-12-23T07:15:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 746000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "My level one characters keep getting ripped apart. I notice they don't start with weapons. Won't characters usually start with some basic weapons?" Then: "Do bots know how to equip armor and weapons?"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Cause: Random character and the creator made characters with no items and no spells, so they fought with bare hands at AC 10 + Dex.
- `src/startkit.js` gives each class its usual starting equipment: armor worn, main weapon (and shield) in hand, the rest carried. A fighter with better Dexterity than Strength gets a rapier, leather and a longbow. Casters get cantrips and first-level spells up to the class limit.
- Creator: a "Starting weapons and armor for the class" box, on by default. Spells follow "Pick alignment, skills and spells for me".
- Characters made before this: Items tab > "Give <class> starting gear", shown while they have no weapon, armor or shield. It has Undo.
- Bots draw a weapon when their hands are empty, and drop a bow for a blade when a foe closes in. They never put on armor, so the kits come with it worn.
- Classes of the group's own making get no kit. Ammunition is not counted.
- Test: `tests/start-kit.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): start-kit.
