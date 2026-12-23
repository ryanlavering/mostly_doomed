# The table game as its own game (PD-474)

Owner, 2026-12-23: "we need to make this its own game with pretty dice as an optional tie-in. For one thing, we don't ever go to the playmat to roll in the auto game." Go given the same day: "Yes, go ahead and start separation."

Steps, each leaving everything working:

1. **Its own page** in this repository, without the 3D code. (this document)
2. Characters, sheet, rules and storage become a shared part that both pages use, with nothing of it left in `src/main.js`.
3. Dice: rolled in code with the die badge; "Roll on the mat" is an option that loads Pretty Dice.
4. Its own name and repository.

## Step 1: `play.html`

`play.html` at the root of the repository, booted by `src/game/boot.js`. The working title on screen is "Table" until the owner has a name; the name lives in one constant. `index.html` and its Table button stay as they are: nobody loses a way in during step 1.

### What the page is

- A start screen, phone first: Just me, New table, Join a table, My characters. Then the same table as today, filling the page: no Close button, no dock at the side, no playmat behind it.
- My characters and every "open the sheet" lead to one full-screen panel with the character list, sheet, creator and level-up from `src/charui.js`, and a "Back to the table" (or "Back") button that is always in view.
- Never loaded: `three`, `cannon-es`, `src/main.js`, dice sounds, the story and game engines. A test watches the requests.

### How it is built

`src/game/host-lite.js` builds the object that `host()` returns (`window.__pd`) and must provide every member in `HOST_MEMBERS`. The table and map code is not changed to know which page it is on, apart from what is listed under "Table changes".

Code that both pages need is **moved** out of `src/main.js` into modules, never copied. `main.js` imports it back and behaves exactly as before:

| Module | Holds | From main.js |
|---|---|---|
| `src/notation.js` | parse and format a roll, draw a term, keep, reroll, the text of an item | `parseNotation`, `fmtNotation`, `drawTerm`, `keepSum`, `keepLine`, group rolls |
| `src/sheetroll.js` | one row of a sheet rolled in code: slots, upcast, critical, traits, notes, the log entry; cast from the list | the quick path of `sheetRoll`, `castFromList`, `spendInnate`, `armCrit`, `deathFromEntry` |
| `src/tracker.js` | the initiative tracker's operations | `initOps`, `rowChar`, `rowHpOf` |
| `src/packref.js` | the loaded packs and look-ups by name | `packRef`, `allPacks`, `monsterByName` |
| `src/hostapi.js` | the host members about characters, rules and saved maps | the `window.__pd.*` block at the end of the file |

Each takes what it needs as arguments (`getBag`, `save`, `rng`, `chars`, callbacks for what is drawn), as `mountCharacters` does. If a function mixes rules and drawing, the rules move and the drawing stays behind a callback.

### The dice members, on this page

- `rollAttack`: the quick path. Same log entry as today, so the table publishes the same roll.
- `throwAttack`: the same, as a resolved promise. `throwDice`: `{ok: false}`; the caller already rolls in code.
- Rolls tapped on the sheet: always in code. `rollDie` and `rollNotation` (level-up hit die, ability scores): in code, the result goes to the callback.
- `dropUndo`, `renderLog`: the undo note is dropped; there is no log panel here, the table has its own.

### One bag, two pages

Both pages have the same address, so they read and write the same saved bag. Whichever page saves last wins, so an old copy in one page would undo what the other did. Rules:

- `play.html` writes only its own part of the bag: characters, tracker, saved maps, log. It reads the stored bag, replaces those parts, writes it back. Designs, sets and games are never touched by this page.
- Either page re-reads the bag when the other one saved (`storage` event) and when it is shown again from the browser's back cache (`pageshow` with `persisted`). While somebody is typing on the sheet it waits until they are done.
- One table per device: the table session is stored too. If the other page has the table open, this page says so and offers "Use the table here", which makes the other one let go. A `BroadcastChannel` carries it.
- The published previews keep a separate storage name per version through a script put into `index.html` by `scripts/build-pages.sh`. `play.html` needs the same script and build stamp, or it would open another bag.

### Table changes

- `toggleTable` gets a sibling that mounts the table in a given element as the whole page. Everything the drawer adds (start menu, LAN address, timers) is shared, not copied.
- Invites from `play.html` lead to `play.html`; they use the page's own path already.
- `leftFor` and the sheet links go to the characters panel of the page they are on.

### Not in step 1

No new look, no name, no removal from Pretty Dice, no move of files between folders, no new repository, no roll on the mat from this page.

### Done when

- All of a solo adventure can be played on `play.html` at 390 px: make or roll characters, roll the scene, fight, loot, rest, level up, leave, come back after a reload.
- Two devices play together with one on `play.html` and the other in Pretty Dice.
- A character changed on one page is there on the other, and a design or set made in Pretty Dice survives a session on `play.html`.
- The tests that exist pass unchanged (the moves out of `main.js` are proven by them), and the seeded rolls give the same numbers as before.
