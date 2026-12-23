---
id: PD-413
title: >-
  Game state at a glance: what just happened, and a palette of legal actions
  with Other (tell the DM)
status: Review Complete
assignee: []
created_date: '2026-12-22T06:37:00Z'
updated_date: '2026-12-22T09:17:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 713000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner steering, 2026-12-21: 'I want to make very easy for players to know what the game state is. They need to be able to see what just happened (the last few actions), and what their options are. Sometimes that means getting creative and the DM will have to step in and make things happen on their end. But often the choices of available actions are relatively finite. It would be nice if we had a way to give the player a pallet of available legal actions they can do, or a generic "other" (describe your action to the DM).' Today: the strip shows the last 2 event lines (8 kept), and a person's own Disengage, Dash and moves write none. Options are spread over the strip (Attack, Use action, Use bonus action), the board (Disengage), the Doors and captive cards and the sheet (spells). 'Use action' only marks the action as spent. 'Ask the DM' is a text line with a Done button, tied to no turn or cost. Proposal, not yet agreed: one pure function legalActions(state, character) returning {id, group, label, cost, ok, why}, used by the palette, the bots and the specs; a palette grouped by Action, Bonus action, Move and Free; Other sends the text to the DM, who answers with a check, an effect, allow or not possible.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On their turn a player sees every legal action the app knows, with its cost, in one place
- [x] #2 What cannot be done now is dimmed and says why
- [x] #3 Other sends the player's words to the DM, who can answer with a check, an effect, allow or not possible, and the player sees the answer
- [x] #4 Everyone sees the last few actions, including people's own moves, Dash and Disengage
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner approved 2026-12-21: 3 or 4 likeliest actions plus More on a phone; the DM decides in the reply whether Other uses the action. Start after v5.1-leftovers and v5.1-cleanup are merged. Order: event list and palette from actions that work today; Other with DM replies; then Dodge, Help, Hide, Ready and spells.

Step 1 done 2026-12-22: src/table/palette.js; three likeliest buttons, More with reasons, three event lines with 'What happened before'; people's own moves, Dash, Disengage and potions are told. Spec: tests/table-palette.spec.mjs (also checks the palette against the reducer). Next: Other, then Dodge, Help, Hide, Ready and spells.

Step 2 done 2026-12-22: Other (src/table/tries.js, triespane.js). The DM's reply is a check with a DC, allow, or not possible, with the cost and what happens; nothing is spent until the DM rules. In a fight only for now: outside a fight Ask the DM is still the plain text line. Next: Dodge, Help, Hide, Ready, then spells.

Step 3a done 2026-12-22: Dodge, Help, Hide and Ready (src/table/stance.js) with real effects on every attack roll made at the table, shown in the turn order and Describe. Spec: tests/table-stance.spec.mjs. Gaps: attacks rolled from the sheet do not use them, armour's Stealth disadvantage is not applied, bots do not use them, a Rogue's Cunning Action is not a bonus action yet. Next: spells.

Step 3b done 2026-12-22: spells (src/spellcast.js reads the sheet, src/table/spells.js rules, src/table/spellpane.js form and damage buttons; g/cast, g/tpldmg). Spec: tests/table-spells.spec.mjs. Decisions D68-D70. Gaps: scrolls are not in the spell list, spells marked 'the DM says what happens' have no effect of their own, Scorching Ray and Eldritch Blast make one attack.
2026-12-22: actions, Other, Dodge/Help/Hide/Ready and spells are in. Playtest 14 (39 actions, three fights) had no major problem; full suite green on GitHub for e7094fc.
<!-- SECTION:NOTES:END -->

Owner, 2026-12-23 (review page): the new table panel: "Good", and the small Pause icon is fine.
