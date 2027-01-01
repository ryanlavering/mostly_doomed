# Version 2.0: campaigns and quests (MD-244)

A design note, 2026-12-31. Built so far: story maps with beats and a choice, and packs (story-maps.md); facts, carriers and story maps in the world (below, "As built"). The plots are spoilers and live in a private repository of their own (see "Where campaigns live"); what the owner has to decide is at the end.

Owner, 2026-12-31:
- "2 is when we start making our own stories within those rules."
- "Real short-to-mid-term objectives the players can obtain that are considered during planning and decisions. These can be obtained in the world."
- "Story artifacts and quest rewards (…) build toward understanding a larger campaign, where eventually the party can figure out the real back story and start traveling to premade named 'story maps' that are placed in the world that contain scripted keyframe portions of the story."
- "Let things unfold organically while maintaining reasonable control over the plot and progression." "Map out the end goal and overarching story, then map the backward into the game adding mechanics we need along the way."
- "Recurring NPC characters." "Familiars, tamable wild, farm, and wild animals."

## The idea in five lines
1. A **campaign** is a truth: what really happened, and an end where it matters.
2. The truth is cut into five to ten **facts**. Understanding the campaign means holding enough of them.
3. A fact can reach the party in many ways: a letter, a thing with a history, a person, a captive, a quest's reward.
4. Enough facts open a **story map**: a place made by hand, with a name, put into the world near the party. There the plot moves, by script.
5. Between story maps the game plays as it does now. **Quests** give those days a direction.

So the plot is fixed at a few points and free between them. We decide *what* the party learns and *in which order the big scenes come*. The dice, the world and the party decide where, from whom, and who is still alive to hear it.

## Facts: how it stays organic and still arrives
A fact is `{id, says, carriers: […], needs: [fact ids]}`. `says` is one line for the journal. Each fact has at least three carriers, so that a missed letter never blocks the plot.

- When a new place is rolled, the DM's device picks a fact that is due and a carrier that fits: a letter in a cellar, a person in a tavern, a thing on a body.
- **Nudges.** If nothing was learned for some time: after 2 places, the next carrier is laid where it cannot be missed. After 4, a person from the cast comes to the party and says it. This is the rule of today's stories (docs/design/stories.md), one size larger.
- **Too fast.** At most one new fact in a place. A story map does not open until the party's level is near what it was made for.
- The six stories of today stay. A campaign may use them as chapters: finishing one gives a fact.

### As built (src/map/plot.js, src/table/campaign.js)
- In a campaign's file: `facts: [{id, says, needs, by: [carriers]}]`; a carrier is `['note', name, look, text]`, `['who', trade, text]` or `['chapter']` (one of the six stories ended well). A fact may only need facts before it. The pack script wants three carriers for each.
- `places: [{map, heard, knows: [facts], level}]`: when a story map opens, and what people call it until the party has been there.
- A new place has the next fact one time in two when no story clue lies there; after 2 places without news always, and by the way in; after 4 a person comes up and says it. What one of the enemies carries is found on the body.
- What the party has *heard of* is a place of g.world with `heard: true`, two to four steps away on the ground. The party makes for it after shop errands and before its pull to the surface: by the unknown way that ends nearest (`towards`, world.js). After 8 new places, or with no way left, the long road leads there.
- The campaign is picked at the first place of a new game ("Story"); free play is the default.
- Not yet: the end.

## Story maps and keyframes
A story map is a sample map (as in src/map/samples.js) with a name, a fixed cast and a list of **beats**:

`{when, once, do}`

| when | do |
|---|---|
| the party enters; somebody reaches or sees a square; talks to; opens; a fight is over; a hero falls; a choice was made | somebody speaks; a plaque, scroll or book is shown; a person walks, comes or leaves; monsters wake; a door opens; light changes; a thing or a fact is given; a **choice** is asked |

A small fixed list, on purpose. Speech bubbles, plaques, books, votes with a countdown, fled captives and mimics do nearly all of it already. A beat waits until the one before has been read, and the hero who set it off stays put.

- **Placed in the world.** It gets a real spot, 2 to 4 places away, in a land where it makes sense, and shows on the world map with its name as "heard of". The party may go now, later, or run from it: it waits.
- **Choices** go to the players. In Full auto the party votes by alignment, with the usual countdown for somebody who watches. A choice is remembered and the end reads it.
- **Never stuck.** Every keyframe has a way on when the party flees, when a person in it has died, and when it is won by brute force.
- **New heroes.** What the party knows belongs to the journal, not to a hero. Whoever joins has read it.

