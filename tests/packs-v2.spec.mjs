// v5.0 slice 6: pack format version 2 (rules sections) and the SRD extraction check.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { normalizePack } from '../src/packs.js';
import { CLASS_RULES, slotMax, profOf } from '../src/characters.js';

const mini = (o = {}) => ({ format: 'pretty-dice-pack', version: 2, id: 'mini', name: 'Mini', license: { name: 'Test' }, classes: [{ id: 'fighter', name: 'Fighter', hitDie: 10, table: [{ level: 1, features: ['second-wind'] }] }], features: [{ id: 'second-wind', name: 'Second Wind', text: 'x'.repeat(9000) }], ...o });

test('@quick a version 2 pack keeps its rules sections, bounded and cloned; version 1 and unknown versions behave', () => {
  const r = normalizePack(mini()); expect(r.error).toBeUndefined(); expect(r.pack.version).toBe(2);
  expect(r.pack.classes[0].table[0].features).toEqual(['second-wind']); expect(r.pack.features[0].text.length).toBe(8000);
  const bad = normalizePack(mini({ species: [{ name: 'no id' }, { id: 'elf', name: 'Elf' }] })); expect(bad.pack.species.length).toBe(1); expect(bad.dropped.join()).toMatch(/species entry without an id/);
  expect(normalizePack(mini({ version: 3 })).error).toMatch(/Unsupported pack version 3/);
  const v1 = normalizePack({ ...mini({ version: 1 }), conditions: [{ name: 'Prone', text: 'down' }] }); expect(v1.pack.version).toBe(1); expect(v1.pack.classes).toBeUndefined();   // version 1 ignores rules sections
  expect(normalizePack(mini({ classes: undefined, features: undefined })).error).toMatch(/no monsters/);
});

test('@quick the bundled SRD 5.1 pack carries the v2 rules sections and agrees with the hand-typed class tables', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url), 'utf8'));
  expect(PACK_SRD51.version).toBe(2); expect(PACK_SRD51.classes.length).toBe(12); expect(PACK_SRD51.monsters.length).toBeGreaterThan(300); expect(normalizePack(pack).error).toBeUndefined();
  expect(pack.classes.length).toBe(12); expect(pack.species.length).toBe(9);
  const have = new Set(pack.features.map(f => f.id));
  for (const c of pack.classes) {
    expect(c.hitDie, c.name).toBe(CLASS_RULES[c.name].die); expect([...c.saves].sort(), c.name).toEqual([...CLASS_RULES[c.name].saves].sort()); expect(c.table.length).toBe(20);
    for (const row of c.table) {
      expect(row.prof, `${c.name} ${row.level}`).toBe(profOf({ level: row.level }));
      if (c.casting && c.casting.kind !== 'pact') { const mx = slotMax({ class: c.name, level: row.level }); for (let i = 0; i < 9; i++) expect(row.slots[i] || 0, `${c.name} ${row.level} slot ${i + 1}`).toBe(mx[i]); }
      for (const f of row.features) if (!/-feature$|improvements?$/.test(f) && f !== 'ability-score-improvement') expect(have.has(f), `${c.name} ${row.level}: ${f} has text`).toBe(true);
    }
  }
  const wiz = pack.classes.find(c => c.id === 'wizard').table; expect(wiz[0].features).toContain('arcane-recovery'); expect(wiz[19].features).toContain('signature-spells');
  const bar = pack.classes.find(c => c.id === 'barbarian').table; expect(bar[16].cols).toEqual({ rages: '6', rageDamage: '+4' }); expect(bar[19].cols.rages).toBe('Unlimited');
  const mon = pack.classes.find(c => c.id === 'monk').table; expect(mon[4].cols).toEqual({ martialArts: '1d6', ki: '5', unarmoredMovement: '+10 ft.' });
  expect(pack.species.find(s => s.id === 'dwarf')).toMatchObject({ asi: { con: 2 }, speed: 25, size: 'Medium' });
});
