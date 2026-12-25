# Two players on one phone (MD-19)

Built (branch `md-19`). Whose is whose: `src/table/owners.js` (pure). Which of them holds the phone: `src/table/hand.js`; when it is passed on: `src/table/phone.js`; the cover: `src/table/passcover.js`. Tests: `tests/table-owners.spec.mjs`, `tests/table-phone.spec.mjs`.

Owner, 2026-12-19: separate characters per person on one phone, with privacy between them and the Hand-off cover between handoffs.

This is for a member who is not the DM. The DM's device can already hold any number of characters (seats), and a Just me table is one person with the whole party.

## Whose character is it
Today a member has one entry, `g.cards[uid]`, and "is it mine" is written out in about a dozen places as `g.cards[me].card.cid === …`.
- New entries `g.cards['also:' + cid] = {card, of: uid, away, token, bot?}`: one more character of that member. Up to three more. They are published by the member with `g/card` and `{also: true}`, taken back with `{also: true, gone: true}`; the same rules as for a first card (a character belongs to whoever published it first, the rule set must fit, the DM's release counts).
- One pure module says who owns what: `ownersOf`, `owns(g, uid, key)`, `minesOf(g, uid)` (all character keys of a member, the first card first). Every place that compares by hand uses it, reducers and screens alike. A test greps that no new comparison by hand comes in.
- When the member leaves, all of theirs are `away`; when they come back, all are there again. Offline is as today. Claims (`g/claim`), bots (`g/autoplay`), rests, XP, loot, votes, trades and saves work for each of them: an entry is what counts, not the member. A table vote is one for each character a person plays; the vote to stand or flee is by character already. Asking the DM first (allow rules) stays one at a time for a member. An entry that is away and whose character somebody else has since been given is nobody's of the old member.

## Who holds the phone
Which of the member's characters is in hand is the device's own business (sessionStorage, not an op). With one character a phone nothing changes.
- Whoever holds it is asked first. Then another of theirs who is asked something (a save, a reaction, a death save, a check, damage or XP to take, a rest, a concentration save, the table vote, the flight vote). Then, once the holder has nothing and it is not their turn, whoever's turn it is. The screen is covered: "Pass the phone to Bob", with "I am Bob" and "I am still Alice" (which puts it off until the need changes). Never for a character a bot plays, nor while the table is paused, nor on the DM's device.
- Outside a fight a tap on a party tile of one's own switches, with the cover in between.
- If the one in hand goes out of the party, the screen is covered before the next one's view shows.
- Under This device (the People sheet) "One person plays them all" turns covers off (default: covers on as soon as there are two).
- Shown only for the one in hand: what waits on them, their checks, ideas, asks and queued move, their sheet (the others' names do not open one, their party card shows what the table sees). At the pass, open sheets, the character screen, half-typed words and notes are dropped.
- While the cover is up everything else on the page is inert and hidden, keys stop at the cover, and a reload comes back covered.
- The strip at the top says whose view it is, all the time.

Limits: the phone keeps one set of saved characters, so "My characters" on the start screen still shows every sheet; a private word the DM sends this member (why something was denied) shows to whoever holds the phone.

## Getting there
In Party, where a member has a character: "Add a character for somebody beside you". Picks from the bag, rolls a random one or makes a new one, as for the first. Its card has Remove (not in a fight), and Undo brings it back with its token; its place on the map is not kept. It has no Swap: remove it and add another.

## Not in this card
Two people each with a different name at the table; the DM sharing their phone with a player.

## Done when
- Two pages: a DM, and a phone with two characters. A fight in which each takes a turn, answers a save and votes; the cover comes between them and hides what is private; one goes away and comes back; a reload keeps both.
- Every op of a player on a character of somebody else is refused as before (tests/table-boundaries and the reducers' own tests, extended to `also:`).
- Works at 390 and 320 px. A table with one character per phone looks and behaves as it does today.
