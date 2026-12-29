---
id: MD-175
title: 'Treasure chests, and now and then a mimic'
status: To Do
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
  - adventure
dependencies: []
priority: high
ordinal: 175000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Chests for treasure that occasionally activate as a mimic when interacted with would be great."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Now a reward is an orange diamond whose label ("a pouch of 40 gp") everybody reads, and `g/take` hands it over at once in the reducer, so nothing could secretly be a mimic.
1. A reward laid out by `populate` (`src/table/encpane.js`) is a chest: `g/loot` puts it on the board as "a chest" with `chest: true`. What it holds, and whether it is a mimic, stay in the DM device's record (`loadLocal(t).loot`, `mappane.js`), never in an op before it is opened.
2. `g/take` on a chest only marks it as being opened by that character (`opening: key`). The DM's device always answers with a new op, for real chests too, so that the wait tells nothing: `g/chest {id, label}` gives the find as `g/take` does now (found, fx, log), or the mimic takes its place.
3. Mimic: the loot goes, a Mimic token with its tracker row stands on that square (`revealSpot`, `nextName`), the fight begins, whoever opened it is surprised as the rule set says. Its treasure lies there once it is dead. Only where the level can bear it (CR 2: `T.foe`, budget as for monsters), about one chest in ten, never in a stop, house rule to turn it off. Second edition: only if its monsters have one.
4. Looking first: Examine (`g/exam`, `g/check`) can find it out; bots look only now and then.
5. Pictures: Tiny Dungeon 89 (closed), 91 (open, left behind), 92 (the mimic, already a token), through `scripts/art/build-cover.py`.
Check: bots taking loot (`botrun.js` tickFree, `state.took`), undo of a take (`nowpane.js` undoPoint), fled and restored games, unpopulate, `reward2` of hard rooms, guests, the inspect text, the guide.
<!-- SECTION:PLAN:END -->
