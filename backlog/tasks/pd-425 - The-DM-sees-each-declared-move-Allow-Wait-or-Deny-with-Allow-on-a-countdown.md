---
id: PD-425
title: 'The DM sees each declared move: Allow, Wait or Deny, with Allow on a countdown'
status: Needs Review
assignee: []
created_date: '2026-12-22T23:20:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 726000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner's idea, 2026-12-22, as recorded by the playtest session (issues/F1-dm-allow-wait-deny.md). The owner made three choices, below, and on 2026-12-22 gave the go-ahead to build it after the handover replay (done).

### Decided

Decided by the owner (2026-12-22: "go with your suggestions on all three"):
1. Results of bots and monsters go out at once; a setting shows the DM every result.
2. Players are not told that the DM changed a result.
3. Allow and result are two separate settings; in fights only the result step is on by default.

### Part 1: Allow, Wait or Deny before the action

Owner's words: "I haven't reviewed, but imagining the DM's role: A player declares their move. The DM gets notified. Player Y doing X. They get Allow|Wait|Deny. Allow has a countdown of 3 seconds (adjustable or disabled) so the game can proceed with regular mechanics."

What exists: only in free movement. A player's move waits in a queue (`g/queue`) until the DM releases it (`g/qgo`, encounter.js:152 and :169); bots' moves are released after 0.6 s (tablepane.js:359). There is no Wait or Deny for the DM and no countdown; in a fight moves and actions run at once.

Proposal (playtest session):
- One card on the DM's strip: "Vex: attack Zombie 1 with Shortbow", [Allow 3] [Wait] [Deny]. No tap: allowed when the countdown ends.
- Wait stops the countdown until the DM allows or denies. Deny gives the move back with an optional short reason; nothing is spent.
- Ask before any dice are rolled, so a denial never undoes a roll.
- The player sees "Waiting for the DM, 3" and can take it back.
- Setting on the DM's phone: off, 1-10 s, or no countdown (always ask). Pause stops the countdown.
- Not asked: bots, monsters, the DM's own characters, death saves, reactions.
- If the DM's phone is gone the move must still go on after the countdown, otherwise the table hangs.
- Playtest scripts need it switched off by default, or 3 s is added to every action.

### Part 2: the DM accepts or changes the result before players get it

Second half, owner's words (2026-12-22, later): "The DM also gets offered a default "result of action to send to players" and a chance to accept default or modify in some way before transmitting."

Proposal for it (playtest session):
- After the dice and before anything changes, the DM's card shows the result the rules give: "Vex hits Zombie 1 (17 against AC 8) for 7. Zombie 1: 22 to 15." The numbers players may not see (AC, monster HP) are marked "only you".
- [Send 3] [Change]. Same countdown and setting as Allow; no tap sends the default.
- Change: hit or miss, the damage or healing, a condition on or off, and the sentence players read. HP and conditions follow the changed values, so text and state cannot disagree.
- Nothing reaches the players, not even HP, before it is sent; their phone says "The DM is deciding". Dice a player rolled stay as rolled; only the outcome changes.
- The DM's own log keeps the default beside what was sent. Whether players are told that a result was changed: suggest no.
- Bots and monsters: suggest the default goes out at once, with an "every result" setting for a DM who wants to see them too.
- With both halves on, an action can ask twice (allow, then result). Suggest two separate settings.
- To check when designing: today the acting device applies results itself (botrun.js, hppane.js changeHp), so this needs a "pending result" step in between; reactions that change a result (Shield) must come before the card.

### Part 3: advanced table rules, automatic answers by action type

Third part, owner's words: "In general, actions that are "duh" type actions can be allowed implicitly, and perhaps we have "advanced table rules" to enable or disable certain action types as automatic allow / automatic pause / automatic deny"."

Proposal for it (playtest session): a folded "Advanced table rules" with one row per action type and one choice each:
Allow at once | Countdown | Wait for the DM | Deny.
Suggested start values. They concern the question before the action; the result step has its own setting.

