---
id: MD-158
title: 'The total of a throw stays on the dice mat long enough to read'
status: Done
assignee: []
created_date: '2026-12-29T03:00:00Z'
labels:
  - dice
  - phone
dependencies: []
priority: high
ordinal: 158000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28 (through the Pretty Dice session): "Rolling worked on mobile, but I got a leaning die and no indication of what was going for a while, then a reroll (good) with no explanation (bad). When the dice settled I got immediate disappearance with no way to see final total. I'd like: display the total in the roll area (like PD standalone already does) and give a few seconds ease-out for the user to see the total."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- The total, with bonus and the die that counts, is sent to Pretty Dice, which shows it large on the mat ({pd: 'total'}, Pretty Dice 4.6.1) for 3 seconds, then the mat fades; Go on or a tap ends it sooner. It was shown under the dice as well at first; the owner dropped that one (2026-12-28), as the log shows the roll too.
- The line under the mat says what the roll came to, in the words of the log (owner, 2026-12-28: "I'd prefer if it told me what that total represented", then no semicolon, and worded as the game's logs): "Vex's greatsword hits Orc 1, rolled 17 to hit". So do saves, death saves, checks, healing and spell damage. Where the DM has the last word on results, a miss is not told.
- A leaning die thrown again ({pd: 'again'}, Pretty Dice PD-484) is said, and the 15 seconds begin anew, at most four times.

Tests: tests/table-dicemat.spec.mjs (MD-158).
<!-- SECTION:NOTES:END -->
