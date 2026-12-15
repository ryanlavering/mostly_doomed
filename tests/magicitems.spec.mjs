// v5.0 slice 10 (PD-306): magic items with roll effects and attunement.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sheetRolls, modOf, scoreOf } from '../src/characters.js';
import { acOf } from '../src/armor.js';
import { MAGIC, magicOf, activeItems, ATTUNE_MAX } from '../src/magicitems.js';
import { validateFeature } from '../src/effects.js';
import { resolveRoll } from '../src/traits.js';

const pack = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const ref = { armor: n => pack.armor.find(a => a.name.toLowerCase() === String(n).toLowerCase()) || null, weapon: () => null, spell: () => null };
const mk = (items, o = {}) => ({ id: 'x', name: 'X', class: 'Fighter', level: 5, stats: { str: { base: 10 }, dex: { base: 14 }, con: { base: 12 }, int: { base: 10 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: items.map((i, n) => ({ id: 'i' + n, type: 'jewelry', equipped: true, ...i })), ...o });

test('@quick every magic item entry validates', () => {
  for (const [k, m] of Object.entries(MAGIC)) expect(validateFeature({ id: k, name: k, effects: m.effects }), k).toBeNull();
  expect(magicOf('Ring of Protection +1')).toBe(MAGIC['ring of protection']); expect(magicOf('Mace')).toBeNull();
});
test('@quick attunement: an item that needs it does nothing until equipped and attuned, and only three count', () => {
  const cloak = { name: 'Cloak of Protection' };
  expect(acOf(mk([cloak]), ref).ac).toBe(12);                                                  // not attuned
  expect(acOf(mk([{ ...cloak, attuned: true }]), ref).ac).toBe(13);
  expect(acOf(mk([{ ...cloak, attuned: true, equipped: false }]), ref).ac).toBe(12);           // not worn
  const four = ['Cloak of Protection', 'Ring of Protection', 'Stone of Good Luck', 'Gauntlets of Ogre Power'].map(name => ({ name, attuned: true }));
  expect(activeItems(mk(four)).length).toBe(ATTUNE_MAX); expect(scoreOf(mk(four), 'str')).toBe(10);   // the fourth (Gauntlets) does not count
});
test('@quick protection adds to saves, good luck to checks and saves, Bracers of Defense only unarmored', () => {
  const rows = ch => Object.fromEntries(sheetRolls(ch, ref).map(r => [r.key, r]));
  const base = rows(mk([])), prot = rows(mk([{ name: 'Ring of Protection', attuned: true }])), luck = rows(mk([{ name: 'Stone of Good Luck', attuned: true }]));
  expect(prot['save:dex'].bonus - base['save:dex'].bonus).toBe(1); expect(prot['skill:stealth'].bonus).toBe(base['skill:stealth'].bonus);
  expect(luck['save:dex'].bonus - base['save:dex'].bonus).toBe(1); expect(luck['skill:stealth'].bonus - base['skill:stealth'].bonus).toBe(1);
  expect(prot['save:dex'].parts.map(p => p.src)).toContain('Ring of Protection');
  const br = n => acOf(mk([{ name: 'Bracers of Defense', attuned: true }, ...n]), ref).ac;
  expect(br([])).toBe(14);
  expect(br([{ name: 'Shield', type: 'shield' }])).toBe(14);                                   // shield: 12 + 2, no bracers bonus
  expect(br([{ name: 'Leather', type: 'armor' }])).toBe(13);                                   // armor: no bracers bonus
});
test('@quick ability items raise a score and never lower it; elvenkind gives Stealth advantage', () => {
  const g = mk([{ name: 'Gauntlets of Ogre Power', attuned: true }]); expect(scoreOf(g, 'str')).toBe(19); expect(modOf(g, 'str')).toBe(4);
  expect(scoreOf(mk([{ name: 'Gauntlets of Ogre Power', attuned: true }], { stats: { str: { base: 22 } } }), 'str')).toBe(22);
  expect(scoreOf(mk([{ name: 'Belt of Frost Giant Strength', attuned: true }]), 'str')).toBe(23);
  expect(scoreOf(mk([{ name: 'Amulet of Health' }]), 'con')).toBe(12);                       // not attuned
  const boots = mk([{ name: 'Boots of Elvenkind', type: 'generic' }]), row = sheetRolls(boots, ref).find(r => r.key === 'skill:stealth');
  const r = resolveRoll({ terms: row.terms, mod: row.bonus, ability: row.ability, sheet: true }, boots, row.tags, [...[], ...row.fx]); expect(r.terms[0].keep).toEqual({ mode: 'h', n: 1 });
  expect(sheetRolls(boots, ref).find(r => r.key === 'skill:athletics').fx).toBeUndefined();
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('the Items tab attunes up to three items and the sheet numbers follow', async ({ app, page }) => {
  await app.open({ seed: 4 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Ina'); o.edit(i, { class: 'Paladin', level: 5, stats: { str: { base: 10 }, dex: { base: 12 } } }); for (const n of ['Cloak of Protection', 'Ring of Protection', 'Stone of Good Luck', 'Gauntlets of Ogre Power']) o.addItem(i, { name: n, type: 'other', equipped: true }); });
  await app.nav.openSheet();
  await uexpect(page.locator('#chacpill')).toContainText('11');                                // 10 + Dex 1
  await page.locator('.ch-subtab[data-sub="items"]').click();
  const boxes = page.locator('.ch-att input');
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  await boxes.nth(3).check().catch(() => {});
  uexpect(await app.run(pd => pd.charOps.list()[0].items.filter(i => i.attuned).length)).toBe(3);
  await page.locator('.ch-subtab[data-sub="sheet"]').click();
  await uexpect(page.locator('#chacpill')).toContainText('13');                                // cloak and ring: +1 AC each
});