| Action type | Outside a fight | In a fight |
|---|---|---|
| End turn, stand up, take back, death save, reactions | at once | at once |
| Move | countdown | at once |
| Dash, Disengage, Dodge, Hide, Help, Break free | at once | at once |
| Attack, spell that harms | countdown | at once |
| Heal, potion, spell that helps | at once | at once |
| Open a door, take loot, free a captive | countdown | at once |
| Attack or harm a party member or a captive | wait | wait |
| Free-text request to the DM | wait | wait |

- Deny as a rule: the player's button is greyed out with "The DM has switched this off", so nobody declares it in vain.
- Illegal actions stay refused by the rules as now; the table never overrides that.
- One global switch turns all of it off (then everything is "at once"), for quick games and tests.
- The exact start values are a proposal; try them in a playtest scene with a DM phone and a player phone.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

### Built 2026-12-22: parts 1 and 3 (asking before the action, and the advanced table rules)
- `src/table/allow.js` (rules, no DOM): `g.allow` = the DM's settings, `g.decl` = what players have declared; ops `g/allowset`, `g/decl`, `g/declans`, `g/declx`. `src/table/allowpane.js`: `askFirst()` stands before each player action, `tickAllow()` runs the countdown, `renderAllow()` is the card in the strip's fixed-size message box, `allowSettings()` is "Advanced table rules" in Map tools.
- The action itself waits on the player's device and runs after the answer, so no die is rolled and nothing is spent before it. If the turn has passed by then, nothing happens and the player is told.
- Queued moves outside a fight keep their queue; the same card answers them. "Next move" is only shown when the rules are not in use.
- One countdown runs at a time; others wait their turn. A held one does not block the rest.
- When the DM's phone is gone, the player's device goes on 5 s after the countdown. Never for something held, or when the rule is to wait.
- On by default at a real table. Off on the test transport (`tablenet=loopback`) unless `pd.table.allow` is saved in local storage, so playtest scripts are not slowed.

### Choices to confirm
- Everything off = every move goes at once (before, the DM released each move by hand).
- Not asked about: examining a captive or reward, searching for doors, drawing and stowing weapons. Written requests always wait, so they have no row.
- The rules are a habit of the app, not a lock: a changed client could skip the question.

### Built 2026-12-22: part 2 (the DM sends the result, changed or not)
- `src/table/result.js` (rules, no DOM): `g.res` = results waiting for the DM; ops `g/res`, `g/reshold`, `g/resend`, `g/resdone`. `landHit()` in `botrun.js` is now the one place where a hit lands, asked about or not.
- Card: [Send 3] [Wait] [Change], the sentence players will read, and "Only you": the AC and what the target's HP becomes. Those two are worked out on the DM's device and are never sent.
- Change: hit or miss, damage or healing, the effect a spell brings, and the sentence. The sentence follows the numbers until the DM writes one.
- The DM's device carries out an attack; the caster's carries out a heal. Until then the turn cannot be ended and no bot plays on.
- Settings, "Results in a fight": go out at once | players' own wait (default) | every one waits.
- "Results you changed" under Rolls, on the DM's device only, until the tab is closed.
- What is still waiting is dropped when the encounter ends or the party leaves the map.
- A spell with a save already ended with the DM's Apply button; the amount beside it can now be changed.

### Limits of part 2
- Drinking a potion is not asked about: the sheet heals as it is drunk.
- The dice themselves are shown to the table as they are rolled, so a player can see that a changed result does not fit the roll.
- Conditions other than the one a spell brings are set in the fight list, as before.

### Playtest (run 34, scene dm-says, 2026-12-22)
No major finding. Fixed from it: while a result is open nobody can attack or end the turn, whoever's turn it is; the DM's headline says an answer is awaited; a player's reaction is left to that player; the results setting fits a phone. Played with a 10 s countdown, not with 3 s.
