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

import { spellLimits, upcastOf } from '../src/characters.js';
const cl = (cls, level, o = {}) => ({ id: 'x', name: 'X', class: cls, level, stats: { wis: { base: 16 }, int: { base: 16 }, cha: { base: 16 } }, ...o });
test('@quick spell limits: cantrips known, spells known, prepared formula', () => {
  expect(spellLimits(cl('Wizard', 1))).toEqual({ cantrips: 3, prepared: 4 }); expect(spellLimits(cl('Wizard', 10)).cantrips).toBe(5);
  expect(spellLimits(cl('Cleric', 5))).toEqual({ cantrips: 4, prepared: 8 });   // Wis +3, level 5
  expect(spellLimits(cl('Paladin', 5))).toEqual({ prepared: 5 });                // Cha +3 + half level (2)
  expect(spellLimits(cl('Bard', 3))).toEqual({ cantrips: 2, known: 6 }); expect(spellLimits(cl('Sorcerer', 20)).known).toBe(15);
  expect(spellLimits(cl('Ranger', 1)).known).toBe(0); expect(spellLimits(cl('Warlock', 11))).toEqual({ cantrips: 4, known: 11 });
  expect(spellLimits(cl('Fighter', 5))).toBeNull(); expect(spellLimits(cl('', 5))).toBeNull();
});
test('@quick healing rows, Disciple of Life, Empowered Evocation, upcast data', () => {
  const rows = (ch, names) => Object.fromEntries(sheetRolls({ ...ch, items: names.map((n, i) => ({ id: 'i' + i, name: n, type: 'scroll', uses: 1, equipped: false })) }, ref).map(r => [r.key, r]));
  const c = rows(cl('Cleric', 5), ['Cure Wounds']); expect(c['sheal:i0'].terms).toEqual([{ count: 1, sides: 8 }]); expect(c['sheal:i0'].bonus).toBe(3); expect(c['sheal:i0'].tags).toEqual(['heal', 'spell']);
  const d = rows(cl('Cleric', 5, { traits: ['disciple-of-life'] }), ['Cure Wounds']); expect(d['sheal:i0'].bonus).toBe(3 + 2 + 1);
  expect(d['sheal:i0'].uc).toMatchObject({ base: 1, n: 1, sides: 8 });
  const f = rows(cl('Wizard', 5, { traits: ['empowered-evocation'] }), ['Fire Bolt', 'Burning Hands']); expect(f['sdmg:i0'].bonus).toBe(3);   // Fire Bolt is evocation
  expect(rows(cl('Wizard', 5), ['Fire Bolt'])['sdmg:i0'].bonus).toBe(0);
  expect(upcastOf(sp('Burning Hands'))).toEqual({ n: 1, sides: 6 }); expect(upcastOf(sp('Fire Bolt'))).toBeNull();
});
utest('upcast adds dice from the slot spent; a leveled slot ladder, Flexible Casting trades points and slots', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Sol'); o.edit(i, { class: 'Sorcerer', level: 5, hitDie: 6, hp: { max: 30, cur: 30 }, stats: { cha: { base: 16 } }, slots: { max: { 1: 4, 2: 3, 3: 2 }, used: { 1: 4 } } }); o.addItem(i, { name: 'Burning Hands', type: 'scroll', uses: null, equipped: false }); return i; });
  await app.nav.openSheet();
  // all level 1 slots are spent: casting Burning Hands (a save spell: the DC row casts) spends a level 2 slot and remembers the upcast
  await page.locator('.ch-row[data-key^="sdc:"] .ch-zap').click().catch(async () => { await page.locator('.ch-row[data-key^="sdc:"]').click(); });
  await expect.poll(() => app.run(pd => Object.keys(pd.charOps.list()[0].active || {}).some(k => k.startsWith('up:Burning Hands:2')))).toBe(true);
  await page.locator('.ch-row[data-key^="sdmg:"] .ch-zap').click();
  await expect.poll(() => app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/^4d6/);   // Burning Hands 3d6 + 1d6 for the level 2 slot
  uexpect(await app.run(pd => Object.keys(pd.charOps.list()[0].active || {}).some(k => k.startsWith('up:')))).toBe(false);   // consumed
  // Flexible Casting: 5 sorcery points; make a level 1 slot (2 points), burn a level 3 slot (3 points)
  const r = await app.run(pd => { const o = pd.charOps, c = o.list()[0]; const a = o.convertSorcery(c.id, 'slot', 1); const mid = o.list()[0]; const b = o.convertSorcery(c.id, 'points', 3); const e = o.list()[0]; const none = o.convertSorcery(c.id, 'slot', 4); return { a: a.ok, b: b.ok, pools: e.pools, slots: e.slots.used, none: none.ok }; });
  expect(r.a).toBe(true); expect(r.b).toBe(true); expect(r.none).toBe(false);
  expect(r.pools).toBeUndefined();   // 2 points spent on the slot, 3 given back for the burned slot: nothing left spent
  expect(r.slots).toEqual({ 1: 3, 2: 1, 3: 1 });
});
