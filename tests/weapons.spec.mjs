// v5.0 slice 5 (PD-301): weapon training, ability choice, magic bonus, versatile and off-hand rows, unarmed strike, fighting styles.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sheetRolls } from '../src/characters.js';
import { trainedWith, martialDie } from '../src/weapons.js';
import { acOf } from '../src/armor.js';
import { resolveRoll } from '../src/traits.js';
import { traitFits, TRAITS } from '../src/traits.js';
import { FEATURES, validateFeature } from '../src/effects.js';

const pack = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const find = (list, n) => list.find(x => x.name.toLowerCase() === String(n).toLowerCase().replace(/\s*\+\d$/, '')) || null;
const ref = { weapon: n => find(pack.weapons, n), armor: n => find(pack.armor, n), spell: () => null };
const mk = (o = {}, items = []) => ({ id: 'x', name: 'X', level: 5, class: 'Fighter', stats: { str: { base: 16 }, dex: { base: 14 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: items.map((n, i) => ({ id: 'i' + i, name: n, type: /bow|crossbow/i.test(n) ? 'ranged' : /shield/i.test(n) ? 'shield' : /mail|plate|leather|splint|breastplate/i.test(n) ? 'armor' : 'melee', equipped: true })), ...o });
const rows = (ch) => Object.fromEntries(sheetRolls(ch, ref).map(r => [r.key, r]));

test('@quick every style feature validates and fits only its classes', () => {
  for (const f of Object.values(FEATURES)) expect(validateFeature(f), f.id).toBeNull();
  expect(traitFits(TRAITS['style-archery'], mk({ class: 'Ranger' }))).toBe(true); expect(traitFits(TRAITS['style-archery'], mk({ class: 'Paladin' }))).toBe(false);
  expect(traitFits(TRAITS['style-gwf'], mk({ class: 'Paladin' }))).toBe(true); expect(traitFits(TRAITS['style-twf'], mk({ class: 'Paladin' }))).toBe(false);
});
test('@quick weapon training by class and species', () => {
  const w = n => find(pack.weapons, n);
  expect(trainedWith(mk({ class: 'Wizard' }), w('Longsword'))).toBe(false); expect(trainedWith(mk({ class: 'Wizard' }), w('Dagger'))).toBe(true);
  expect(trainedWith(mk({ class: 'Wizard' }), w('Crossbow, light'))).toBe(true); expect(trainedWith(mk({ class: 'Cleric' }), w('Mace'))).toBe(true); expect(trainedWith(mk({ class: 'Cleric' }), w('Longsword'))).toBe(false);
  expect(trainedWith(mk({ class: 'Rogue' }), w('Rapier'))).toBe(true); expect(trainedWith(mk({ class: 'Rogue' }), w('Greataxe'))).toBe(false);
  expect(trainedWith(mk({ class: 'Wizard', species: 'High Elf' }), w('Longbow'))).toBe(true); expect(trainedWith(mk({ class: 'Wizard', species: 'Dwarf' }), w('Warhammer'))).toBe(true);
  expect(trainedWith(mk({ class: 'Fighter' }), w('Greatsword'))).toBe(true); expect(trainedWith(mk({ class: '' }), w('Greatsword'))).toBe(true);
  expect([1, 5, 11, 17].map(martialDie)).toEqual([4, 6, 8, 10]);
});
test('@quick attack bonus table: weapon x training x ability x +N', () => {
  const atk = (ch, name = 'Longsword') => rows(ch)['atk:i0'].bonus;
  expect(atk(mk({}, ['Longsword']))).toBe(3 + 3);                                      // Str 16 (+3), prof 3 (level 5)
  expect(atk(mk({ class: 'Wizard' }, ['Longsword']))).toBe(3);                         // not trained: no prof
  expect(rows(mk({ class: 'Wizard' }, ['Longsword']))['atk:i0'].parts.map(p => p.src)).toContain('Not proficient');
  expect(atk(mk({}, ['Longbow']))).toBe(2 + 3);                                        // ranged: Dex 14 (+2)
  expect(atk(mk({ stats: { str: { base: 10 }, dex: { base: 16 } } }, ['Rapier']))).toBe(3 + 3);   // finesse picks the better
  const d = mk({ stats: { str: { base: 16 }, dex: { base: 12 } }, items: [{ id: 'i0', name: 'Rapier', type: 'melee', equipped: true, ability: 'dex' }] }); expect(rows(d)['atk:i0'].bonus).toBe(1 + 3);   // the player's override
  expect(atk(mk({}, ['Longsword +1']))).toBe(3 + 3 + 1); expect(rows(mk({}, ['Longsword +1']))['dmg:i0'].bonus).toBe(3 + 1);
  expect(atk(mk({ class: 'Ranger', traits: ['style-archery'] }, ['Longbow']))).toBe(2 + 3 + 2); expect(atk(mk({ class: 'Ranger', traits: ['style-archery'] }, ['Longsword']))).toBe(3 + 3);   // ranged only
});
test('@quick damage rows: versatile, dueling, great weapon fighting, off-hand', () => {
  const r = rows(mk({}, ['Longsword']));
  expect(r['dmg:i0'].terms).toEqual([{ count: 1, sides: 8 }]); expect(r['dmg2:i0'].terms).toEqual([{ count: 1, sides: 10 }]); expect(r['dmg2:i0'].label).toMatch(/two-handed/);
  expect(rows(mk({}, ['Longsword', 'Shield']))['dmg2:i0']).toBeUndefined();            // a shield means one hand
  const duel = mk({ traits: ['style-dueling'] }, ['Longsword']); expect(rows(duel)['dmg:i0'].bonus).toBe(3 + 2); expect(rows(duel)['dmg2:i0'].bonus).toBe(3);   // not when it is gripped two-handed
  expect(rows(mk({ traits: ['style-dueling'] }, ['Longsword', 'Dagger']))['dmg:i0'].bonus).toBe(3);   // another weapon in hand: no Dueling
  const gwf = mk({ traits: ['style-gwf'] }, ['Greatsword']); expect(rows(gwf)['dmg:i0'].terms[0].reroll).toEqual({ op: '<=', v: 2 });
  expect(rows(mk({ traits: ['style-gwf'] }, ['Longsword']))['dmg2:i0'].terms[0].reroll).toEqual({ op: '<=', v: 2 }); expect(rows(mk({ traits: ['style-gwf'] }, ['Longsword']))['dmg:i0'].terms[0].reroll).toBeUndefined();
  const two = mk({}, ['Shortsword', 'Dagger']); expect(rows(two)['dmg:i0'].bonus).toBe(3); expect(rows(two)['dmg:i1'].bonus).toBe(0); expect(rows(two)['dmg:i1'].label).toMatch(/off-hand/);   // light + light: the second has no modifier
  expect(rows(mk({ traits: ['style-twf'] }, ['Shortsword', 'Dagger']))['dmg:i1'].bonus).toBe(3);
  expect(rows(mk({}, ['Shortsword', 'Longsword']))['dmg:i1'].bonus).toBe(3);          // not two light weapons: both normal
});
test('@quick unarmed strike, Defense style, and the notes a weapon roll carries', () => {
  expect(rows(mk())['atk:unarmed'].bonus).toBe(3 + 3); expect(rows(mk())['dmg:unarmed']).toBeUndefined(); expect(rows(mk())['atk:unarmed'].flat).toBe(1 + 3); expect(rows(mk())['atk:unarmed'].notes[0].text).toBe('On a hit: 4 bludgeoning damage, no dice');   // run 16, 027
  expect(rows(mk({ stats: { str: { base: 6 } } }))['atk:unarmed'].flat).toBe(1);
  const monk = mk({ class: 'Monk', level: 5, stats: { str: { base: 10 }, dex: { base: 16 } } }); expect(rows(monk)['atk:unarmed'].bonus).toBe(3 + 3); expect(rows(monk)['dmg:unarmed'].terms).toEqual([{ count: 1, sides: 6 }]); expect(rows(monk)['dmg:unarmed'].bonus).toBe(3); expect(rows(monk)['atk:unarmed'].flat).toBeUndefined();
  expect(acOf(mk({ traits: ['style-defense'] }, ['Chain mail']), ref).ac).toBe(17); expect(acOf(mk({ traits: ['style-defense'] }), ref).ac).toBe(12);   // armor on only
  const arch = rows(mk({ class: 'Ranger', traits: ['style-archery'] }, ['Longbow']))['atk:i0']; expect(arch.notes.map(n => n.text).join()).toMatch(/Archery: \+2/);
  const gwf = rows(mk({ traits: ['style-gwf'] }, ['Greatsword']))['dmg:i0']; const out = resolveRoll({ terms: gwf.terms, mod: gwf.bonus, ability: 'str', sheet: true }, mk({ traits: ['style-gwf'] }), gwf.tags);
  expect(out.terms[0].reroll).toEqual({ op: '<=', v: 2 }); expect(out.terms[0].count).toBe(2);
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('the Items tab lets a finesse weapon pick Str or Dex, and the attack row follows', async ({ app, page }) => {
  await app.open({ seed: 4 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Rue'); o.edit(i, { class: 'Rogue', level: 5, stats: { str: { base: 16 }, dex: { base: 12 } } }); o.addItem(i, { name: 'Rapier', type: 'melee', equipped: true }); });
  await app.nav.openSheet();
  const bonus = () => page.locator('.ch-row[data-key^="atk:"]:not([data-key="atk:unarmed"]) .ch-bonus').first();
  await uexpect(bonus()).toHaveText('+6');
  await page.locator('.ch-subtab[data-sub="items"]').click();
  await page.locator('.ch-item .iab').click(); await uexpect(page.locator('.ch-item .iab')).toHaveText('Uses STR');
  await page.locator('.ch-item .iab').click(); await uexpect(page.locator('.ch-item .iab')).toHaveText('Uses DEX');
  await page.locator('.ch-subtab[data-sub="sheet"]').click();
  await uexpect(bonus()).toHaveText('+4');   // Dex 12 (+1) + prof 3
  await page.locator('.ch-row[data-key^="atk:"]:not([data-key="atk:unarmed"]) .ch-zap').click();
  await expect.poll(() => app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/\+4/);
});
