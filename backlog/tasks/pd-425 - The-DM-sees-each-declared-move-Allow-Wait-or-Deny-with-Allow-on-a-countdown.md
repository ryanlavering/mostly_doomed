---
id: PD-425
title: 'The DM sees each declared move: Allow, Wait or Deny, with Allow on a countdown'
status: To Do
assignee: []
created_date: '2026-12-22T23:20:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 726000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner's idea, 2026-12-22, as recorded by the playtest session (issues/F1-dm-allow-wait-deny.md). The owner has made three choices, below, but has not said to build it. Everything under "Proposal" is the playtest session's and not confirmed.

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
