---
id: MD-148
title: 'Monsters: trained saves, conditions they ignore, flying speed'
status: Done
assignee: []
created_date: '2026-12-28T21:00:00Z'
labels:
  - monsters
  - rules
  - bug
dependencies: []
priority: high
ordinal: 148000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the sweep of MD-147. Numbers that are wrong in play now:

1. 92 monsters save without their proficiency (Lich, Constitution: book +10, game +3).
2. Conditions a monster ignores (88 monsters) are not looked at where a condition is set.
3. Fliers and swimmers go at walking speed (Bat 5 ft, Giant Eagle 10).
4. Multiattack missing in the data for ten: Gibbering Mouther, Mummy, Mummy Lord, Roper, Tyrannosaurus Rex, Vampire, Wereboar, Wererat, Weretiger, Werewolf (check the wording of each).
5. No attack in the pack for Rug of Smothering, Giant Fly, Frog, Sea Horse, Shrieker: they get a made-up Strike (+3, 1d6).

**Built.** 1, 2 and 4: `scripts/packs/add-saves.mjs` writes `saves` and `ignores` into the pack from the words of the stat blocks. A failed save against a condition the monster ignores leaves nothing, and the log says "cannot be poisoned"; the DM can still set one by hand. 3: `paceOf` (src/hooks.js), the faster of walking and flying; what does neither swims, burrows or climbs. A druid's flying form flies too. Of 4 only five were real gaps (the vampire and four lycanthropes); the other five were left out on purpose (scripts/packs/add-multiattack.py says why). 5: the rug has its Smother, with the harm of the held creature's turn at the hit; the other four do not attack at all, as in the book. Second edition: what is mindless takes no mental damage and cannot be frightened. Tests: tests/monster-numbers.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
