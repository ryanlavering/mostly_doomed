# Lent characters (MD-258)

Owner, 2026-12-31: a character's progress in a guest game can optionally come back to the lender's bag when it is done at the other table: compare the character as it joined with the character as it left, and apply the difference. Consider one character lent to two tables at once.
Owner, 2027-01-01: yes to a copy at the table and a list of changes to bring home.

Being built, in the order at the end. It extends [guests.md](guests.md).

## The idea in five rules
1. **Lending never takes the hero away.** The hero stays in the bag, can be looked at, edited and played. A copy goes to the table.
2. **The copy lives by its table's story.** What happened there stays true there, whatever its owner does at home.
3. **What comes home is the difference**, added to the hero as they are *now*. It never replaces the sheet.
4. **The owner decides, once, at the end.** Everything is ticked. One tap brings it all home.
5. **Death away from home is a dream, and its reward just as ephemeral.** The hero wakes up at home, alive, with nothing gained and nothing lost.

## How it is today
| Who plays what | Whose sheet | What comes home |
|---|---|---|
| A guest plays one of the table's heroes | A visiting copy, sent back to the table as it changes | Nothing; it is the table's hero |
| A guest brings their own hero | **The sheet in their bag itself** | Everything, at once, with no choice: spent potions, wounds and spell slots too |
| The DM's role goes to somebody else and back | A copy with the sheet as it was (`handover.js`) | XP, coins and new items, added up (`takeGains`) |

The last row already does a small part of rule 3. The middle row is what changes.

## Words
- **Home**: the hero in the owner's bag. **The copy**: the hero at a table.
- **A stay**: one visit of one hero to one table, from joining to being settled.
- **Settling**: looking at the list, and bringing things home or not.

---

## Scenarios

### Joining
**1. Into a running game.** Sam scans the code, taps *Bring my own*, picks Neega. New line under the names: "A copy of Neega plays here. You choose later what comes home." Neega joins at the next scene, as now. The copy starts as Neega is at home, but rested: full HP, slots and uses, no conditions. (Otherwise a fight at home last night spoils the visit.)

**2. Neega is dead at home.** Not offered, as now.

**3. Other rules.** A hero of the second edition is not offered at a 5e table, as now.

**4. Much stronger or weaker than the party.** Allowed, with a line: "The party here is level 2. Neega is level 9." Playing a hero at another level for a visit is a later idea, not part of this.

**5. Sam has been here before.** The table knows the hero again: same name in the story, same standing with the people they met. It is a new stay, starting from Neega as she is at home today.

### During the stay
**6. Sam plays Neega at home meanwhile.** Allowed. Both go on, and at the end the differences add up.

**7. Sam edits Neega at home** (new name, other notes). Home keeps the edit. The copy does not follow.

**8. Connection lost, phone asleep.** As now: the bots help out, and after 20 s offline the hero leaves with Sam. The copy is on Sam's device, so nothing is lost. When Sam comes back to the same game within the stay, the copy goes on where it was. If Sam never comes back, the next start of the game on Sam's device offers to settle.

**9. The table's device goes away.** Same thing: the copy is on Sam's device, and the stay stays open until Sam rejoins or taps *Settle*.

**10. Sam goes home but Neega stays.** *Leave the table* asks, for a hero of your own:
- **Take Neega home** (the usual one)
- **Leave her with the party**: the bots play her from here. Anybody who joins can take her over, like the table's other heroes. In Sam's bag: "Also at *Coast* since 1 Jan".

A hero left with the party keeps her own things. The bots may drink her potions and shoot her arrows, but they do not sell, give away or leave behind anything she brought, and they spend only coins she earned there.

**11. Sam wants her back.** Sam joins the game again: "Neega is here. Play her / Take her home". If another guest is playing her, they are told, and she changes hands at the end of the fight.

*(As built: outside a fight only. "After the fight" is an answer to ask again, not a queue.)*

