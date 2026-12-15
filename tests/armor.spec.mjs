// v5.0 slice 4 (PD-300): armor-driven AC. acOf is pure; the pack records are the SRD armor table.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseAc, acOf, armorRollEffects, trainedIn, strNeeded } from '../src/armor.js';
import { sheetRolls } from '../src/characters.js';
import { resolveRoll } from '../src/traits.js';
import { FEATURES, validateFeature } from '../src/effects.js';

const pack = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const ref = { armor: n => pack.armor.find(a => a.name.toLowerCase() === String(n).toLowerCase()) || null, weapon: () => null, spell: () => null };
const mk = (o = {}, items = []) => ({ id: 'x', name: 'X', level: 5, class: 'Fighter', stats: { str: { base: 16 }, dex: { base: 14 }, con: { base: 14 }, wis: { base: 12 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: items.map((n, i) => ({ id: 'i' + i, name: n, type: /shield/i.test(n) ? 'shield' : 'armor', equipped: true })), ...o });

test('@quick every SRD armor string in the pack parses', () => {
  for (const a of pack.armor) expect(parseAc(a.ac), a.name).not.toBeNull();
  expect(parseAc('11 + Dex modifier')).toEqual({ base: 11, dex: 'full' }); expect(parseAc('14 + Dex modifier (max 2)')).toEqual({ base: 14, dex: 2 });
  expect(parseAc('16')).toEqual({ base: 16, dex: 0 }); expect(parseAc('+2')).toEqual({ shield: 2 }); expect(parseAc('banana')).toBeNull();
  expect(strNeeded('Str 13')).toBe(13); expect(strNeeded('')).toBe(0);
  for (const f of Object.values(FEATURES)) expect(validateFeature(f)).toBeNull();
});
test('@quick the AC table: armor x shield x Dex x unarmored features x Mage Armor', () => {
  const ac = (ch) => acOf(ch, ref).ac;
  expect(ac(mk())).toBe(12);                                                          // 10 + Dex 2
  expect(ac(mk({}, ['Leather']))).toBe(13);                                           // 11 + 2
  expect(ac(mk({}, ['Chain mail']))).toBe(16); expect(ac(mk({}, ['Chain mail', 'Shield']))).toBe(18);
  expect(ac(mk({}, ['Breastplate']))).toBe(16);                                       // 14 + Dex capped at 2
  expect(ac(mk({ stats: { dex: { base: 18 } } }, ['Breastplate']))).toBe(16);        // Dex 4 capped at 2
  expect(ac(mk({ stats: { dex: { base: 18 } } }, ['Leather']))).toBe(15);            // light: full Dex
  expect(ac(mk({ stats: { dex: { base: 18 } } }, ['Plate']))).toBe(18);              // heavy: no Dex
  expect(ac(mk({ class: 'Barbarian', traits: ['unarmored-defense-barbarian'] }))).toBe(14);   // 10 + 2 + 2
  expect(ac(mk({ class: 'Barbarian', traits: ['unarmored-defense-barbarian'] }, ['Shield']))).toBe(16);
  expect(ac(mk({ class: 'Barbarian', traits: ['unarmored-defense-barbarian'] }, ['Chain mail']))).toBe(16);   // armor on: the feature is off
  expect(ac(mk({ class: 'Monk', traits: ['unarmored-defense-monk'] }))).toBe(13);
  expect(ac(mk({ class: 'Monk', traits: ['unarmored-defense-monk'] }, ['Shield']))).toBe(14);   // shield on: 10 + 2 + 2 shield
  expect(ac(mk({ active: { 'mage-armor': true } }))).toBe(15);                        // 13 + 2
  expect(ac(mk({ active: { 'mage-armor': true } }, ['Chain mail']))).toBe(16);        // armor on: Mage Armor does nothing
  expect(ac(mk({}, ['Chain mail +1']))).toBe(17);                                     // +N in the name
});
test('@quick a typed AC wins and is labelled; the worked-out value is kept; unknown armor warns', () => {
  const a = acOf(mk({ ac: 17 }, ['Chain mail']), ref); expect(a.ac).toBe(17); expect(a.typed).toBe(true); expect(a.worked).toBe(16);
  const u = acOf(mk({}, ['Moon plate']), ref); expect(u.ac).toBe(12); expect(u.warnings.join()).toMatch(/not in the pack/);
  const p = acOf(mk({}, ['Chain mail', 'Shield']), ref); expect(p.parts.map(x => x.src)).toEqual(['Chain mail', 'Shield']);
  expect(acOf(mk({ items: [{ id: 'a', name: 'Chain mail', type: 'armor', equipped: false }] }), ref).ac).toBe(12);   // carried, not worn
});
test('@quick armor effects on rolls: stealth, training, Str requirement', () => {
  const stealth = r => sheetRolls(r, ref).find(x => x.key === 'skill:stealth');
  const ch = mk({}, ['Scale mail']), row = stealth(ch);
  expect(row.fx.map(e => e.note).join()).toMatch(/Stealth/); expect(sheetRolls(ch, ref).find(x => x.key === 'skill:athletics').fx).toBeUndefined();   // only the Stealth row
  const r = resolveRoll({ terms: row.terms, mod: row.bonus, ability: row.ability, sheet: true }, ch, row.tags, row.fx);
  expect(r.terms[0].keep).toEqual({ mode: 'l', n: 1 }); expect(r.notes.map(n => n.text).join()).toMatch(/Scale mail: disadvantage on Stealth/);
  expect(stealth(mk({}, ['Leather'])).fx).toBeUndefined();                              // no stealth penalty, trained: nothing
  const wiz = mk({ class: 'Wizard' }, ['Chain mail']);
  expect(trainedIn(wiz, 'heavy')).toBe(false); expect(trainedIn(mk(), 'heavy')).toBe(true); expect(trainedIn(mk({ class: '' }), 'heavy')).toBe(true);
  const atk = sheetRolls(wiz, ref).find(x => x.key === 'save:dex') || { tags: ['save'], terms: [{ count: 1, sides: 20 }], bonus: 0, ability: 'dex', fx: armorRollEffects(wiz, ref) };
  const rr = resolveRoll({ terms: atk.terms, mod: 0, ability: 'dex', sheet: true }, wiz, ['save'], armorRollEffects(wiz, ref)); expect(rr.terms[0].keep).toEqual({ mode: 'l', n: 1 });
  const con = resolveRoll({ terms: atk.terms, mod: 0, ability: 'con', sheet: true }, wiz, ['save'], armorRollEffects(wiz, ref)); expect(con.terms[0].keep).toBeUndefined();   // only Str and Dex
  const weak = acOf(mk({ stats: { str: { base: 10 } } }, ['Chain mail']), ref); expect(weak.speed).toEqual({ penalty: 10, src: 'Chain mail (Str 13)' });
  expect(acOf(mk({}, ['Chain mail']), ref).speed).toBeNull();
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('the sheet shows worked-out AC with its parts, a typed AC can switch back to it, and armor puts disadvantage on Stealth', async ({ app, page }) => {
  await app.open({ seed: 4 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Fenn'); o.edit(i, { class: 'Fighter', level: 3, stats: { str: { base: 16 }, dex: { base: 12 } }, ac: 12 }); o.addItem(i, { name: 'Chain mail', type: 'armor', equipped: true }); o.addItem(i, { name: 'Shield', type: 'shield', equipped: true }); });
  await app.nav.openSheet();
  await uexpect(page.locator('#chacpill')).toContainText('12'); await uexpect(page.locator('#chacpill')).toHaveAttribute('title', /set by hand/);
  await uexpect(page.locator('#chacadv')).toContainText('works out to 18');
  await page.locator('#chacuse').click();
  await uexpect(page.locator('#chacpill')).toContainText('18'); await uexpect(page.locator('#chacpill')).toHaveAttribute('title', /Chain mail 16, Shield \+2/);
  uexpect(await app.run(pd => pd.charOps.list()[0].ac)).toBeUndefined();
  await page.locator('.ch-row[data-key="skill:stealth"] .ch-zap').click();
  await expect.poll(() => app.run(pd => JSON.stringify(pd.bag.log.at(-1)))).toMatch(/Chain mail: disadvantage on Stealth/);
  uexpect(await app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/^2d20kl1/);
});
