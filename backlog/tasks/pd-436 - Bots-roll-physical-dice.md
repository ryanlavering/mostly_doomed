---
id: PD-436
title: 'Bots roll their dice on the mat when playing alone'
status: Needs Review
assignee: []
created_date: '2026-12-23T01:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 737000
---

## Description

Owner, 2026-12-22: "For playing alone, I''d really like to see physical rolls for bots using their dice."

Start: src/table/botrun.js (bots roll in code today), sheetRoll in src/main.js, and the bot pace setting (wait for the dice to settle).

Done: with nobody else connected, a bot character's attack and damage dice are thrown on the mat and the landed numbers count. Not covered: monsters, saves and death saves, opportunity attacks. Rolled at once where the mat is hidden (phone with the table open, background tab) or you have dice out. localStorage pd.table.botdice = 0 turns it off.
