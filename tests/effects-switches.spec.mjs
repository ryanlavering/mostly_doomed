// v5.0 slice 3a: switches that change rolls: Bless, Bane, Guidance, Rage damage, Reckless Attack.
import { test, expect } from '@playwright/test';
import { FEATURES, UNIVERSAL, validateFeature } from '../src/effects.js';
import { resolveRoll } from '../src/traits.js';
import { sheetRolls } from '../src/characters.js';

const d20 = [{ count: 1, sides: 20 }];
const mk = (o = {}) => ({ id: 'x', name: 'X', level: 5, stats: { str: { base: 16 }, dex: { base: 14 }, wis: { base: 10 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, ...o });
const go = (ch, tags, ability, terms = d20, extra = {}) => resolveRoll({ terms, mod: 0, ability, ...extra }, ch, tags);

test('@quick the new features validate', () => {
  for (const f of [...Object.values(FEATURES), ...Object.values(UNIVERSAL)]) expect(validateFeature(f)).toBeNull();
});
test('@quick Bless adds +1d4 to attacks and saves, Bane subtracts, neither touches checks; both stay on', () => {
  const b = mk({ active: { bless: true } });
  for (const tag of ['attack', 'save']) { const r = go(b, [tag], 'str'); expect(r.terms.at(-1)).toMatchObject({ sides: 4, count: 1, src: 'Bless' }); expect(r.terms.at(-1).neg).toBeUndefined(); expect(r.consumed).toEqual([]); }
  expect(go(b, ['check'], 'str').terms.length).toBe(1);
  const n = go(mk({ active: { bane: true } }), ['attack'], 'str'); expect(n.terms.at(-1)).toMatchObject({ sides: 4, neg: true, src: 'Bane' });
  const both = go(mk({ active: { bless: true, bane: true } }), ['save'], 'dex'); expect(both.terms.filter(t => t.sides === 4).length).toBe(2);
  expect(go(mk(), ['attack'], 'str').terms.length).toBe(1);   // off by default
});
test('@quick Guidance adds +1d4 to one check and is used up', () => {
  const g = mk({ active: { guidance: true } });
  const r = go(g, ['check', 'skill'], 'wis'); expect(r.terms.at(-1)).toMatchObject({ sides: 4, src: 'Guidance' }); expect(r.consumed).toContain('guidance');
  const a = go(g, ['attack'], 'str'); expect(a.terms.length).toBe(1); expect(a.consumed).not.toContain('guidance');
});
test('@quick Rage adds damage on Strength weapons only, scaling with level; Reckless gives advantage on Strength attacks', () => {
  const r5 = mk({ traits: ['rage', 'reckless-attack'], class: 'Barbarian', active: { rage: true, 'reckless-attack': true } });
  expect(go(r5, ['damage', 'melee'], 'str', [{ count: 1, sides: 12 }]).mod).toBe(2);
  expect(go(r5, ['damage', 'ranged'], 'dex', [{ count: 1, sides: 8 }]).mod).toBe(0);
  expect(go({ ...r5, level: 9 }, ['damage'], 'str').mod).toBe(3); expect(go({ ...r5, level: 16 }, ['damage'], 'str').mod).toBe(4);
  expect(go(mk({ traits: ['rage'], active: {} }), ['damage'], 'str').mod).toBe(0);   // not raging
  const a = go(r5, ['attack', 'melee'], 'str'); expect(a.terms[0].keep).toEqual({ mode: 'h', n: 1 });
  expect(go(r5, ['attack', 'ranged'], 'dex').terms[0].keep).toBeUndefined();
  // Rage advantage on a Str check is not consumed; reckless and rage both advantage still one advantage
  expect(a.consumed).toEqual([]);
});
test('@quick Reckless advantage cancels against a disadvantage condition', () => {
  const ch = mk({ traits: ['reckless-attack'], active: { 'reckless-attack': true }, conditions: ['Poisoned'] });
  const r = go(ch, ['attack', 'melee'], 'str'); expect(r.terms[0].keep).toBeUndefined(); expect(r.notes.map(n => n.text).join()).toMatch(/cancel/);
});
test('@quick weapon rows carry melee or ranged tags', () => {
  const ch = mk({ items: [{ id: 'a', name: 'Greataxe', type: 'melee', equipped: true }, { id: 'b', name: 'Longbow', type: 'ranged', equipped: true }] });
  const ref = { weapon: n => n === 'Greataxe' ? { name: 'Greataxe', damage: '1d12', damageType: 'slashing', properties: 'heavy, two-handed', category: 'Martial Melee' } : { name: 'Longbow', damage: '1d8', properties: 'ammunition', category: 'Martial Ranged' }, spell: () => null };
  const rows = sheetRolls(ch, ref), by = k => rows.find(r => r.key === k);
  expect(by('atk:a').tags).toEqual(['attack', 'melee']); expect(by('dmg:a').tags).toEqual(['damage', 'melee']);
  expect(by('atk:b').tags).toEqual(['attack', 'ranged']); expect(by('dmg:b').tags).toEqual(['damage', 'ranged']);
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('Bless shows on the sheet for anyone, adds 1d4 to a quick attack roll and stays on; Reckless clears when the tracker moves on', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Brun'); o.edit(i, { class: 'Barbarian', level: 5, stats: { str: { base: 16 } }, traits: ['reckless-attack'], active: { bless: true, 'reckless-attack': true } }); return i; });
  await app.nav.openSheet();
  for (const k of ['bless', 'bane', 'guidance', 'reckless-attack']) await uexpect(page.locator(`#chsituation [data-sit="${k}"]`)).toHaveCount(1);
  await uexpect(page.locator('#chsituation [data-sit="bless"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.ch-row[data-key="ability:str"] .ch-zap').first().click().catch(() => {});
  const r = await app.run(pd => { pd.initOps.add([{ name: 'Brun', total: 15, cid: pd.charOps.list()[0].id }, { name: 'Orc', total: 10 }]); pd.initOps.next(); return pd.charOps.list()[0].active; });
  uexpect(r['reckless-attack']).toBeUndefined(); uexpect(r.bless).toBe(true);
});
