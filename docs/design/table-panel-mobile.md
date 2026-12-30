# The table on a phone: map, log, party (PD-457)

Design, 2026-12-23. No code yet. Try it: [table-panel-mobile-mockup.html](table-panel-mobile-mockup.html) (one file; pick a state at the top, "Try" says what to tap, ✕ hides the mockup's own bar).

Owner: "Main screen is: map, action log (make simple to read! colors and icons?), party." "Function first, detail a click away. Return easy. Undoing mistakes is intuitive and subtle. Do the thing, then back to the map." "Map painting controls to be an actual pallet and toolbar, and hide them except in edit mode."

## 1. The idea

The home screen is three things, always in the same place: the **map**, the **log** under it, the **party** at the bottom. Nothing scrolls.

- **What can I do now** has one place: between the log and the party. When there is something to do, the acting character's cell opens upward into a hint and up to four buttons, and the log keeps only its newest line. When there is nothing to do, the log has the room. The two share one fixed height, so the map and the party never move.
- **A tap aims, a button acts.** Tap a square, foe, friend, door or chest on the map, or a party member. The buttons change to what you can do with it.
- **Everything else is a sheet** over the lower part of the screen, closed by doing the thing. One sheet at a time, at most two deep. ‹, a swipe down and the phone's Back button go one step back; ✕ or a tap on the map goes straight home. **No sheet ever opens by itself.**
- **Undo sits on the log line that says what you did.** It fades after 15 seconds, or when somebody else has acted on it.

### Why change: today at 390x700, measured

| State | Page length | Controls | Map starts at | Map in view |
|---|---|---|---|---|
| DM, my turn | 2,940 px | 117 | 727 px | **none** |
| DM, exploring | 2,801 px | 114 | 720 px | none |
| Setting the scene | 3,637 px | 85 | 502 px | 198 px |
| Player, my turn | 1,837 px | 40 | 517 px | 183 px |
| DM, a ruling (scrolled) | 2,577 px | 89 | 309 px | 336 px |

![Today: scene, DM's turn, More open, player's turn, a ruling](table-panel-mobile-before.png)

The playtests say the same. The open "More" panel hid the map and a move was lost (run 11, 031). The map slid under the strip and a tap meant for a token attacked instead (run 8, 006). A refusal was hidden, so the button looked dead (run 9, 020). The strip covered 60% of the screen (run 9, 017).

### How the screen is shared

| Part | 390x700 | 320x640 | 5 to 8 in the party |
|---|---|---|---|
| Top line: whose turn, take over, pause (or raise a hand), menu | 46 | 46 | 46 |
| **Map** | **441** | **381** | 58 less |
| Log and actions | 150 | 150 | 150 |
| Party | 63 | 63 | 121 |

| State | Log and actions (150 px) |
|---|---|
| Watching, someone else's turn | the log: newest line large, 3 or 4 older ones. Swipe it down to one line: 106 px more map |
| My turn | newest line, then the hint with what is left ("30 ft · Action · Bonus"), then the buttons |
| DM call, reaction, save | newest line, then the question on amber with "!", then the answers. The top line says "Needs you" |
| Setup | "A new adventure", then the next step. The party row is who is going, with ＋ |
| Editing the map | log and party fold away; section 5 |

## 2. The log

Newest on top, right under the map, so the eye always goes to the same spot. One event is one line: **icon, who, what, to whom, number**. Party names are blue, foes red. The edge is a plain blue bar for the party, a double red one for foes, gold for the DM. The words, the icon and the sign (−6, +7) say it all without colour.

- A thin gap and hairline separate turns; "Round 2" on a rule separates rounds.
- A move is folded away once the same creature has done something else in that turn. The full log keeps it.
- Tap a line: the full log opens on it with the dice. The DM also gets a gold "Only you" part.
- Undone lines stay in the full log, struck through, and the undo writes its own line: ↶ "Taken back: attack".

| Event | Icon | Number | Line on screen | Today's text |
|---|---|---|---|---|
| Hit, near | ⚔️ | red −n | **Thorn** hits **Goblin** | `Thorn hits Goblin with Longsword for 1.` |
| Hit, far | 🏹 | red −n | **Ottoline** hits **Orc 1** | same |
| Critical hit | 💥 | red −n | **Vex** hits **Orc 3** hard | `… (critical) for 19.` |
| Miss | 🛡️ | grey "miss" | **Orc 1** misses **Thorn** | `Orc 1 attacks Thorn with Axe: 11 misses.` |
| Move | 👣 | grey ft | **Vex** moves | `Vex moves 15 ft.` / `Oak moves 3 squares.` |
| Dash, Disengage, Dodge, Help, Hide, Ready, draw | 🌀 | none | **Thorn** dodges | `Thorn dodges: attacks on them have disadvantage until…` |
| Spell | ✨ | none | **Pia** casts Burning Hands | `Pia casts Burning Hands (level 1 slot).` |
| Failed save | 💥 | red −n | **Orc 1** is caught in it | `Burning Hands: 1 saved, 2 failed.` |
| Made save | 💪 | red −n | **Orc 2** saves, half | same line |
| Healing | 💚 | green +n | **Oak** heals **Pia** | `Oak casts Healing Word on Pia (level 1 slot): 5 HP healed.` |
| Potion | 💚 | green +n | **Vex** drinks a potion | `Vex drinks a healing potion and regains 7 HP.` |
| Falls | 💀 | none | **Vex** falls | `Vex is down and dying.` / `… killed outright.` |
| Death save | 🎲 | grey roll | **Vex**: death save, 1 of 3 | `Vex: death save 12 (1 success, 0 failures)` |
| Back up | 💚 | none | **Vex** is awake again | `Vex is awake again, lying on the ground.` |
| Condition | 💫 | none | **Goblin** is prone | `Goblin is knocked prone.` |
| Turn ended by hand | 💬 | none | **Vex**'s turn is over (carries the Undo) | no line today |
| Joins | ➕ | none | **Orc 1** joins the fight | `Orc 1 joins the fight (initiative 10).` |
| Door, lock | 🚪 | none | **Vex** opens the door | `g.dlog`, copied to the log in a fight |
| Loot, freed captive | 💎 | none | **Vex** takes a strongbox | not in the log today |
| Check | 🎲 | grey roll | **Bram** finds a hollow spot | feed: `Vex · Perception: 15` |
| DM call | ⚖️ | none | You told Ana: not possible (DM and asker only) | a note, not logged |
| Rest, XP, vote | 🌙 ⭐ 💬 | XP | The party earns XP, 300 | `The party earns 300 XP (75 each).` |

**Data.** Today `g.elog` is the last 8 plain strings, written in about ten files, and the feed and the door log are separate. Icons and names cannot be read safely from sentences, so the log should become structured.

- Add `g.events`, the last 60: `{id, k, a, t, n, r, tn, x, w}` = kind, who, to whom, number, round, turn, dice in words, free text. One shared `tell(g, text, event)` writes both. `elog` stays for now, because many tests read it. An event without a kind shows as 💬 with its text.
- Every line that came from a roll shows it as a small die before the number (owner, 2026-12-23: "Log should mention roll values"): the total to hit, a save of the party's, a check, a death save. With room, the dice in words stand under the line. What monsters roll to hit follows the house rule; a monster's save is only passed or failed.
- The feed and the door log become events too. The sheet's own roll log stays as it is.
- **Secrecy.** The reducer keeps only those fields, so HP, AC, DC and hidden rolls cannot get in. A creature the players cannot see makes no event. On a player's phone a monster's bar and card stay rough ("hurt"), as now. A monster's healing number follows the house rule (`healRule`). The DM's extra part (AC, HP before and after, what was changed) stays on the DM's device, keyed by event id, as "Results you changed" is today. A roll total beside "hits" is public today and stays so.

## 3. The party

Each cell: class icon, name, HP bar with the number, first condition ("+" if there are more), who plays it (**you**, 🤖, or the player's name). Gold frame, tint and pointer: up now. Dashed frame: ally or rescued captive. 💀 and faded: down.

| Size | Shape |
|---|---|
| 1 | one wide cell, with armour and weapon |
| 2 to 4 | one row |
| 5 to 8, allies included | two rows of four |
| 9 or more | the eighth cell is "+2", which opens the turn order |

- **Tap** a cell: the map goes to that character, and the buttons are *Take over* or *Give back*, *card*, *Close*. Tap again: the card (HP, conditions, sheet).
- **Take over / Give back, one tap:** the button in the top line. It names the friend who is up, or the next one while a foe is up. It works at that character's next step, never halfway through a roll. Players at a real table have it for their own character only.
- At 320 px the cell shows 24, not 24/28. The bar and the card have the rest.

## 4. The states

| State | What the buttons say |
|---|---|
| My turn | *Attack Orc 1*, *Spells*, *More*, *End turn*. The target is the one you tapped, else the nearest in reach. Out of reach: *Move to it, 10 ft* |
| A move | Tap a square: the path shows, *Go 15 ft*. A second tap on the square does the same. The warning about a blow as you leave goes in the hint, with *Disengage* |
| Someone else's turn | Nothing. The log has the room. A tap on anything looks at it |
| Reaction, readied attack | *Strike*, *Let it go*. Play waits |
| My save | *Roll*. Bots and monsters roll their own |
| Damage and healing | Tap a character, *HP and more*, +5 +1, *Damage 6*. The card closes itself |
| Spell with an area | *Spells*, pick, tap the map. The hint names everyone it hits and warns about friends. *Cast*, *Level 2*, *Cancel*. One tap then does what is five now |
| Free movement | Tap a door: *Open*, *Listen*. Tap loot: *Take it*, *Examine*, or *Walk to it* |
| DM ruling | *Allow 8*, *Wait*, *Deny*. Then the result: *Send*, *Change*. *Deny* acts at once; a reason is offered after |
| DM, hidden monster | Tap the dashed token: *Show to players*, *HP and more*, *Move*. On its turn: *Play its turn*, *End turn* |
| Rest, vote, request, XP, hand-over | Play does not wait, so there is always *Later*, which puts a number on the menu |
| After the fight | *Wrap up*, *Explore on*. Wrap up is one sheet: XP, who made it, level up, keep a stranger, rest, next adventure |
| Player view | Blue frame, *Back to my view* |

If several things wait, those that stop play come first, oldest first, one at a time: "(2 more)". If one comes while a sheet is open, the sheet stays and gets a line at the top: "Play waits: … Show".

**Menu:** Party, What happened, Edit the map (DM), What is shown (DM), Go back in time (DM), Ask or offer, People, Settings. There is no chat at the table today; if one comes, it is an event kind and a text box in *What happened*.

## 5. Editing the map

This picks up **PD-348.15** (still open: "I'd like to pick terrain types and overlays from a palette") and step 3 of **PD-427** (the entry and exit tool). PD-340 (shapes), PD-348.16 (undo) and PD-348.17 (two fingers) are built and are reused.

- **One way in, one way out.** Menu, *Edit the map* (in setup the same mode is *Build a map*). *Done* leaves it. Outside it no edit control is on screen.
- If a game is running, it **pauses** while you edit and goes on at *Done*. Players get the changes at *Done*, not stroke by stroke.
- The toolbar **unfurls between the top line and the map**. The log and party fold away in exchange, so the map has *more* room than in play: 450 px of 700. The squares stay where they were on the glass.
- **Tools**, one row of eight, 40 px each at 320: brush, line, box (tap again: filled, oval, filled oval), fill, erase, way in or out, characters and monsters, whole map.
- **Palette**, two rows of six, each drawn as on the board with its name on it. The picked one has a gold frame, a tick and bold text.
- For the two tools that do not paint, the palette's place holds their choices at the same height, so nothing jumps.
- **Bottom line:** what the tool does or what just happened, ↶, ↷, *Done*.
- One finger paints. A second finger takes the stroke back, then pans and zooms, as now.
- **Desktop:** editing takes the whole window: the tools and the palette (one row) in a band above the map, the map below as large as fits, *Whole map* as a panel on the right (owner, 2026-12-23: the controls belong in the main area, not in the side column).

| Control today | Goes to |
|---|---|
| "Paint…" list: Floor, Wall, Rough, Water, Half cover, ¾ cover, Door, Open door, Locked, Secret door | palette |
| Reveal, Hide | palette: *Light*, *Dark* |
| Paint shape list, Cancel shape | tools line, box, fill. Cancel is dropped: lift, then ↶ |
| Undo edit, Redo edit | bottom line. Made to cover entries, tokens and new maps too |
| Move, Place token, Token to place, New monster, Place hidden, Remove token | tool *characters and monsters*. In play, *Move* and *Hide* are also on a tapped token |
| Entry and exit (PD-427, new) | tool *way in or out*. Names one tap further |
| Edit map (scrolls to Map tools) | the way in |
| Start over (above the board) | Menu, *Go back in time* |
| New map and size, Sample, Saved maps, Load, Save, Delete, Map picture, Remove picture, Roll a scene | *Whole map*. "Tap again to replace" is dropped, because ↶ brings the old map back |
| Reveal all, Hide all | *Whole map*: *All light*, *All dark* |
| Lock DC, harder after a failed pick, DC of each door | *Whole map*, *Lock difficulty*. Also: with *Lock* picked, tap a locked door |
| Free move (no rules) | dropped: the DM's own *Move* already warns and lets you. In edit mode there are no rules |
| Movement mode, Advanced table rules, Reveal by sight, autopilot, bot speed | Settings: they are rules of play |
| Layers, Player view (PD-454) | Menu, *What is shown*: they look, they do not edit. If a layer is off, the top line says so |
| Describe | dropped on the phone: a tap on a thing says what it is. Hover stays on desktop |
| Zoom −, +, Fit | Map and time (MD-215), for those who cannot pinch. Two fingers and the wheel do it |

## 6. Every other control today

**Keep** = on the main screen when it applies. **Tap** = one tap away. **Drop** = gone or merged. Use: ●●● every turn, ●● every scene, ● rarely.

| Control | Who, when | Use | Verdict |
|---|---|---|---|
| Whose turn, round, Play/Design badge, stage chip | all | ●●● | Keep, top line. The three badges become two lines of text |
| Message box, "What happened before", Recent events, Doors log, Rolls feed | all | ●●● | Merge: the log. Today it is four lists |
| Attack, weapon and target lists | my turn | ●●● | Keep. The target is a tap on the map; the weapon is in *More* |
| Off-hand attack, Ready, Dash, Disengage, Dodge, Help, Hide, Escape, Stand up | my turn | ●● | Tap: *More*. The likeliest shows when nothing is in reach |
| Spells, cast form, slot level | casters | ●●● | Tap: *Spells* |
| End turn | my turn | ●●● | Keep, last on the right |
| Use action / bonus "for something else", and its Undo | my turn | ● | Tap: *More* |
| Weapons fold: draw, stow, drop | my turn | ●● | Tap: *More* |
| Other: tell the DM what you try | my turn | ●● | Tap: *More*, last |
| Attack now / Not now, opportunity attack, Pass | reactor | ●● | Keep: question |
| Allow, Wait, Deny; Send, Wait, Change; Take it back | DM; asker | ●●● | Keep: question |
| Area card: Roll save, Saved, Failed, Roll all monster saves, roll damage, Apply, Close | DM, caster | ●● | Merge into *Cast*. By hand in the log line's detail |
| Death effect: Show who is hit, Roll and apply, Skip | DM | ● | Keep: question |
| Damage or heal to apply, Dismiss; Roll death save, Stabilise; Bring back to life | owner, DM | ●● | Keep: question. The last two on the card |
| Look and check cards, "Ask for a check" | DM, player | ●● | Keep: question. Asking is in *Ask or offer* |
| Fight list: HP editor, conditions, Down / fled, stance | DM | ●● | Merge: the card of the token or party member |
| Take, Examine, Free, captive orders, Potion from… | near it | ●● | Keep: tap the thing or friend |
| Doors card: Open, Close, Unlock; Search for secret doors | near it | ●● | Keep: tap the door. Search is in *More* |
| Next move, Retract, Release | DM, player | ●● | Keep: question. Retract is the undo on the line |
| Start encounter, checklist, Place party, Populate, captive "Found as" | DM, setup | ●● | Merge into *Roll the scene*, *Begin*. By hand: edit mode |
| End encounter, End the fight, Monsters leave, Call off, Roll initiative | DM | ● | Tap: turn order. As a question when they fit |
| Next map, Leave to no map | DM, after | ● | Merge: *Wrap up*, *Next adventure*; *Whole map* |
| Award XP, Offer a rest, Hit Dice, rest status | DM; owner | ● | Tap: *Wrap up* and *Ask or offer*. Hit Dice is a question |
| Ask the table, vote, tally | all | ● | Tap: *Ask or offer*. Voting is a question |
| Ask the DM, Requests, Done | player, DM | ● | Tap: *Ask or offer*. For the DM a question |
| Pause, Resume; raise a hand | DM; player | ●● | Keep, top line |
| Bot checkbox on a party row | DM, owner | ●●● | Merge: *Take over*, *Give back* |
| Party rows, Add from my bag, New, Random, Offer, Sharing, token picture, claims | all | ● | Tap: *Party* |
| Snapshots: take, restore, delete | DM | ● | Tap: *Go back in time* |
| Log tab tracker, Rebuild from table | DM | ● | Drop while a map is in play; else in *Party* |
| Hand-off cover, hand over as DM, invite, members, leave, close, invite address | all | ● | Tap: *People* |
| Close (the table) | all | ●● | Drop the button: Back on the main screen, or *People* |
| Condition colours, "Show" buttons that scroll | all | ● | Drop: the card names conditions, and nothing scrolls |

## 7. Undo

Rule: do it at once and offer *Undo*. Ask first only where it cannot be undone.

| Action | Today | What it needs |
|---|---|---|
| Paint, dark and light | yes, 60 steps (`src/map/undo.js`) | Entries, tokens and new maps in the same history |
| A queued move; a question to the DM; an action marked by hand | yes: `g/unqueue`, `g/declx`, `g/eact {undo}` | Only the place on the line |
| Move, Dash, Dodge, Help, draw a weapon | no | Small: a new op `g/unstep`. The reducer keeps the last step's `pos`, `use`, `acts`, `stances`. Not after a blow, a door or new ground |
| End turn | no | `g/unstep`, until the next creature does something. Bots already wait a moment |
| Attack, spell, potion, HP by hand, condition, loot, rest, XP | only by going back to the round's start; the sheet has its own single Undo | A snapshot before each step, last 10, in the DM device's memory (`captureNow` and `restoreSnap` exist). It brings back slots and items for sheets on that device. For another person's phone it needs a whisper that carries their sheet patch; today only HP goes back, by a tap |
| Same, by a player at a real table | no | Goes to the DM as a question: "Ben takes back: attack Orc 1" |
| Start over, back to a round, new map | asks first | A snapshot just before. Then no question is needed |
| A shown monster, a revealed room, a told secret, a vote | no | Cannot: it has been seen. *Hide* is the nearest. No undo is offered |
| Close the table, leave as DM, hand over as DM, delete a saved map | asks first | Keep asking |

## 8. Where a new feature goes

1. **Does play wait for this person?** A question above the party, at most three answers.
2. **Is it about a thing on the map or a party member?** A button when that thing is tapped.
3. **Can a character do it on their turn?** A row in *More*, under what it costs.
4. **Did it happen?** A log event with an icon. Never a new card or message.
5. **Does it change the map?** Edit mode.
6. **Anything else?** A row in a menu sheet. The menu has at most eight entries; a ninth must merge.

Never: a new button on the main screen, a card, something floating over the map, a sheet that opens itself. A spec can hold this: `STEP_UI` in `now.js` names one of these homes for every step, and limits of 4 buttons, 8 entries and 2 levels are checked.

| Coming | Goes to |
|---|---|
| Roll the scene (PD-450) | setup's first button; its sheet has six rows; *Begin*. Also *Whole map* |
| Pick a party, strangers (PD-451) | the party row in setup, ＋ |
| Survivors, level up | *Wrap up* |
| Layers, player view (PD-454) | *What is shown* |
| Take over, give back, pause | top line |
| Walking tokens, shaking before a strike, class badges (PD-455, 456) | the map only. The mockup shows them |

## 9. Desktop

The same parts and the same code. From about 760 px of panel, the map takes the left, and a 350 px column has the log (tall), the actions and the party. Sheets open over that column, so they never cover the map. A narrower panel looks like the phone. Esc is Back, Ctrl+Z is Undo. Try "Wide panel" in the mockup.

## 10. Build plan

Each stage ships alone. S: one lane, a few files. M: one lane, several files and spec changes. L: more than one sitting.

| # | Stage | Size | What it brings |
|---|---|---|---|
| 1 | **Map edit mode** (PD-348.15, PD-427 step 3) | M | Toolbar, palette, entry tool, *Whole map*. In play the map moves up about 200 px for the DM at once. Works in today's panel |
| 2 | **Structured log** | M | `g.events`, `tell()`, the new lines in place of the message box |
| 3 | **Home screen** | L | Fixed layout: top line, map, log, party. Sheets with Back. Old cards move into sheets unchanged |
| 4 | **Watch and take over** | S | Top-line button, party cell, one-line log |
| 5 | **Tap aims, button acts** | M | Doors, loot, foes, friends, hidden tokens; *Move to it*. Doors and fight cards go |
| 6 | **Questions in one place** | M | Rulings, reactions, saves, damage, rests, votes, *Later* |
| 7 | **Undo** | M | 7a `g/unstep`. 7b step snapshots |
| 8 | **One-tap area spells, Wrap up** | M | |

**Tests.** These stay: `data-now` (moves to the actions), `data-stage`, `data-board`, `data-map` with its size, `data-pending`, `data-palette`, `data-group`, `data-attack`, `data-allow`, `data-asking`, `data-deciding`, `data-result`, `data-hp`, `data-hpedit`, `data-exams`, `data-tries`, `data-ready`, `data-burst`, `data-vote-*`, `data-snap*`, `data-oanote`, `data-layers`, and button names such as *Attack*, *More…*, *End turn*. `data-key` stays on the parts moved into sheets. `data-more` ids become sheet ids, so `openMore()` in `tests/helpers/table.mjs` changes once. `data-msgs` becomes the log. To be rewritten: "the strip stays at the top while it scrolls", scroll-keeping specs, `data-confirm-over`, and specs that pick from "Paint tool" or "Paint shape".

**Risks**
- Stage 3 touches most table UI specs. Do it with no other table lane open.
- The canvas is replaced on each redraw today, which ends a touch. Stage 3 should keep one canvas and redraw into it. PD-455 (walking tokens) wants the same.
- Back uses one history entry while a sheet is open. Check it against invite links in the address, and in the installed app.
- Holding edits back until *Done*: `publishMap` runs on every tick and must skip while editing. A phone that dies in edit mode must not leave the table paused.
- Emoji look different on each phone. If one reads badly, draw that icon as SVG.

## 11. Questions: all five decided yes (owner, 2026-12-23)

1. **Undo after the dice are seen?** Default: yes, at once, for you alone and for the DM. A player's undo asks the DM.
2. **One tap on *Cast* also rolls damage and the monsters' saves?** Default: yes; people roll their own. (JC-138 said never roll by itself.)
3. **Pause the game while the DM edits the map?** Default: yes, and players get the changes at *Done*.
4. **Should the map follow whoever is up while you watch?** Default: yes. If you move the map yourself, it stays until the next turn.
5. **Edit mode (stage 1) before the new home screen?** Default: yes. It is the quickest gain, and nothing in it is thrown away.

## 12. DM decisions (PD-466; owner, 2026-12-23; called "Who decides" until 2026-12-25)

Owner: "Several times these seemed to be decision points for me but it didn't pause long enough before moving on. I'd like to make some decisions unless I elect to do full auto."

One setting for a *Just me* table, *DM decisions*, in *Roll the scene* and in *Settings*. It can be changed at any moment, also in a fight.

| Choice | What waits for you |
|---|---|
| **Big moments** | the list below |
| Every turn | the same, and each friend's turn: *Let it play*, *Take over* |
| **Full auto** (start value since 2026-12-24, owner) | nothing, except the saves of a character you play yourself |

| Big moment | The question | Answers |
|---|---|---|
| Foes come into view | who they are, as the players know them | *Fight on*, *Take over Vex* |
| A captive within reach | who it is | *Free*, *Examine*, *Leave* |
| A friend falls | who, and that death saves have begun | *Fight on*, *Take over Oak* |
| The fight is over | XP, who is hurt | *Take the XP*, then *Rest*, *Explore on* |
| Three rounds of walking about brought nothing new | whether to move on | *Move on*, *Keep exploring* |
| A save or a reaction of a character you play | as today | as today, but it never times out |

- Such a question stops play until it is answered. No countdown, no default after a while. It has the one form of questions (section 1).
- Each thing is asked once.
- Doors are no decision (owner, 2026-12-23: "Opening doors doesn't need to be a stopping decision"): bots open them and try locks. After three failed tries they leave a lock and look for another way.
- Loot is picked up and checks are rolled without asking: there is nothing to weigh.
- *Danger* (owner, 2026-12-23) is a slider on the scene card: Easy, Medium, Hard (start value), Deadly, Doomed. It is not rolled, stays where it was put, and moving on keeps it.
- Moving on (owner, 2026-12-23): the party walks to a way out it has seen (another one than it came by, else outdoors the edge of the map, else back), the scene tables are rolled, it rests and arrives in the next scene. The rest is short, unless somebody is spent: then it is long (0 HP, no spell slots left, badly hurt without Hit Dice, or a pool such as Rages used up); the log says who. *Next adventure* by hand keeps its *Long rest first* box. Full auto does this unasked, while bots play the whole party. Something new on the way out comes first. *Move on* is asked once for what is known of a place.
- Ways (owner, 2026-12-23): every map has a way in and at least one other way, off a side of the map or up or down a stair or ladder. Who runs the game sees each as an arrow or steps with its name; players at a networked table are not sent them. When the party moves on, the next map is entered from the matching side: out by the east, in from the west; down a stair, in by a stair that leads up (out of doors there is none: they come in by the trail). *Whole map*, *Ways in and out* sets a way to *Off the map*, *Up* or *Down*. Which place comes after which is not decided yet (MD-5).
- Time of day (owner, 2026-12-23): only the first scene rolls it. From then on a clock runs: 6 seconds a round, an hour for a short rest, 8 hours for a long one; a long rest begun between 6 in the evening and 10 at night lasts until dawn at 6. The *Time* row shows the time that comes of it, *Roll all* leaves it alone, and picking one by hand sets the clock on.
- A question must not tell more than the screen may show.
- At a table with other people nothing changes: the DM's countdown and its rules (*Ask first*) stay as set there.

## 13. A look at the map (PD-467; owner, 2026-12-23)

Owner: "Some screens hid map and I couldn't temporarily get back to map to check without dismissing."

This changes section 1: a tap on the map and a swipe down no longer close a sheet. They fold it.

- **Folded**, a sheet is one 48 px bar at the foot of the screen with its title and "Tap to go back". The map and the log are free: slide, pinch, tap to see who is there.
- A tap on the bar, or a swipe up, opens the sheet as it was: same place in the list, same text typed, same choices, same step.
- What closes a sheet: ✕, doing the thing, and ‹ or the phone's Back at its first step.
- A question that needs more room than the actions area folds the same way; its answers stay one tap away and play goes on waiting.
- It holds for everything that covers the map while a table is open, also the forms and pop-ups that are not sheets today. What cannot fold (the character sheet, the create form) has a way back to the table that keeps what was typed.
