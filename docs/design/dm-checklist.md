# The live checklist: what follows from what just happened

Owner, 2026-12-23: "In all cases the core game mechanic is: player proposes, dm adjudicates and, optionally enacts. [...] In manual mode we should calculate the full impact of any event or sequence of chained events for the DM, or list what needs to happen (rolls, etc) in the situation. Basically, in manual mode we still have a live checklist of the reaction that gets updated in real-time based on the results. This is helpful for the DM to keep track of the current events, as well as being good for training new DMs."

Status: the first version (concentration, Manual, one chain) is being built. Card MD-35.

## The idea

There is one mechanic in every mode: **propose, adjudicate, enact**. The modes differ only in who does the last two.

| Mode | Adjudicates | Enacts |
|---|---|---|
| Full auto | the rules | the game |
| Big moments, Every turn | the rules; you for the moments listed in table-panel-mobile.md, section 12 | the game |
| Manual (new) | the DM | the DM, from the list; the game keeps the books |

So the game always works out the same list of consequences. In Full auto it ticks every line itself. In Manual the DM sees the list and ticks it. The rules are written once, and the state is as current in Manual as in Full auto.

## What the DM sees

A fighter's hit kills a steam mephit that stands next to three characters:

```
Oak hits Steam Mephit 2                              [Apply all]
 ✓ 9 damage: Steam Mephit 2 drops to 0 HP             applied
 ✓ Death burst: everyone within 5 ft                  applied
   ● Oak     Dexterity save, DC 10          [Enter]   [Apply]
   ✓ Vex     rolled 14: safe                          applied
   ● Tamsin  Dexterity save, DC 10          asked, waiting
      ○ if it fails: 1d8 fire damage                  (Apply)
         ○ holds Bless: Constitution save, or Bless ends (Apply)
 ○ No foe left: the fight ends, XP for the living     (Apply)

[Apply] can be pressed, (Apply) not yet
```

- **✓ done**, **● now**, **○ would follow**. A line says who, what and the number to beat.
- **Apply** stands beside every line (owner, 2026-12-23), and can be pressed when the lines it follows from are done. On a line that needs a roll it makes the roll; *Enter* takes a number rolled at the table.
- **Apply all** does them in order (owner, 2026-12-23). It stops at a line that only a person can answer (a player's own save, a choice, a ruling), says who it is waiting for, and goes on from there once it is answered.
- It is live. A result ticks its line, opens what follows from it and removes what no longer can happen.
- The DM can change a result, skip a line or add one. Lines after a changed one are worked out again; dice already rolled stay.
- A tap on a line says why, in a sentence, with the rule it comes from. This is the part that trains a new DM.
- The same list, before the DM allows an action, is the preview: what a hit or a miss would lead to.
- On a phone it takes the one place for questions: the line that is due, and *3 more to do*. A tap opens the whole list.

Players see only the lines that ask something of them and the results everyone may know. The list itself holds monster HP, saves and what is hidden, and stays on the DM's device.

## How it would work

- A pure module takes the state and what happened, and gives lines: `{id, from, who, does, needs: 'nothing' | 'roll' | 'choice' | 'ruling', state: 'due' | 'waiting' | 'would' | 'done' | 'skipped', result, why}`. No screen and no dice in it.
- The list is worked out from the state and the results so far, not kept beside it. It therefore survives a reload and cannot disagree with the table.
- Bots and the automations answer lines instead of having rules of their own. A chain that works in Manual works in Full auto.
- What follows from what is a question for the rule set (rule-sets.md), so Pathfinder or our own rules bring their own chains.
- The steps in `src/table/flow.js` already say which step leads to which. The lines are those steps with names and numbers filled in.

## Steps

1. The module, for one chain from end to end: damage, dropping to 0 HP, death burst, saves, concentration, the end of the fight. Full auto runs on it, and the tests that exist must still pass.
2. The list on the screen, to read only, in every mode. This is useful at once: one can watch why things happen.
3. Manual mode: *Apply* and *Apply all*; the DM changes, skips and adds.
4. The other chains, one at a time: opportunity attacks, area spells, conditions that end, death saves, late arrivals, rests.
5. The *why* texts for all lines, and the preview before an action is allowed.

## How the first version is built

Decided 2026-12-23, after reading the code. The aim is the list, live, for one chain, without a second rules path.

**Concentration first.** Damage from the table goes through `charOps.hp`, which returns `conc: {spell, dc}`; `hurt` in botrun.js drops it, so nobody ever makes the save. This is a bug in every mode.
- State: `g.conc = [{id, key, dc}]`, at most one per hit. The spell's name stays off it (the sheet knows it). Ops: `g/conc` (the device that holds the sheet, or the DM: a save is due), `g/concres` (the total and whether it held; removes it).
- The device that holds the sheet applies the result (`charOps.setConcentration(id, '')` on a failure) and tells the log: "Tamsin keeps concentration (14)", "Tamsin loses Bless (6)".
- Bots roll at once. A person gets a question with *Roll*, like any other save. Someone at 0 HP makes no save: the sheet has already ended the spell.

**Manual** is a fourth choice in "DM decisions" (decide.js): `manual: 'Manual'`. It is a setting of the DM's device like the other three. At a table with other people the box is shown to the DM with two choices only: *The game* and *Manual*.

**`src/table/chain.js`**, pure: `chainOf(g, extra)` gives the lines in order. `extra` is what only the DM's device knows: HP, deaths not yet laid, XP. Lines and where they come from:

| Line | From | Apply does |
|---|---|---|
| a result held for the DM | `g.res` | the same as *Send* |
| a death burst to come | `g.enc.burst` and the open list in burstpane.js | lays the area |
| a save against an area, one for each creature | `g.tpl[].hits` without a save | rolls it (`rollSaveFor`), or *Enter* a number; a person's own save: "asked, waiting", and the DM may still answer |
| damage of the area, one for each creature | `g.tpl[].hits` not in `done` | `g/tplhit` and `applyHit` |
| a concentration save | `g.conc` | rolls it, or *Enter* |
| XP | `g.award` | `g/award` |

"Would" lines come from the same table: a save line has "if it fails: 1d8 fire damage" under it, a damage line has "may drop to 0 HP" when the damage reaches the HP that is left, and "a Constitution save, or Bless ends" for one who is concentrating.

**`src/table/chainrun.js`**: `applyLine(t, id)` calls the functions the automations call today. `applyAll` does the lines that are due, in order, until one is left that only a person can answer; it goes on by itself when that one is answered, and *Stop* ends it.

**The automations** (tickCast, tickBurst, the results countdown, XP) ask one gate, `manual(t)`, before they act on the DM's device. In the other modes nothing changes. While a line is due in Manual, bots and monsters do not go on (the gate `waits` in decide.js).

**`src/table/chainpane.js`**: the line that is due, in the one place for questions, with *Apply*, *Enter* where a number fits, and "3 more to do", which opens the sheet with the whole list, *Apply all* and a sentence of *why* on a tap. In the other modes the same sheet can be opened from the menu, to read only.

Not in this version: changing or adding lines by hand (Undo exists), the preview before an action is allowed, other chains.

## To decide

- May players see that something is still being worked out? Proposed: yes, as "The DM is working something out", without saying what.