**12. Sam wants the gains without ending the stay.** *Bring home what is new so far*. Neega plays on, and next time only the newer part is offered. *(Not built: taking her home and coming back does the same. Without it the copy's start never moves, so the marks for older saves under* What is new *are not needed either.)*

### Coming home
**13. The usual end.** The card comes when Neega leaves, or at the next start of the game:

```
  Neega is back from Coast
  3 fights won · 2 days · 1 Jan
  [x] 2,500 XP              7,000 → 9,500
  [x] 300 gp                  120 → 420
  [x] Found: longbow +1
  [x] Used up: 2 potions of healing
  [x] A line in her log
  Left there: wounds, spell slots, 1 dog
  [ Bring it home ]   Not now   Leave it all there
```
*Not now* keeps it: the hero's card in the bag shows "Something to bring home". *Leave it all there* asks nothing more, and can be undone until the page is closed.

**14. Nothing changed.** No card. One line: "Neega is home. Nothing new to bring."

**15. She levelled up there.** "Level 5 → 6, with what you chose there: +9 HP, *Extra Attack*". Unticking the level keeps the XP, so Neega has a level waiting, to choose again at home.

**16. Bad news.** Losses are on the list as well: coins spent, a sword sold, arrows used. Each can be unticked. That makes it possible to keep the gains and refuse the losses. It is the owner's hero and a game among friends; we do not police it.

**17. Regret.** *Undo* on the hero's card puts Neega back as she was before settling, until she is next changed.

**18. Home was deleted from the bag.** The card offers "Keep this Neega as a new character".

### Death
**19. She dies at the table.** She is dead there, by that table's rules, and the point of a deus ex machina can bring her back there as for anybody. If she is dead when she leaves, the stay was a dream. There is nothing to choose:

```
  Neega wakes up at home.
  She dreamt that she died at Coast, by a troll.
  It was only a dream, and so was the gold.
  [ OK ]
```
Her log gets one line about the dream. What was already brought home before (12) stays: she was alive then. Brought back to life at the table before she leaves, she brings everything home as in 13.

**20. Dead there, and Sam wants to play on there.** Sam joins with another hero or takes one over. Bringing the living Neega from home to that same table is not offered while she lies dead there.

**21. The table revives her after Sam has settled.** Then she is the table's own hero, and her story goes on there. Nothing more comes home.

**22. She is down, captured or left behind when Sam leaves.** At home she is well. At the table she goes as any hero whose player leaves.

**23. She dies at home while away.** Both things are true. On settling: "Neega is dead at home. She is alive at Coast." The gains are offered as usual, and she stays dead at home. A death at home is no dream.

**24. The whole party dies.** As 19, for each hero of Sam's.

### Two tables at once
**25. Both stays add up, in any order.** Neega leaves home with 7,000 XP, 120 gp, 3 potions, a shield.

| | Coast | Marsh | Home afterwards |
|---|---|---|---|
| XP | +2,500 | +5,200 | 14,700, so level 6 |
| Coins | +300 gp | −100 gp | 320 gp |
| Potions | drank 2 | drank 2 | 0 ("one was already gone") |
| Shield | | sold | gone |
| Longbow +1 | found | | hers |

Settling Marsh first gives the same hero.

**26. Both spent the same coins.** 120 gp at home, 100 spent at each table: the purse stops at 0, and the card says so. No debts.

**27. Both sold the same sword.** One sword goes, and both payments come home. Accepted, as in 16.

**28. Both reached level 6, with different choices.** The first stay settled gives the choices. The second gives its XP, and its card says "Level 6: already chosen". A level above that is not taken step by step: its XP comes home, so she has a level waiting and chooses at home.

**29. Dead at one, alive at the other.** Coast was a dream and brings nothing. Marsh is settled as usual.

**30. The same hero twice at one table.** Not offered.

### The table is a saved game
**31. The host loads an older save.** The copy there is younger again. What Sam has brought home stays. The same XP cannot be brought home twice: see *What is new* below.

**32. The host deletes the game, or never plays again**, with Neega left there (10). Sam loses only what was not brought home. The bag shows when the table was last heard from, with *Stop waiting*.

**33. Sam and the host never meet online again, but are in touch.** The host opens Neega's card, *Send her home*, and gets a small file. Sam opens it in the bag and gets the same card as in 13. The game's devices talk to each other only while both are in the room, so a file is the one other way.

---

## What comes home, field by field
"New" = the copy now minus the copy at the start, or as it was when something was last brought home.

| On the sheet | Rule |
|---|---|
| XP | Add. Level is worked out once from the sum. A table that gives levels without XP counts as the XP that level needs. |
| Level choices (HP, abilities, subclass, skills, class spells) | Taken together, if home still has the level she left with. If home has levelled up meanwhile: only the XP comes home. |
| Coins | Add or take away, per coin, never below 0. |
| Items found or bought | Added, not worn or wielded, with a new id if the old one is taken. |
| Items gone | Taken away if home still has them. |
| Items with uses | The uses spent are taken off; at 0 the thing goes, as everywhere (MD-288). Things that recharge are left alone. |
| Attuned, equipped | Home's stay. |
| Spells and traits learned | Added if home lacks them. |
| Log | One line per stay. |
| HP now, slots, uses per rest, hit dice, conditions, exhaustion, beast form | Stay there. Said in one line. |
| Name, looks, notes, backstory, alignment | Home's stay. |
| Animals, familiars, quests, points, standing with people | The table's. Not on the sheet today. |
| Things a story still needs | Stay there. This needs a mark on such things; to check when building. |

**What is new.** Each time something is brought home, the copy as it is then becomes the new starting point, and the copy is marked with how often that has happened. So a file opened twice, or a card answered twice, finds no difference. A copy with an older mark comes from an older save of the table (31). It is compared with the very first start, everything already brought home is taken off, and losses are left out.

## How it is built
- **The stay**, kept on the owner's device (localStorage, `mostlydoomed.stays`): hero's id, room, the table's name, when it began, the sheet at the start, the latest copy, what was already brought home, state (here / left with the party / to settle / settled), a key.
- **The copy has an id of its own**, made from the hero and the room. So it can never be written over the sheet at home, two stays never mix, and the table knows the hero again next time (5).
- **The copy is a temporary character** (`temporary: {room, stay, home}`), like the heroes a table makes itself. Lists, saved games and cleaning up already handle those.
- **Who has the newest copy**: the device that plays it. Sam's while Sam plays, and then the table gets it by whisper as for a borrowed hero; the table's while the bots or another guest play.
- **The difference** is one pure module (`src/stays.js`): `differenceOf(start, now)` → lines; `applyTo(home, lines, ticked)` → sheet and remarks. `takeGains` in `handover.js` then uses it too.
- **The key** lets the table know whose hero it is when Sam comes back on another device. It goes by whisper and in the file, never in an op, the log or a bug report.

What a table or a file sends home is checked like any sheet from outside (`normalizeCharacter`), and the owner sees the list before anything is changed. Notes and backstory never leave home. The list holds nothing of the DM's: only what is on the hero's own sheet.

## Tests that matter most
- Two stays settled in either order give the same XP, coins and things (many random cases). The level choices are those of the stay settled first.
- Settling the same stay twice, by card, file or reload, adds nothing.
- Nothing unticked is changed, and home's HP, slots and notes never are.
- No path leads from death at a table to death, gain or loss at home.
- A stay open while the game is updated goes on. Heroes already at somebody's table when this lands stay as they are until they leave.

## Order of work
1. The difference, pure, with its tests. Nothing to see.
2. The copy for a guest's own hero, and the card when they leave (1–9, 13–20, 22–24).
3. Two stays, and the mark in the bag (25–30).
4. Left with the party, and coming back for her (10–12, 21, 32). Built: whispers `lodge?`, `home?`, `homesheet`, `homeno`, `homeok` (guestpane.js), op `g/lodge` (guests.js). The table's copy carries `temporary.lent: {key, items, cp}`; `hostapi.js` keeps those things and coins out of every sale, purchase and tidying.
5. The file (33). Built: `homeFile` (guestpane.js) on the hero's card at the table, `stays.opened` (staying.js) behind Load from a file. The hero stays at the table as the table's own; the stay ends when the file is opened. The guide.

Steps 1 and 2 go live together. Before step 2 the card is shown to the owner as a picture.

## Decided by the owner, 2027-01-01
- **Your own games** (*Just me*, and *With friends* with a DM) play from the bag itself, as before. Only a visit to a table that runs itself makes a copy. So a hero in two of your own saved games still shares one sheet.
- **Who dies there brings nothing home**: "Death is a dream, its reward just as ephemeral."
- **A hero can be left with the party** (10): "their memory lives on".
