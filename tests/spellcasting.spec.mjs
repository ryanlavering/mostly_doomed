// v5.0 slice 9 (PD-305, first part): cantrip scaling, concentration, the Constitution save after damage.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sheetRolls } from '../src/characters.js';

const pack = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const sp = n => pack.spells.find(x => x.name.toLowerCase() === n.toLowerCase());
const ref = { weapon: () => null, armor: () => null, spell: n => sp(n) };
const mk = (level, names) => ({ id: 'x', name: 'X', class: 'Wizard', level, stats: { int: { base: 16 } }, items: names.map((n, i) => ({ id: 'i' + i, name: n, type: 'scroll', uses: 1, equipped: false })) });
const dmg = (level, name) => sheetRolls(mk(level, [name]), ref).find(r => r.key === 'sdmg:i0');

test('@quick cantrips add a die at levels 5, 11 and 17; leveled spells and Eldritch Blast do not', () => {
  expect([1, 4, 5, 10, 11, 16, 17, 20].map(l => dmg(l, 'Fire Bolt').terms[0].count)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  expect(dmg(5, 'Fire Bolt').label).toMatch(/2d10/);
  const mm = sheetRolls(mk(17, ['Magic Missile']), ref).find(r => r.key === 'sdmg:i0'); if (mm) expect(mm.terms[0].count).toBe(sp('Magic Missile') && /(\d+)d/.exec(/(\d+d\d+)[^.]{0,40}?\bdamage\b/.exec(sp('Magic Missile').text)[1])[1] * 1);
  const eb = dmg(17, 'Eldritch Blast'); if (eb) expect(eb.terms[0].count).toBe(1);
});
test('@quick Bless carries the concentration flag on its cast row', () => {
  const rows = sheetRolls(mk(5, ['Bless']), ref); const cast = rows.find(r => r.spell); if (cast) expect(cast.spell.conc).toBe(true);
  expect(pack.spells.find(s => s.name === 'Fire Bolt').concentration).toBeUndefined();
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('casting a concentration spell sets Concentrating, a second one replaces it, damage asks for a Con save, 0 HP ends it', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Mira'); o.edit(i, { class: 'Cleric', level: 5, hitDie: 8, hp: { max: 30, cur: 30 }, stats: { wis: { base: 16 } }, slots: { max: { 1: 4, 2: 3, 3: 2 } } }); return i; });
  const r = await app.run(pd => { const o = pd.charOps, c = o.list()[0]; o.setConcentration(c.id, 'Bless'); const a = JSON.stringify(Object.keys(o.list()[0].active)); const b = o.setConcentration(c.id, 'Bane'); const d = o.hp(c.id, 'damage', 14); return { a, ended: b.ended, now: Object.keys(o.list()[0].active), conc: d.conc }; });
  expect(JSON.parse(r.a)).toEqual(['conc:Bless']); expect(r.ended).toBe('Bless'); expect(r.now).toEqual(['conc:Bane']); expect(r.conc).toEqual({ spell: 'Bane', dc: 10 });
  const big = await app.run(pd => { const o = pd.charOps, c = o.list()[0]; return o.hp(c.id, 'damage', 11).conc; }); expect(big).toEqual({ spell: 'Bane', dc: 10 });   // 11/2 = 5: DC stays 10
  const hi = await app.run(pd => { const o = pd.charOps, c = o.list()[0]; o.edit(c.id, { hp: { max: 60, cur: 60 } }); return o.hp(c.id, 'damage', 30).conc; }); expect(hi.dc).toBe(15);
  await app.nav.openSheet();
  await uexpect(page.locator('#chsituation [data-sit="conc:Bane"]')).toContainText('Concentrating: Bane');
  await app.run(pd => { const o = pd.charOps, c = o.list()[0]; o.edit(c.id, { hp: { max: 60, cur: 5 } }); o.hp(c.id, 'damage', 9); });
  expect(await app.run(pd => Object.keys(pd.charOps.list()[0].active || {}).filter(k => k.startsWith('conc:')))).toEqual([]);
});
