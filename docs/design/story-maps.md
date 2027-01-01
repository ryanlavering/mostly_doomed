# Story maps, beats and packs (MD-251, MD-254)

Step 2 of quests.md: one story map, playable by hand. The plots themselves are not here (quests.md, "Where campaigns live").

## A story map
Data, checked whole by `src/map/storymap.js`; a bad one is refused with a word why. Nothing in it is run as code.

`{id, label, place, time, kit?, floor?, rows, entries, folk, things, beats}`: the rows as in src/map/samples.js; `folk` and `things` are `{id, x, y, name, look, says}`, and become ordinary room features (MD-24): what they say is hidden until somebody asks.

A **beat** is `{id, main?, when, do}`. Everything in `when` has to hold:

| when | |
|---|---|
| `enter: true` | the party is there |
| `told: [ids]` | all of these have been talked to or read |
| `at: {x, y, r}` | a hero is that near |
| `chose: [choice, answer]` | the party decided so |
| `after: [beats]` | one of these is over |
| `calm: true` | no enemy is standing |
| `knows: [ids]`, `lacks: [ids]` | they know all of these facts or marks; none of these (MD-278) |

`do` is a list of steps, one at a time, each when the one before has been read:
`{say: id, by?, t}`, `{show: plaque|book|scroll, at: id or x, y, by, t}`, `{log}`, `{fact: id, from, t}`, `{gift}`, `{come: person}`, `{leave: id}`, `{fight: [{kind, name, x, y, heroes?, level?}]}`, `{choice: id, q, opts: [{id, label, for?, knows?}]}`, `{mark: id}`, `{pay: 'all' or copper from each, to?}`, `{end: id, title, t}`. `for` (lawful, chaotic, good, evil): a bot of that alignment is three times as likely to say it.

MD-278:
- An answer with `knows` is there only for a party that knows it; nobody is told that there was another. One answer left: no question. One answer at least must always be open.
- A foe with `heroes` or `level` stands there only for that many heroes, or from that level on. One at least always does.
- A foe with a `name` of its own has the stat block of its `kind` (MD-285): `g.saga.as` = {name: kind}, sent as the fight begins, read through `src/table/kinds.js`. On one map a name stands for one kind.
- A `mark` is remembered on the DM's device, for all later maps, and never sent.
- `end`: the campaign is over (`g.saga.end`). No fact and no place comes any more, and the game goes on.
- A campaign's place with `first: true` is where a game with that campaign begins.

Not yet: walking people, doors, light, a hero who falls.

## Never stuck
- After 2 quiet rounds the first `main` beat still to come begins by itself, whoever was not talked to.
- The party does not walk on while a `main` beat can still come; after 10 quiet rounds it may, whatever is left.
- Every set of answers and facts was walked through by `nextBeat` alone for the maps that ship: none is stuck, every end can be reached.
- A party that runs from the fight leaves as always. The place is one of the world's, so it can come back, and the story goes on where it was.

## The choice
`g.saga.choice`, one voice for each character who is up. A majority decides as soon as nobody can change it. A tie in Full auto goes to whoever watches, for ten seconds, then to a coin, like the vote to flee (MD-211). All play waits meanwhile (`waits`, decide.js).

## What is sent
Only what has happened: `g/saga` (a fact, a gift, a question, what was decided) and `g/pick`. The map's beats, answers' leanings and facts to come stay in `md.table.saga.<room>` on the DM's device and go to the next DM by whisper.

## Packs
`<id>.mdpack`: a mark, a header anybody can read (id, title, teaser, by, version), and the rest scrambled (`src/map/campaignpack.js`). It keeps people from reading the plot by accident; it is no lock. `node scripts/packs/campaign-pack.mjs <campaign folder>` checks a campaign and writes its pack and the list into `src/campaigns/`. No pack there, and the game is the same without.

To try one: menu, Story, Stories to come, "Story maps (a first try)".