## Quests
`{id, title, giver, kind, goal, at, pays, ends, fact?}`

- **Kinds, first five:** fetch a thing, find a person, clear a place, deliver, bring somebody (or some animal) safely to a place.
- **From:** people in taverns and markets, freed captives, letters, notices, the cast.
- **Length:** short is done within 1 to 3 places, middle within 4 to 8. The campaign itself is the long one.
- **Pays:** coin, gear, a favour (a bed, a price, a guide), an animal, or a **thing with a history**, which carries a fact.
- **Ends** well, badly, or by lapsing. A lapse has a consequence, never a silent delete: the giver is gone, or cross.
- **Limits:** 3 open at most, 1 in hand. The party sees goal, giver, pay and "about three places east". What it leads to stays on the DM's device.

### As built (src/map/quests.js the texts, src/table/questlist.js what everybody knows, src/table/quests.js the DM's side)
- Twelve quests in the five kinds. People at stops ask; some leave a note where there are enemies. Who is asked has taken it (three open at most); the DM can drop one. House rule `quests`.
- The goal is a new place of the world, heard of, two to four steps away. Fetch and clear are paid where they were asked for, the others at the goal. Too late after 12 new places.
- In hand: the one somebody picked ("Do this first"), else one that only has to be told at home, else the nearest. The party makes for it after orders, shop errands and a story map, before its pull to the surface. Not back to a goal it ran from until it has slept.
- Votes to stand or flee: two points of nerve more where the goal is, one less elsewhere.
- Somebody who pays may know the next fact of the campaign.
- Left: pay in favours, gear and animals; captives who ask; what a good or a greedy party likes better; a word of the goal's danger.

A quest made for the plot and one rolled from a table look the same to the players. That is how the plot hides.

## How bots weigh a quest
One number for each open quest: what it is worth to this party (pay, a fact that is due, the giver's welfare for the good, the coin for the greedy) less what it costs (places to walk, danger against the party's shape, days left).

- **The way.** The order of today stays, and the quest gets its step: a player's order, flight, a shop errand, **a story map that is open, the quest in hand**, the pull to the surface, then the unknown.
- **Stand or flee.** Somebody to protect, or the goal in the room, moves a vote toward standing; a goal elsewhere moves it toward leaving.
- **Buying and resting.** Buy what the goal needs. Rest before a story map; press on when a quest is about to lapse.
- **Saying so.** One short line in the log when the party takes, drops or turns to a quest, so that a watcher knows why it goes east.
- A player may pick the quest in hand, take one or refuse one.

