# Two players on one phone (MD-19)

Owner, 2026-12-19: separate characters per person on one phone, with privacy between them and the Hand-off cover between handoffs.

This is for a member who is not the DM. The DM's device can already hold any number of characters (seats), and a Just me table is one person with the whole party.

## Whose character is it
Today a member has one entry, `g.cards[uid]`, and "is it mine" is written out in about a dozen places as `g.cards[me].card.cid === …`.
- New entries `g.cards['also:' + cid] = {card, of: uid, away, token, bot?}`: one more character of that member. Up to three more. They are published by the member with `g/card` and `{also: true}`, taken back with `{also: true, gone: true}`; the same rules as for a first card (a character belongs to whoever published it first, the rule set must fit, the DM's release counts).
- One pure module says who owns what: `ownersOf`, `owns(g, uid, key)`, `minesOf(g, uid)` (all character keys of a member, the first card first). Every place that compares by hand uses it, reducers and screens alike. A test greps that no new comparison by hand comes in.
- When the member leaves, all of theirs are `away`; when they come back, all are there again. Offline is as today. Claims (`g/claim`), bots (`g/autoplay`), rests, XP, loot, votes, trades and saves work for each of them: an entry is what counts, not the member. A vote is one for each character, as with seats.

## Who holds the phone
Which of the member's characters is in hand is the device's own business (sessionStorage, not an op).
- In a fight it follows the turn: when the next turn belongs to another of this phone's characters, the cover comes up, "Pass the phone to Bob", and Bob's tap opens Bob's view. When one of them must answer something (a save, a reaction, a vote), the same. In Full auto, and for a character a bot plays, never.
- Outside a fight a tap on a party tile of one's own switches, with the cover in between.
- No cover between two characters of the same person: under This device a tick "One person plays them all" turns covers off (default: covers on as soon as there are two).
- What is private to one of them: the sheet, own secret rolls, what a look or a secret answer told them alone, half-typed ideas. While the cover is up nothing of it can be seen, read by a screen reader or reached by a tap or the back button.
- The strip at the top says whose view it is, all the time.

## Getting there
In Party, where a member has a character: "Add a character for somebody beside you". Picks from the bag or makes a new one, as for the first. Taking it out of the party again is on the same row and can be undone.

## Not in this card
Two people each with a different name at the table; the DM sharing their phone with a player.

## Done when
- Two pages: a DM, and a phone with two characters. A fight in which each takes a turn, answers a save and votes; the cover comes between them and hides what is private; one goes away and comes back; a reload keeps both.
- Every op of a player on a character of somebody else is refused as before (tests/table-boundaries and the reducers' own tests, extended to `also:`).
- Works at 390 and 320 px. A table with one character per phone looks and behaves as it does today.
