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
