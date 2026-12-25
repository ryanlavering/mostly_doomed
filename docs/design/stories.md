# Stories (MD-33)

Owner, 2026-12-23: "we can start to build fuller campaigns and storylines that involve randomly encountered NPCs, left notes, etc. to tell the story to the players."

## What it is
A **story** is three or four clues and a villain at the end. A clue lies in the places the party comes through anyway: a letter to read, or a person to talk to. When all have been found, the next fitting place holds the villain, who is a boss (MD-60). Then the next story begins.

A clue is a room feature (MD-24): id `f0`, DC 5, the text in `hides`. So walking up, looking, bots, sight, and "hidden until found" work as for any other. Nothing about a clue is sent before it is found. No feature on the table (house rule `feats` off) means no story.

## Data
- `src/map/stories.js`, pure: the templates (`STORIES`), `makeStory(rng, had)`, `cleanStory`, `clueAt`.
- **Only on the DM's device**, `md.table.story.<room>`: the plan (every clue, the villain, the end), how many scenes since the last clue, which token is the villain. It goes to the next DM with the map.
- **Public**, `g.story = {list: [{id, title, of, notes: [{how, from, at, text}], foe?, end?}]}`, the last six stories. How far the story is, is the number of notes there: going back in time takes the story back too.
- One op, `g/story`, from the DM only (`src/table/story.js`): a note, the villain seen, the end, or clear.

## Pace
The first clue is in the first new scene. After a clue: the next one in the next scene one time in two, else in the one after. A clue nobody found is laid out again in the next scene. When all are found, a place that fits (`lair`) is taken when a way can lead there; after two scenes without one the villain comes wherever the party is. No stop (MD-32) in between. A villain who gets away, or from whom the party runs, comes back.

## Screen
"Journal" in the menu, for everybody: the story so far, older stories folded. The DM has a closed fold with the next clue, "Tell the party now" and "Another story". At a Just me table it stays closed, so nobody has the end spoiled by accident.

After the first clue, one on paper in three is not in the room but on the strongest enemy: whoever searches its body finds it. After a story that ended well, somebody the party talked to in it waits at the next stop, says thanks and hands over a small prize.

House rule `story`: on (default) or off.

## Later
A story of one's own (written on the device, like a monster).