## People who come back
A **cast member** is a person with a record that travels with the campaign: name, look, manner, what they say at each stage, what they think of the party, where they were last seen. They turn up at stops, on the road, as captives, as quest givers.
- They remember three things at most: helped, harmed, lied to.
- They can die. Each part in the plot has an heir ("her sister", "the new clerk"), except where the campaign says that this person is safe until a keyframe.
- Small ones are made by the game: a captive who was freed may come back with a name we know (today's "thanks" is the start of it).

**As built** (MD-252, src/map/cast.js, src/table/cast.js, src/table/folklist.js):
- *The cast* is part of a campaign's data, checked like the rest: name, trade, look, lines (each may wait for facts, or for what the party did to them), and an heir unless the person is safe. They never go back to a line from a stage that is past.
- *They turn up* in taverns and markets, three new places apart at least; now and then as the captive of a place; and they bring the next fact when the party has learned nothing for four places. A fact may also have a member of the cast as one of its carriers.
- *Small ones*: whoever the party frees, leaves in chains, does a quest for or lets down. Thanks (with something small) twice at most, a grudge once.
- *Story maps*: a person may be `cast: id`, and is then whoever has the part now. The step `{feel: 'helped' | 'harmed' | 'lied', who: id}` makes them remember a choice.
- *Seen by all*: Story menu, People you know: name, look, last words, where. What they remember and what they are still to say stays on the DM's device.
- House rule: People the party has met come back.
- Not yet: meetings on the road, cast who ask for quests, prices by what somebody thinks of the party.

## Animals
Three steps, each good by itself.
1. **Farm and wild animals** live in places where they belong. Neutral, like tavern guests: hens scatter, deer run, a boar warns first. No red ring until there is a fight.
2. **Animals that come along.** Bought (a mule, a dog), won over with Animal Handling, or given. The rules know calming an animal but not taming one for good, so that part is a house rule: three successes on different days, food helps, harm undoes it. One for each hero at most. Followers move with their hero, carry or warn or help, and bite only if it is their nature.
3. **Familiars** by the book: the spell Find Familiar, with its forms. It scouts, helps and does not attack; at 0 HP it is gone until it is called again.

**Step 1 as built** (MD-253, src/map/beasts.js who they are, src/map/herd.js where they stand, src/table/herd.js what they do):
- An animal is a feature of a place with `who` and a public `beast`, so it comes into view, is kept in the record and is there when the party returns, like a guest of a tavern. 18 sorts, one sort in a place: 8 places in 10 where nobody fights, 5 in 10 out of doors, 3 in 10 inside; none in hard, sneak and boss rooms.
- Four ways: it does not mind; it scatters (from the next square); it runs (from three squares; the second time it is gone, and when a fight breaks out at once), not from druids and rangers; it warns (two squares), and the next time it may charge. Only the last kind can be fought, and only where the party could bear it; nobody gets experience for a hen.
- Winning one over is Animal Handling, one try for each hero. It stays then, and is at ease. Step 2 builds on that.
- They move by `g/herd` from the DM's device, only over ground the party has seen; nobody waits for it. House rule `beasts`.

**Step 2 as built** (MD-253, src/table/pets.js the rules, src/table/petrun.js what a device does; house rule `pets`: on, hard, off):
- Won over once, an animal follows its hero: `g.pets = [{id, beast, of, trust, name?, away?, slept?, spent?, from?}]`, public, one for each hero, by `g/pet` from the DM's device. It leaves the features of the place.
- After each long rest its hero tries again with Animal Handling; rations help and are eaten. A success is one more trust, five or more below and it goes its own way. At 3 it has a name and is of use. Wild ones are harder by 2. What it takes is never shown.
- At a stop a farm animal can be bought, by people and now and then by bots (`g/petbuy`): trust 3 at once.
- Of use, one thing each: it watches (searching for hidden doors), carries (one of the fallen, without losing speed), or helps (once a fight, advantage on a foe beside its hero).
- Drawn small at the foot of its hero's token: no square of its own, no turn, no path to find.
- Its hero goes down: it is hurt and runs off, and is back after a long rest; by the hard rule it may die. Its hero dies or leaves: it goes with somebody who has none, or its own way.
- Not built: an animal given as thanks or for a quest.

**Step 3 as built** (MD-253, the same files; the numbers in src/rulesets/5e/familiar.js, the sheet in src/table/callpane.js):
- The same record with `spirit: true`, beside an animal if there is one. Called by whoever has Find Familiar on their sheet (`g/petcall`), as a ritual: 10 gp, and 70 minutes on the clock unless the party is resting. New wizards have the spell in their book instead of Detect Magic, which does nothing here. Bots call one when they rest and can pay.
- It helps once every round, near or far, for its own hero's attack, and it helps to search. It never attacks.
- The book gives it a turn and a square; here it has neither. For that, the foe it bothered strikes at it one time in three, with its reaction, against the armour class of the shape. An owl slips away (Flyby). Hit, it is gone until it is called again, with the same name.
- Its hero dies or leaves: it turns to smoke. The house rule `pets` turns familiars off too.
- Not built: seeing through its eyes, spells of touch through it, being caught in an area, other shapes of the list, Find Steed.

Whatever they do must stay quick to watch: an animal acts with its hero, without a turn of its own in the list, except a familiar where the rules want one.

## Traps
**As built** (MD-238, src/map/traps.js what they are, src/table/traps.js what the DM's device does; house rule `traps`: on, off):
- One place in four that is dark, old or wild has one, on the way from where the party comes in to one of the ways out. Not at stops, in hard or sneak rooms, or with a boss.
- It is in the DM's record alone (`traps`), with the monsters that will come, chosen when the place is laid out so that the party can bear them: fewer where there are monsters already.
- Noticed by passive Perception within 10 ft (5 less for who sees nothing in the dark), at the last step before it, by a friend within 20 ft who calls out, or by searching. Then it is a feature of the place and harms nobody.
- Walked into, by any square of a walk: a bell rings, and up to three monsters come into view some way off. The fight begins as always.
- **Pits** (MD-239): one in three of them is a covered pit, or rotten boards in a house. Who walks onto it makes a Dexterity save like against a spell, with their own dice if they want. Saved, or able to fly: nothing. Failed: 1d6 a floor, one floor at level 1, up to two from level 2, up to three from level 5.
  - The place they come out in lies so many floors below on the world map (`under` in src/map/world.js). The first place they know under there stops the fall, and so does the ground for who falls upstairs. They never fall into a place they have only heard of.
  - The others climb down after: curtain, no rest, and they stand in the middle of that place, not at a way in. The hole is no way back up, so they have to find another. In Full auto the party then makes for the surface, unless it has orders.
  - It holds while they fight: nobody is to fight on two floors at once.
- **Snares** (MD-240, src/table/taken.js): one in three of the rest. A snare waits until somebody steps on it with no friend within 25 ft. Who fails the Dexterity save has a sack over the head and is gone: `g.taken` keeps their place in the party, their card and their token, and a tile under the map says "Taken".
  - The next new place with monsters to hold them has them as its captive, close to the monsters, the nearest of which stand guard. A stop or a place they know does not count. Left there unfound, they are in the next one.
  - Freed like any captive, they are back in the party on the spot, and join the fight if there is one. They earn nothing while they are away.
  - Never the last one standing, never two at once, never a hero another person plays: they would have nothing left to do.
- House rules: `traps`: on, bells (neither pits nor snares), off; `snare`: on, off.

## Where campaigns live
Owner, 2026-12-31: "keep these in a side repo that can be optionally subtree'd (or partially subtreed, to grab just one campaign or story at a time) into the main MD."

- Plots, story maps and texts are in the private repository `mostly_doomed_campaigns`: `campaigns/<name>/`, each folder complete in itself. The engine that plays them is here.
- `git subtree add --squash --prefix=campaigns/<name> <that repository> only/<name>` brings one campaign, `main` brings all. The commands are in its README. What is brought here is public.
- **The game never needs one.** No `campaigns/` folder, no campaign offered at New game; everything else as before. Tests of the engine use a small made-up campaign that lives with the tests.
- A campaign is data, no code: checked on reading like own stories and own monsters (src/map/ownstories.js), and a bad one is left out with a word why. So a campaign can later also be loaded from a file.

## What stays hidden
The truth, facts not yet found, story maps not yet heard of, a quest's tie to the plot, what a cast member hides, what a choice will do. All of it on the DM's device only, as stories are. The campaign's name is not shown before the end: it gives the plot away.

## Order of work: from the end backward
We write the end and the story maps on paper first, then build only what they need.
1. **The plot** on paper: truth, facts, story maps, cast. No code. *(the owner picks)*
2. **One story map, playable by hand:** the beats, and a choice. The most uncertain part, so it comes first.
3. **Facts and carriers;** story maps placed in the world; the journal shows what is known.
4. **Quests:** the five kinds, the list, what bots make of them.
5. **The cast.**
6. **Animals,** steps 1 to 3; earlier if the plot leans on them.
7. **Traps** (MD-238 to 240; the first kind is built, see below). The one that takes a hero prisoner doubles as a quest: get them back.
8. The other story maps, then long unattended games: does a party of bots reach the end, how long does it take, does it ever get stuck?

Done when: ten unattended games in a row reach an end, good or bad, without a stall; and the owner, watching one, can say what happened and why.

## For the owner to decide
**Decided 2026-12-31:** the plot is picked, and the rest goes as recommended below.

1. **Which plot?** The samples and a recommendation are in the campaigns repository.
2. **How long is a campaign?** Recommended: about 25 to 40 places, five story maps, from level 1 to about 8. A few evenings of watching.
3. **When the whole party dies?** Recommended: the journal survives. A new party finds it, a level lower, and goes on. A house rule for "it is over".
4. **How much do the endings differ?** Recommended: three endings, opened by facts and choices, one of them only for a party that understood everything.
5. **May a beloved animal die?** Recommended: it can be hurt and run off, and comes back later; a house rule for the hard way.
6. **Free play stays?** Recommended: yes, a campaign is a choice at New game; "Get doomed already!" stays as it is.
