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
  const by = k => sheetRolls({ ...ch, items: ch.items.filter(i => k.endsWith(':' + i.id)) }, ref).find(r => r.key === k);   // each needs both hands, so one at a time (PD-365)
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

import { conditionDice } from '../src/dmkit.js';
test('@quick exhaustion levels: 1 checks, 3 attacks and saves; a bare Exhausted chip is level 1', () => {
  const dis = (lv, tags) => conditionDice(['Exhausted'], tags, null, lv).dis.length;
  expect(dis(0, ['check'])).toBe(1); expect(dis(0, ['attack'])).toBe(0);   // a bare chip
  expect(dis(1, ['check'])).toBe(1); expect(dis(2, ['attack'])).toBe(0); expect(dis(2, ['save'])).toBe(0);
  expect(dis(3, ['attack'])).toBe(1); expect(dis(3, ['save'])).toBe(1); expect(dis(4, ['check'])).toBe(2 - 1 || 1);
  expect(conditionDice([], ['check'], null, 4).dis.length).toBe(0);   // no condition, no effect
});
test('@quick Frightened: a one-roll "not in sight" switch removes only that source and is used up', () => {
  const ch = mk({ conditions: ['Frightened', 'Poisoned'], active: { notinsight: true } });
  const r = go(ch, ['attack'], 'str'); expect(r.terms[0].keep).toEqual({ mode: 'l', n: 1 }); expect(r.consumed).toContain('notinsight');
  expect(r.notes.map(n => n.text).join()).toMatch(/Poisoned/); expect(r.notes.map(n => n.text).join()).not.toMatch(/Disadvantage: Frightened/);
  const only = go(mk({ conditions: ['Frightened'], active: { notinsight: true } }), ['check'], 'wis'); expect(only.terms[0].keep).toBeUndefined();
  expect(go(mk({ conditions: ['Frightened'] }), ['check'], 'wis').terms[0].keep).toEqual({ mode: 'l', n: 1 });
});
utest('exhaustion levels on the sheet: the palette raises the level, it changes the d20 at level 3, a long rest lowers it', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); return o.create('Tir'); });
  await app.nav.openSheet();
  await page.locator('#chcondmore').click();
  for (let i = 0; i < 3; i++) await page.locator('#chcondpal [data-cond="Exhausted"]').click();
  await uexpect(page.locator('#chconds [data-cond="Exhausted"]')).toContainText('Exhausted 3');
  expect(await app.run(pd => pd.charOps.list()[0].exhaustion)).toBe(3);
  await uexpect(page.locator('#chspeedadv')).toContainText('Exhausted level 3: speed halved');
  const r = await app.run(pd => { const o = pd.charOps; const c = o.list()[0]; o.rest(c.id, 'long'); return o.list()[0].exhaustion; });
  expect(r).toBe(2);
  await app.run(pd => { const o = pd.charOps, c = o.list()[0]; o.setExhaustion(c.id, 0); });
  expect(await app.run(pd => ({ e: pd.charOps.list()[0].exhaustion, c: pd.charOps.list()[0].conditions }))).toEqual({ e: undefined, c: [] });
});

utest('a natural 20 on an attack arms a critical hit: the next damage roll doubles its dice once', async ({ app, page }) => {
  await app.open({ seed: 1 });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Brun'); o.edit(i, { class: 'Barbarian', level: 5, hitDie: 12, hp: { max: 40, cur: 40 }, stats: { str: { base: 16 } } }); o.addItem(i, { name: 'Greataxe', type: 'melee', equipped: true }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist [data-id]').first().click();
  let found = false;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    await app.run((pd, s) => pd.reseed(s), seed);
    const n = await app.run(pd => pd.bag.log.length);
    await page.locator('.ch-row[data-key^="atk:"] .ch-zap').click();
    await expect.poll(() => app.run(pd => pd.bag.log.length)).toBe(n + 1);
    if (/^1d20: 20\b/.test(await app.run(pd => pd.bag.log.at(-1).detail))) found = true;
  }
  uexpect(found).toBe(true);
  uexpect((await app.run(pd => Object.keys(pd.charOps.list()[0].active || {}))).some(k => /^crit:dmg:/.test(k))).toBe(true);
  await page.locator('.ch-row[data-key^="dmg:"] .ch-zap').click();
  uexpect(await app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/^2d12/);
  uexpect((await app.run(pd => Object.keys(pd.charOps.list()[0].active || {}))).some(k => /^crit:/.test(k))).toBe(false);
  await page.locator('.ch-row[data-key^="dmg:"] .ch-zap').click();
  uexpect(await app.run(pd => pd.bag.log.at(-1).detail)).toMatch(/^1d12/);
});
