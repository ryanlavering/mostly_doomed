# The live checklist: what follows from what just happened

Owner, 2026-12-23: "In all cases the core game mechanic is: player proposes, dm adjudicates and, optionally enacts. [...] In manual mode we should calculate the full impact of any event or sequence of chained events for the DM, or list what needs to happen (rolls, etc) in the situation. Basically, in manual mode we still have a live checklist of the reaction that gets updated in real-time based on the results. This is helpful for the DM to keep track of the current events, as well as being good for training new DMs."

Status: a proposal. Nothing is built. Card MD-35.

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

## To decide

- May players see that something is still being worked out? Proposed: yes, as "The DM is working something out", without saying what.
