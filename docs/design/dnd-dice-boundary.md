# The D&D layer and the dice app: where the line is (PD-355, step 1)

Status: the line is drawn in code, not moved. No behaviour changed. Written for the owner deciding on a later split.

## What exists now

- D&D layer: `src/table/*` (17 files) and `src/map/*` (12 files). Dice app: everything else in `src/`.
- Forward doorway: `src/table/host.js` exports `host()` (= `window.__pd`) and `HOST_MEMBERS`, 24 named members each with a group and a comment. All table and map code reaches the dice app only through it.
- Imports out of the D&D layer, allowlisted in `tests/table-boundary.spec.mjs`: `src/characters.js` (skillBonus, passivePerception, speedOf), `src/armor.js` (acOf), and `lib/game_table/` (the shared table library, already its own subtree).
- Reverse direction: only `index.html`, which lazy-imports `src/table/tablepane.js` when the Party button is pressed. `main.js` imports nothing from table or map. `src/hooks.js` (pure rules helpers) is imported by `main.js` and builds nothing for the table directly; `main.js` builds `window.__pd` (about line 3346, then `__pd.x = ...` lines to about 3450; `window.__dice` is the old alias).
- Table-owned test hooks, not part of `__pd`: `window.__pdTable`, `__pdMapNote`, `__pdBgDb`.
- `tests/table-boundary.spec.mjs` (pure node) fails on: a direct `__pd`, an import outside the allowlist, a member used but not declared, a member declared but unused.

## Interface (call sites counted in table and map code)

| Member | Does | Group | Sites |
|---|---|---|---|
| bag | live bag: characters, tracker `init`, maps | storage | 34 |
| save | persist the bag | storage | 8 |
| savedMaps / saveMap / deleteMap | maps stored in the bag | storage | 4 / 1 / 1 |
| charOps | character store ops (list, hp) | characters | 5 |
| newCharacter / randomCharacter / setPublic | creator round trip, quick random PC, share flag | characters | 2 / 2 / 1 |
| healChar | heal a PC through character ops | characters | 2 |
| dropUndo | drop the sheet roll Undo | dice | 2 |
| renderLog | redraw log and tracker | dice | 4 |
| rollAttack | attack or damage through the roll pipeline | dice | 2 |
| rollSave | saving throw vs DC | rules | 3 |
| attacksOf | a PC's attacks | rules | 1 |
| monsterInfo / monsterPool | monster stats, pack monsters | rules | 3 / 2 |
| nextTurn | step the initiative tracker | rules | 2 |
| healFor / castHeal / castWord | heal source, Cure Wounds, Healing Word | rules | 2 / 2 / 3 |
| hasPotion / drinkPotion / giveAwayPotion | healing potion | rules | 2 / 2 / 2 |

Members by group: storage 5, characters 5, dice 3, rules 11 (24 total).

## Truly dice, versus D&D that lives in the dice app

Truly dice: `rollAttack` (the roll pipeline with switches, crit arming, log), `renderLog`, `dropUndo`. Only these three need the dice engine. Everything in `rollAttack` that the table wants is "roll this and tell me the total".

Dice app today, but D&D in nature: all of `rules` (monster packs, spell slots, potions, saves, tracker `nextTurn`), `attacksOf`, and the characters group (the character store and creator are 5e sheets). `bag` and `save` are the dice bag, but the table uses `bag` mostly to reach `bag.characters`, `bag.init` and `bag.maps`, which are D&D data stored in a dice container. If characters and the tracker had their own store, `bag` would shrink to little.

## What a real split would need

1. Move rules and characters out of `main.js` closures into pure modules (`hooks.js` is the start; `healFor`, `castHeal`, potions, `rollSave`, `applyDamage`, `spellArea` are still inline in `main.js`). Then the D&D package imports them and the dice app only calls them.
2. Replace `bag` and `save` with a small store interface (characters, tracker, maps) that the dice bag implements, so the table stops mutating `bag.init.rows` in place (34 sites, mostly botrun and encpane).
3. Reduce the dice doorway to one function, `roll(request) -> result`, that `rollAttack` and `rollSave` both use.
4. Decide where `characters.js` and `armor.js` live (the two allowlisted imports); the table needs only three small functions from them.
5. Lift `host()` to dependency injection: pass the host in at `toggleTable()` instead of reading a global. Callers already mostly receive `pd` as a parameter.
6. Move `index.html`'s lazy import and the `pd:turn` event wiring behind a documented entry point.

## Left undone

- `pd` is still passed as a parameter through botrun, attack, exam, encpane; those are routed through `host()` at their origin but not typed per module.
- `window.__pdTable`, `__pdMapNote`, `__pdBgDb` stay as globals (tests use them).
- The spec detects members used as `pd.x`, `pd().x`, `host().x`. Destructuring (`const {bag} = pd`) or aliasing under another name is not detected; there is none today.
- `main.js` itself is unchanged: the `__pd` object is still one big literal plus assignments, not generated from `HOST_MEMBERS`. A test that every declared member exists on a booted `__pd` would be a good follow-up.
- Cross-layer data shapes (bag.init rows, saved map records) are not yet documented as schemas.
