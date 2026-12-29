# Throwing your own dice (MD-16)

Owner, 2026-12-23 (approved mock-up: own-game-mockup/Dice-390.png and Mat-390.png); 2026-12-25: go for the page in Pretty Dice.

## Two halves

**Pretty Dice: a throw page**, `index.html?throw=1`, made to sit in another page of the same web address. Only the mat and the dice, in the look of the person's own bag; no panels, menus, title screens, tours, sounds before a touch. It **saves nothing**: whatever is thrown there leaves the person's settings, bag, log and history as they were.

It talks with the page around it by `postMessage`, both ways checked for the same origin and for the window it belongs to:

| From | Message | |
|---|---|---|
| mat | `{pd: 'ready', v: 1}` | loaded, can throw |
| game | `{pd: 'dice', id, dice: [20, 8, 8]}` | lay these out, waiting for a throw (1 to 12 dice of d4, d6, d8, d10, d12, d20, d100) |
| game | `{pd: 'throw', id}` | throw them now (the button); a flick on the mat does the same |
| mat | `{pd: 'thrown', id}` | they are rolling |
| mat | `{pd: 'landed', id, values: [12, 3, 7]}` | what each shows, in the order asked, once |
| mat | `{pd: 'again', id, n}` | n dice lean and are thrown once more, once per round (Pretty Dice 4.6.1); the game's 15 seconds begin anew, at most four times |
| game | `{pd: 'total', id, total: '17', sub: '12 + 5'}` | after `landed`: what the roll came to by the game's rules, to show on the mat; plain text, 16 and 60 characters at most |
| mat | `{pd: 'no', id, why}` | cannot: the game rolls in code |

Only faces, never sums: adding, keeping, crits, rerolls stay in the game's rules.

**The game**: menu → Dice, and on the start screen's New game nothing new. Three choices as in the mock-up; first round: "Rolled for you" (default) and "I throw mine"; "Everyone on the mat" when the first two are settled.

## In the game

- A person's own attack, damage, save, check and death save open the mat over the lower half, the map stays in view above. Head: "Thorn attacks Orc 1", "Battleaxe, +5 to hit". Buttons: Throw, Roll for me; back (‹ Map) takes the action back before anything was thrown; once the dice are rolling it cannot be taken back.
- The faces go into the existing roll as its random numbers, `(face - .5) / sides`, in the order it draws them. So hits, crits, log, badges and the signed table work as they are. What it draws beyond them (a halfling's second try) is thrown by code.
- After a hit the damage dice are laid out at once in the same mat: "a hit. Now throw 1d8+3".
- When the dice have landed, the line under the mat says what the roll came to, in the words of the log (MD-158): "Vex's greatsword hits Orc 1, rolled 17 to hit". `ask.means` in ownRoll, or sayRoll() where the rules settle it later (a hit, a save).
- Never a dead end: the mat not ready in 12 s, `no`, a number that is no face of that die, no landing in 15 s, the page put away, a pause, or the turn gone: rolled in code once, or not at all when the action is no longer allowed. One throw counts once.
- With "Rolled for you" nothing of Pretty Dice is loaded. The frame is kept between throws and dropped when the choice changes or the table is left.
- Bots roll in code. In Full auto a person who has taken over a hero throws for what they do with it (MD-151); saves, death saves and concentration are rolled in code there. A DM's rolls for monsters roll in code.
- Address: `/pretty_dice/` on the same web address; when it is not there (a copy of the game somewhere else), the choice says so and stays on "Rolled for you".

## Second round (MD-88, 2026-12-26)

- **Spell damage**: the spell is laid down first, then its dice are thrown. Put aside, or the mat gone, its card keeps the button "Roll 8d6 fire"; a spell is never lost. Everybody saved and no half damage: nothing is asked. More than 12 dice: rolled in code.
- **Healing spells**: thrown before the slot is spent; back takes the whole cast back.
- **Picking a lock**: the d20 thrown goes with the request (`n` of `g/dreq`), and the DM's device works out the rest.
- **Rows on the character sheet**: over the sheet, with "‹ Sheet" as the way back, for a character that is at the table.
- **Searching for secret doors stays rolled by the game**: seeing a 19 and "finds nothing" would tell that there is no door.
- Still rolled in code: potions, hit dice, initiative, class powers such as Second Wind, extra damage a hit brings from elsewhere, and level-up dice.
