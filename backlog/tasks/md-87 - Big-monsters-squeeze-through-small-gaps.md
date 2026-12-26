---
id: MD-87
title: 'Big monsters squeeze through small gaps'
status: Done
assignee: []
created_date: '2026-12-26T06:00:00Z'
labels:
  - rules
dependencies: []
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
SRD: a creature can squeeze through a space one size smaller than itself, at double movement cost, with disadvantage on attacks and Dexterity saves, and advantage on attacks against it. Not built. About 7% of the big monsters on rolled maps cannot come out of where they start (after MD-75).
<!-- SECTION:DESCRIPTION:END -->

## Plan

- A squeezing creature takes the footprint one smaller: `pos[key] = {x, y, sz: sz - 1, big: sz}`. Reach, overlap, sight and `fits` then work from the token as they are. Marking a token as "may overlap walls" was looked at and dropped: a two-by-two over a diagonal gap has free squares that do not touch, so a path could slip through a wall.
- `src/map/path.js`: a path point carries `q: 1` while squeezed; into it, any smaller square inside the footprint or one step on; out of it, any full footprint that fits and holds the smaller one. Every squeezed step costs double. `pathCost` stays the judge in the reducer; `findPath` squeezes only where no way at full size exists.
- 5e's rules (`src/rulesets/5e/`): disadvantage on its attacks and Dexterity saves, advantage on attacks against it, while `big` is set. Other rule sets answer "nobody squeezes".
- It grows back as soon as a move ends where the full size fits.
- Check: the 7% of big monsters on rolled maps that cannot come out; golden hashes unchanged.

## Notes

- Built as planned. A size change goes with a step: drawing in is part of the squeezed step, growing back costs a step or comes for free where a move ends with room for it (`landed` in `src/map/path.js`).
- Monsters nobody sees squeeze too, on the DM's device. A flanking walk is not looked for while squeezed.
- Measured on rolled maps (14 places, 24 seeds): Large ones that cannot come out 23 of 336 before, 0 now; Huge ones 55 of 333 before, 28 now (a gap of one square stays too small for them).
- Longest search 12 ms on this computer. 5e's golden hashes unchanged.

Test: `tests/squeeze.spec.mjs`.
