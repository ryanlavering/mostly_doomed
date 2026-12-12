# Sheet resources: movement, spell slots, rests, cover (design draft, 2026-12-12)

Owner request: character sheets need movement, spell slots that deplete temporarily and reset over short and long rests (rests need implementing too), and conditions like prone and cover at 25 / 50 / 75 % / full.

What exists: `Prone` is already a condition (advisory text in `src/dmkit.js`, `CONDITION_TEXT`). Nothing models speed, slots, rests or cover.

## 1. Movement
- Sheet field `speed` (feet, 0 to 120, default from species: SRD species table, 30 if unknown), shown as a pill beside AC. Edit has a Speed field; extra modes (fly, swim, climb, burrow) as optional numbers.
- Condition effects shown as an advisory note on the pill, not enforced: Prone (crawl, standing costs half the speed), Grappled/Restrained (0), Exhausted levels, Frightened.
- Per-turn movement used is NOT tracked in the first cut (the table has no map). Optional later: a "moved" counter that resets each round in the tracker.

## 2. Spell slots
- Data: `slots: { "1": {max, used}, ... "9": {max, used} }` on the character; max from the SRD class and level slot tables (full, half and third casters, Warlock pact slots as their own pool that resets on a short rest). Edit lets you override max (the owner's rule: what you type wins).
- Sheet: a Slots row of pips per level; tap a pip to spend or restore it. Casting a leveled spell row spends one slot of the chosen level (a small level picker for upcasting), with an Undo bar (decision 16). Cantrips spend nothing. Running out says so and offers "cast anyway" (advisory, never blocks).
- Log: one `slot` line per spend, restore and rest.

## 3. Rests
- A Rest button on the sheet: Short rest or Long rest, behind a confirm that lists what will change.
  - Long rest: slots to full, HP to max, hit dice recover (half, minimum 1), exhaustion down one, item uses marked "per day" reset.
  - Short rest: Warlock pact slots, items marked "per short rest", and an optional hit-die spend to heal (roll on the mat, like the level-up die).
- Each rest is one `rest` log line and is undoable (snapshot and restore, as for level up).
- Needs item and trait "recharge" tags: `recharge: 'short' | 'long' | 'dawn'`, a small addition to the item model (uses already exist).

## 4. Cover
- Not a 5e condition: cover is situational and per attack. Model it as a state on the combatant (tracker row and sheet): `cover: 0 | 25 | 50 | 75 | 100` (percent), with the SRD effect advised: half (50) +2 AC and Dex saves, three-quarters (75) +5, full (100) cannot be targeted directly; 25 is shown as a house rule with +1 (marked as house rule so it is not mistaken for 5e).
- Target (card .54) uses it: the AC compared against is AC + cover bonus, shown in the Target line ("AC 13 +2 cover").
- Prone gets the same treatment on the Target line: advantage within 5 ft and disadvantage farther are shown as a note.

## Questions for the owner
1. Is 25% cover a house rule (+1) or should it show as "no rule bonus"? Full cover as "cannot be targeted", or just an advisory?
2. Casting: should a leveled spell row spend a slot automatically (with Undo), or only when you tap a pip?
3. Which first: slots and rests together (they depend on each other), then movement, then cover?
4. Per-turn movement tracking: skip for now?
