# Hooks for the 5.1 table and map (PD-307)

All on `window.__pd`; plain data in and out. Code: `src/hooks.js` (pure) and the end of `src/main.js`.

| Hook | Call | Returns |
|---|---|---|
| H1 | `rollAttack(cid, attackKey)` | `{ok, key, total, detail, nat20, nat1, label}`; goes through the sheet roll (switches, features, crit arming, log). `{ok:false,error}` for an unknown attack |
| H2 | `attacksOf(cid)` | `[{key, label, bonus, ranged, reach, damageKey}]`; reach 5, or 10 with a reach weapon |
| H3 | `monsterInfo(name)`, `trackerRows()` | monster: `{size, speed (walk ft), speeds{}, ac, mods{}, attacks[{name, ranged, toHit, damage, reach}]}`; tracker: `{round, turn, rows[{name,total,kind,cid,hp,ac,dead,size,speed}]}` |
| H4 | event `pd:turn` on `window`, and `nextTurn()` | detail `{round, turn, name, cid}` |
| H5 | `rollSave(target, ability, {dc, adv, dis})` | target is a character id (sheet roll with every feature) or a monster name (d20 + ability modifier; pack has no save proficiencies). `{ok, total, die, pass}`; `pass` is null without a dc |

Monster reach is 5 ft until the monster schema carries it (an attack record with an integer `reach` is honoured). Tests: `tests/hooks.spec.mjs`.

## H6 applyDamage and H7 spellArea (5.1 request, 2026-12-16)
`window.__pd.applyDamage(items, {label})`: items `[{target, amount, type}]`, target `{cid}` (character) or `{row}` (tracker row by name or index). `amount` is final (caller halves for a passed save). Resistance, vulnerability and immunity are applied by `type` from `resistancesOf` in `src/hooks.js`: Rage (physical), Dwarf (poison), Tiefling (fire), plus `resist` / `vulnerable` / `immune` arrays on a row or sheet; pack monsters carry none yet. Each target takes the normal damage path (temp HP, death tally, concentration, down). One Undo toast restores every target's HP (death tally is not restored). Returns `{ok, results:[{target, ok, applied, why, hpAfter, downed, dead, concentrationCheck:{spell,dc}|null, error?}]}`; a bad target is an error entry and the rest still apply.

`window.__pd.spellArea(cid, spellName)`: `{shape: cone|line|sphere|cube, size (feet), save, dc, damage:{dice,type}}` read from the spell text at base level, or `null` (no such spell on the sheet, or no area). Until the sheet has a spell list, "on the sheet" means an item (scroll, wand) named for the spell, or a name in `c.spells`. DC is the caster's 8 + proficiency + casting modifier.
