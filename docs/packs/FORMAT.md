# Pretty Dice data packs

A pack is one JSON file of reference data (monsters, conditions, spells, weapons, armor, gear, magic items), with the licence its content is under. Import it from the tracker: **+ Initiative → Packs → Import pack file…**. Imported packs stay in this browser (localStorage `prettydice.packs`, about 3 MB total); they are never written into a bag file.

## Shipped pack

`packs/srd-5.1.pack.json` is the D&D System Reference Document 5.1 (Wizards of the Coast, CC-BY-4.0, commercial use allowed with attribution). It is compiled into the app (`src/pack-srd51.js`) and shows its attribution in the Packs panel. Rebuild: `python3 scripts/packs/make-srd51-pack.py <srd51.txt> packs/srd-5.1.pack.json` then `node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51`. `scripts/packs/pdf-to-text.mjs` turns the official PDF into the text (needs `npm i pdfjs-dist`, not a project dependency).

## Make your own

Keep content you do not have a licence to redistribute (for example other rulebooks you own) in your own pack file and import it on your device only. Put such files in `packs-local/` (git-ignored). Do not publish them. Set `"redistributable": false` (the default) so the app says the pack stays on this device.

```json
{
  "format": "pretty-dice-pack", "version": 1,
  "id": "my-pack", "name": "My pack",
  "license": { "name": "Home brew", "url": "", "attribution": "", "redistributable": false },
  "monsters": [ { "name": "Gribble", "ac": 12, "hp": 9, "hpDice": "2d8", "initMod": 1, "cr": "1/2", "xp": 100, "size": "Small", "type": "humanoid", "alignment": "neutral", "speed": "30 ft.", "abilities": {"str":8,"dex":12,"con":10,"int":8,"wis":9,"cha":8}, "attacks": [ { "name": "Stab", "kind": "Melee Weapon Attack", "toHit": 3, "damage": "1d4+1", "type": "piercing" } ] } ],
  "conditions": [ { "name": "Dizzy", "rules": ["Disadvantage on attack rolls."] } ],
  "spells": [ { "name": "Zap", "level": 1, "school": "evocation", "castingTime": "1 action", "range": "60 feet", "components": "V, S", "duration": "Instantaneous", "text": "...", "higher": "...", "classes": ["Wizard"], "ritual": false, "concentration": false } ],
  "weapons": [ { "name": "Club", "category": "simple melee", "cost": "1 sp", "weight": "2 lb.", "damage": "1d4", "damageType": "bludgeoning", "properties": "Light" } ],
  "armor": [ { "name": "Leather", "category": "light", "cost": "10 gp", "ac": "11 + Dex modifier", "strength": "", "stealth": "", "weight": "10 lb." } ],
  "gear": [ { "name": "Rope, hempen (50 feet)", "cost": "1 gp", "weight": "10 lb." } ],
  "magicItems": [ { "name": "Ring of Zap", "type": "Ring", "rarity": "rare", "attunement": true, "text": "..." } ]
}
```

Rules: `format` and `version` must match; a pack needs `id`, `name` and `license.name`; every section is optional but at least one must be present. Cost is free text such as `"15 gp"` (the app does not compute with it yet). Monster `ac` 0–40 and `hp` 1–9999 are required; `hpDice` and attack `damage` must look like `2d6+1`. Unknown fields are dropped, text is length-bounded, nothing in a pack is executed. Entries that fail validation are skipped and counted in the import message.

## Converting a spreadsheet

Export a CSV with one row per entry, then script it into the JSON above (any language). Example for gear: columns `name,cost,weight` become `{ "name": ..., "cost": ..., "weight": ... }` entries under `"gear"`.

## Attribution

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

## Version 2: rules sections (v5.0 slice 6)

`"version": 2` packs may also carry `classes`, `subclasses`, `species`, `backgrounds`, `feats` and `features` (lists of plain JSON records, each with an `id`; shape in docs/design/v5-roll-features.md section 4). Version 1 packs load unchanged and ignore these sections.
The SRD 5.1 v2 data is extracted from the official PDF text by `scripts/packs/make-srd51-v2.py` (usage in its header) and checked by `scripts/packs/check-srd51-v2.mjs` against the hand-typed tables in `characters.js`. `scripts/packs/merge-v2.mjs` merges the result into the bundled `packs/srd-5.1.pack.json` (now version 2), and `build-pack-module.mjs` regenerates `src/pack-srd51.js`. `tests/packs-v2.spec.mjs` checks the bundled pack against the hand-typed tables.

## SRD 5.1 monsters: what is in the pack (PD-369)

The bundled pack has every monster stat block of the SRD 5.1 PDF (318) except one:

- **Avatar of Death** (Deck of Many Things text) is left out. Its hit points are "half the hit point maximum of its summoner", not a number, and a pack monster needs a number. A DM adds it by hand with the summoner's half hit points.
- **Giant Fly** (the figurine text) is in, but the SRD gives it no Challenge line, so it has no `cr` or `xp`.

Pack records are mended with `scripts/packs/add-missing-monsters.py` (add records the pack lacks, repair names the PDF text layer split such as "Awake ned Tree"); it leaves every other record alone. Known limits, left as they were on purpose (the card only adds records): Imp, Quasit, Wererat, Wereboar and Weretiger have a `type` cut at the comma inside the brackets and an `alignment` that starts with the rest of it; about 30 older records have attack lists that differ from a fresh parse of the PDF text (some picked up attacks from a neighbouring stat block that was missing at the time, for example Assassin, Merfolk and the Adult Black and Copper dragons). The parser now reads these correctly, so a full regeneration would fix them, with a diff to review.

## Attack details (PD-420)

An attack may also carry `reach` (feet, when it is not 5), `range` and `long` (feet), `plus` (`[{damage, type}]`, extra damage), `rider` (the rest of the text, up to 400 characters) and `save` (`{ability, dc, damage, type, half}`). For the SRD pack they come from `scripts/packs/add-attack-details.py`, which prints the attacks it could not match. All are optional.

A monster may carry `areas`, its area actions with a save (MD-150): `[{name, shape: "cone" or "line", size, w, save, dc, damage, type, half, cond, again, back, pool}]`. `size` and `w` (a line's width) are in feet; `half` means half damage on a success; `cond` is a condition a failed save brings, and `again` a new save each turn; `back` is the lowest d6 roll that recharges it; areas with the same `pool` share one use. For the SRD pack they come from `scripts/packs/add-areas.mjs`.
