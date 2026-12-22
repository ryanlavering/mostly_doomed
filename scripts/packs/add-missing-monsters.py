#!/usr/bin/env python3
"""PD-369: add the SRD 5.1 monsters the pack was missing, and mend names the text layer split ("Awake ned Tree" -> "Awakened Tree").
   Only adds records and fixes those names: every other monster record is left exactly as it is.
   Usage:  python3 scripts/packs/make-srd51-pack.py srd51.txt monsters.json --monsters-only
           python3 scripts/packs/add-missing-monsters.py monsters.json packs/srd-5.1.pack.json
           python3 scripts/packs/add-resistances.py srd51.txt packs/srd-5.1.pack.json       (gives the new records their resist/immune/vulnerable)
           node scripts/packs/build-pack-module.mjs packs/srd-5.1.pack.json src/pack-srd51.js PACK_SRD51
   (srd51.txt: see make-srd51-pack.py.)"""
import json, sys
NEW, PACK = sys.argv[1], sys.argv[2]
new = json.load(open(NEW, encoding='utf-8'))
pack = json.load(open(PACK, encoding='utf-8'))
flat = lambda n: n.replace(' ', '').lower()
byflat = {flat(m['name']): m['name'] for m in new}
mons = pack['monsters']
renamed, added = [], []
for m in mons:
    good = byflat.get(flat(m['name']))
    if good and good != m['name']: renamed.append((m['name'], good)); m['name'] = good
have = {flat(m['name']) for m in mons}
for m in new:
    if flat(m['name']) not in have: mons.append(m); added.append(m['name'])
mons.sort(key=lambda m: m['name'].lower())
json.dump(pack, open(PACK, 'w', encoding='utf-8'), indent=1, ensure_ascii=False); open(PACK, 'a').write('\n')
print('renamed', renamed); print('added', len(added), added)
