# Monster packs

You can also make monsters in the game, without a file: start screen, About, "Your monsters" (or "Make your own" in the map editor's "New monster" list). They are kept as a pack with the id `my-monsters`, which can be saved to a file; adding such a file adds its monsters to yours.

A pack is a JSON file. Add it on the start screen: About, "Add a monster pack". Its monsters turn up in new scenes (by challenge rating and type) and in the map editor. The file stays on that device; only the DM's device needs it.

```json
{
  "format": "pretty-dice-pack",
  "version": 1,
  "id": "my-marsh",
  "name": "My marsh",
  "license": { "name": "My own work" },
  "monsters": [
    {
      "name": "Bog Lurker", "size": "Medium", "type": "monstrosity",
      "ac": 13, "hp": 22, "hpDice": "4d8+4", "speed": "30 ft., swim 30 ft.",
      "abilities": { "str": 14, "dex": 12, "con": 12, "int": 3, "wis": 12, "cha": 5 },
      "initMod": 1, "cr": "1/2", "xp": 100, "passive": 11,
      "attacks": [{ "name": "Bite", "kind": "melee weapon", "toHit": 4, "damage": "1d8+2", "type": "piercing", "reach": 5 }]
    }
  ]
}
```

- Needed: `format`, `version`, `id`, `name`, `license.name`; for a monster `name`, `ac`, `hp`. Without `cr` it is never picked for a random scene; without `attacks` it cannot hit.
- A name the built-in rules have already keeps the built-in monster.
- The same `id` again replaces the pack. At most 2000 monsters and 3 MB for all packs together.
- Optional for a monster: `resist`, `immune`, `vulnerable` (lists of damage types), `tactics`, `traits` (text for the DM), `random` (`false`: never picked for a random scene); for an attack `range`, `long`, `plus`, `rider`, `save`. The full list is `cleanMonster` in `src/packs.js`; `packs/srd-5.1.pack.json` and `src/pack-srd51.js` show it in use.
