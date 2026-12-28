---
id: MD-151
title: 'A character played by hand throws its own dice, in Full auto too'
status: Done
assignee: []
created_date: '2026-12-28T23:00:00Z'
labels:
  - dice
  - bug
dependencies: []
priority: high
ordinal: 151000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "Roll mine didn't seem to do anything on mobile. I took over a character and attacked and the roll was done automatically with no pretty dice."

`throwsOwn` (src/table/ownroll.js) says no whenever the table plays itself, and Full auto is the default. A character a person has taken over and plays by hand should be the exception; the bots' dice stay in code. The Dice choice itself may also have been "Rolled for you". Also: tests/table-dicemat.spec.mjs looks for the real throw page in ../pretty_dice-throw, which is gone; ../pretty_dice has it now.

**Built.** In Full auto the attack, damage, spell damage and checks of a hero you play go to the mat; saving throws, death saves and concentration are rolled for you there, so the game does not wait. The Dice choice says so. Tests: tests/table-dicemat.spec.mjs (MD-151); the test with the real throw page looks in ../pretty_dice again.
<!-- SECTION:DESCRIPTION:END -->
