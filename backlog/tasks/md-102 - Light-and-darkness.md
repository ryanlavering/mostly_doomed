---
id: MD-102
title: 'Light and darkness: torches, the Light cantrip, darkvision'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "For caves, the players either need a torch or other lighting item, a lighting cantrip/spell (plus consititution), dark vision, etc. Add a light sphere around the torch bearers, or a "night vision green" type effect for night-vision characters, and apply any blindness or other effects to  non-night-vision characters in the dark."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
5e: a torch gives bright light 20 ft and dim 20 ft more, for an hour, and takes a hand; Light 20 + 20 ft for an hour, no concentration. Darkvision sees darkness as dim light, in grey (disadvantage on sight Perception). Who cannot see the target attacks with disadvantage; who is not seen is attacked with disadvantage and attacks with advantage.

Built: src/table/lamps.js, lamppane.js, src/map/light.js, src/rulesets/5e/light.js. Dark: cave, mine, sewer, crypt, cellar (mood.dark). Everybody's pack has torches, uncounted; hands full = a small lamp on the belt (not a 5e rule). Monsters' darkvision by name and kind: the rules pack has none. House rule `dark`.
Tested: tests/light.spec.mjs (rules, a cave in the browser), tests/table-boundaries.spec.mjs.
Not in: Perception in the dark, moonless nights outdoors (they keep their short view), counting torches, spells that need a target one sees, lighting up by bots in the middle of a fight.
<!-- SECTION:NOTES:END -->
