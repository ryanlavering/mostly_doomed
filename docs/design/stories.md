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
The first clue is in the first new scene. After a clue: the next one in the next scene one time in two, else in the one after. A clue nobody found is laid out again in the next scene. When all are found, a place that fits (`lair`) is taken when a way can lead there; after two scenes without one the villain comes wherever the party is. No stop (MD-32) in between. A villain who gets away, or from whom the party runs, comes back. There is one scene without the villain in between (MD-71), so that a beaten party can get its breath back.

## Screen
"Journal" in the menu, for everybody: the story so far, older stories folded. The DM has a closed fold with the next clue, "Tell the party now" and "Another story". At a Just me table it stays closed, so nobody has the end spoiled by accident.

After the first clue, one on paper in three is not in the room but on the strongest enemy: whoever searches its body finds it. After a story that ended well, somebody the party talked to in it waits at the next stop, says thanks and hands over a small prize.

House rule `story`: on (default) or off.

## Your own story (MD-63, built)
- A screen "Your stories" (`src/game/storybox.js`; what it shares with "Your monsters" is `src/game/boxui.js`): list, form, draft that outlives a reload, copy, delete with Undo, save to and add from a file. Opened from the About screen and from the Journal's DM fold (host member `yourStories`).
- The form, top to bottom: title (60); three or four clues, each "a letter" (what lies there 40, what anybody sees 140, what it says 160) or "a person" (who it is 20, what anybody sees 140 or empty, what they say 160); the villain's name (40); where it can be found (places as chips, none = anywhere); the end (160); thanks (160, may be empty: nobody says it); "Only when I pick it". "Start from one of ours" copies a built-in one, the first way of each clue.
- Kept in `mostlydoomed.stories` as templates, checked on reading (`src/map/ownstories.js`); a clue has one way of telling, or more when a file has them (the form shows each). A bad one is left out and never reaches the draw.
- `makeStory` gets them as a second list. They join the draw unless "Only when I pick it", at every table, as own monsters do.
- In the DM fold a picker: Any, then own ones, then ours. The fold is there with no story going too ("Start a story").
- A story in play is a copy: changing or deleting the template does not touch it. What is said in thanks is kept on the DM's device by story id (`owe`) and goes to the next DM with the rest.
