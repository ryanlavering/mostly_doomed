# Guests at a running game (MD-129)

Owner: a long game runs on a home computer, an iPad or a TV ("the table"). Guests join for a while on their own devices, take over bots, play turns, bring their characters, influence the adventure, and leave.

**The rule everything follows from: the table never needs a guest.** It plays by itself before, during and after. A guest who falls asleep, closes the phone or walks out of the Wi-Fi costs the game at most one wait.

## What happens today (tried 2026-12-26)
A guest can join a Just me game and watch, and the fight goes on. But:
1. There is no way for a guest to take a hero: `takeOverOf` is the DM's.
2. `isSolo` needs "nobody else here", so the first guest turns off Full auto's automations, moving on to the next scene and the party's view of the map. It stays off when the guest is gone, because someone who closes the page never sends 'leave'.
3. Letting somebody in needs a tap on the table (Join request), and the code works only while the invite window is open, 15 minutes at most.

## 1. A table that runs itself stays that way
`isSolo(t)` = this device started the game as Just me (flag `md.party.solo.<room>`), and nobody took the DM role. Members no longer matter. (Rename to `ownTable` only if that is cheap; the comment must say what it now means.) A guest's hero counts like one the person at the table plays by hand (`!c.bot`), which the automations already respect.

Go through every use of `isSolo`, `playsItself`, `decides`, `speakUp` and ask: right with a guest present? Known ones:
- Party choice, saved games, start over: right as they are.
- `playsItself` rolls saves, checks and death saves for everybody: with a guest, it does so only for characters this device holds. A guest is asked on their own device, with the time limit of section 4.
- Moving on (`onward.js`): `unasked` stops it while anybody plays by hand. For a guest it goes on as with bots, and the guest's hero comes along; a guest who is playing gets the usual countdown on their screen.
- The People sheet and `decideBox` say "guests", not "players".

A game started as **With friends** does not change at all.

## 2. The door
In People, on the table's device, for its own game: a switch **Let guests in**. Off at the start.
- On: an invite is open, and is made anew when it runs out. Whoever scans it is let in without a question (`join-request` → approve; the library's own dialog must not open as well). A line says so: "Anyone with this code can walk in." The code is a new one after every switch-on.
- Off: the code stops working. Guests already here stay.
- On a wide screen (≥ 900 px) the code stands beside the map while the door is open, small enough not to cover it, with "Scan to join". On a phone it is only in People.
- The switch survives a reload of the table.
- The door is not shared state. No code, link or secret ever goes into an op.

The library keeps its own sign rules; if it needs a hook to answer a join request elsewhere, that is a separate commit in `lib/game_table` with no game word in it.

## 3. A guest's first screen
No character yet: one card over the log, "You are watching. Join in?"
- **Play one of the heroes**: the bot-played ones who are alive, with class, level and HP. One tap takes the hero over.
- **Bring my own**: from the bag, or a random one. It joins at the next scene, or in a fight as late arrivals do (`deus.js`, `npc.js` `seatJoined`).
- **Just watch**: folds the card to a chip.

### Taking a hero: `g/sit {cid}`
By a member, for a seat that a bot plays, not gone, when they hold no character yet. No DM is asked. The entry `bot:<cid>` becomes the member's entry with `guest: true`, no `seat`, no `bot`; token, place, turn order, HP, everything under `c:<cid>` stays. Refused while the table's own person plays that hero by hand. Two at once: the first in fold order has it.

`g/stand {cid}`: the member, or the DM for them. The entry becomes the seat again, `bot: true`. `onLeave` does the same for a `guest` entry in place of `away`. A guest's **own** character goes away as today.

### The sheet
The table's device whispers the sheet to the guest when it sees `g/sit` (as `handover.js` does; the sheet visits, is not kept in the guest's bag, and is never offered for saving). The table keeps its own copy. While the guest plays, their device whispers the sheet back when it changes (debounced), so the table's copy is current whenever they vanish. Take only what play changes (HP, slots, uses, items, coins, conditions, xp), through `normalizeCharacter`, for that cid and only from the member who sits there. Bag ids can clash (see `handover.js`): a sheet of the guest's own with that id is never written over.

