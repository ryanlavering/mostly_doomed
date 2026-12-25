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

## Your own story (MD-63, not built yet)
- A screen "Your stories", made like "Your monsters" (`src/game/monsterbox.js`: list, form, draft that outlives a reload, copy, delete with Undo, save to and add from a file). Opened from the About screen and from the Journal's DM fold.
- The form, top to bottom: title; three or four clues, each "a letter" or "a person" with what lies there or who it is, what anybody sees, and what it says; the villain's name; where it can be found (places as chips, none = anywhere); the end; what somebody says in thanks (may be empty). Counters for the lengths `cleanStory` allows. "Start from one of ours" copies a built-in one.
- Kept in `mostlydoomed.stories` as a list of templates, checked on reading; a clue has one variant, or more when a file has them. `makeStory` gets them as a second list, so drawing and playing do not change.
- In the DM fold "Another story" gets a picker: Any, then own ones, then ours. At a Just me table own ones join the draw unless "Only when I pick it" is ticked, as for monsters.
- A story in play is a copy: changing the template later does not touch it.