Until the sheet has arrived the guest sees "Fetching <name>…", and the bot goes on playing. So: `g/sit` is sent by the table's device answering a whisper with the sheet, or the entry keeps `bot: true` until the guest's device says it has the sheet. Choose whichever leaves no moment in which nobody plays the hero.

## 4. Nobody waits long
On the table's device, for characters held by a guest:
- It is their turn, or a save, a reaction or a vote is theirs, and nothing came from them: after 45 s the hero is played by the table for this once, after a warning on the guest's screen from 30 s on ("The table plays for you in 15 s"). Two in a row: back to the bots, and the guest's card says "The bots took over while you were away. Take <name> back?"
- Offline for 20 s: `g/stand` at once.
- The time is a setting in the house rules ("Guests have … to act": 30 s, 45 s, 2 min, no limit).
- Pause (⏸) stops the clock.

## 5. What else a guest may do
- **Orders** (⚑): Target, Explore here, Stand, Flee, as a proposal that the table's bots weigh as any order. One order per guest per round, last one counts, and the log says who called it. Not the way out of the scene.
- ✋, "Other", and votes for their own hero: as players have today.
- Never: monsters, the map, difficulty, reroll, saving the game.

## 6. Leaving
☰ → **Leave the table** for a guest says "<Hero> goes back to the bots", and does it. Guests who brought their own character take it home with its XP and loot, as a player does today.

## What must not get out
Nothing hidden reaches a guest: they are a player like any other (`tests/table-secrets` and its list). The whispered sheet is of a party member and holds nothing of the DM's. Check that a visiting sheet has no DM notes on it.

## Order of work
1. Section 1, with tests: Full auto goes on with a watcher, after the watcher has gone, and over a scene change.
2. `g/sit`, `g/stand`, the sheet, the guest's card, leaving.
3. The clock.
4. The door and the code on wide screens.
5. Orders by guests.
6. The guide: "Connecting to a running game", for the table and for the guest, with a TV and an iPad as examples.

Each step lands by itself, in this order. Steps 1 and 2 are useful with today's invite.

## Decided while building
- A guest sends `g/sit` themselves, once they have the sheet; the bot plays until that op.
- `g.own` = the table's device says it runs itself. Only then can a guest take a hero; "With friends" games are unchanged.
- A character a guest brought is a guest's as well (`guestly` in `owners.js`): nothing the table does by itself waits for it, and it leaves with its guest. It joins at the next scene, not in the middle of a fight.
- Nobody is the DM at a table that runs itself. What a guest asks of the DM ("Other", looking something over, a door) gets the answer the game would suggest to a DM, at once.
- The table's device is gone: guests see "The table is away. The game goes on when it is back." They are not offered to run it (`standin.js`): the game belongs to that device.
- A guest's **Give back** returns the hero to the table (`g/stand`), not to a bot on their own device. Damage and healing on a guest's character count without a tap.
- A guest cannot aim at their own side: the door is open to anybody with the code, and nobody is there to say no.
- While the door is open the table keeps its screen on (`awake.js`).
- Steps 1 and 2 go live only together with step 3.
- The wait (section 4) is for a turn, a death save, a save, a concentration save, a reaction, a vote and a check. A readied attack keeps its own shorter wait (10 s). Two in a row is two things settled with no sign from the guest between them.
- Damage and healing on a guest's hero still wait for the guest's own tap, until the hero is a bot's again.
- The answers given at once: "Other" gets a check (the skill named in the words, else Athletics, DC 15); looking something over gets the DC 12 check; anything that would wait for Allow is allowed, unless the person at the table holds it.
- The door is a house switch of that device. The library asks its caller instead of its own dialog (`createInvite({onRequest})`).
- A guest's order is a call: the table's device, which alone has the sheets and the ways out, weighs who goes their own way and names the way to flee.
