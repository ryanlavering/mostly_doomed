// v5.0 slice 7a: features derived from class, level, subclass, species and background; the hand-entered effects file; the Features fold.
import { test, expect } from '@playwright/test';
import { RULES, featureIdsOf, subclassOf, hasFeature } from '../src/rules.js';
import { effectsOf, validateFeature } from '../src/effects.js';
import { sheetRolls } from '../src/characters.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';

const mk = (o = {}) => ({ id: 'x', name: 'X', class: 'Fighter', level: 5, stats: { str: { base: 14 }, dex: { base: 14 }, con: { base: 12 }, int: { base: 10 }, wis: { base: 10 }, cha: { base: 16 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: [], ...o });
const CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'];

test('@quick every pack feature id in a class table, subclass, species or background resolves to a feature record, and every effect is valid', () => {
  for (const c of PACK_SRD51.classes) for (const r of c.table) for (const id of r.features) if (!/-feature$|improvements?$/.test(id) && id !== 'ability-score-improvement') expect(RULES.features[id], `${c.id}: ${id}`).toBeTruthy();
  for (const f of PACK_SRD51.features) { if (f.effects) expect(validateFeature({ id: f.id, name: f.name, effects: f.effects }), f.id).toBeNull(); expect(['ok', 'engine', 'text']).toContain(f.review); }
  expect(new Set(PACK_SRD51.features.map(f => f.id)).size).toBe(PACK_SRD51.features.length);
});

test('@quick features follow class and level; per class at 1, 5, 11 and 20 the list only grows and effectsOf never throws', () => {
  for (const cls of CLASSES) { let prev = 0; for (const level of [1, 5, 11, 20]) {
    const ch = mk({ class: cls, level }), ids = featureIdsOf(ch); expect(ids.length, `${cls} ${level}`).toBeGreaterThanOrEqual(prev); prev = ids.length;
    expect(() => effectsOf(ch)).not.toThrow(); expect(() => sheetRolls(ch, null)).not.toThrow(); } }
  expect(featureIdsOf(mk({ class: 'Barbarian', level: 1 }))).toEqual(expect.arrayContaining(['rage', 'unarmored-defense-barbarian']));
  expect(featureIdsOf(mk({ class: 'Barbarian', level: 1 }))).not.toContain('danger-sense');
  expect(featureIdsOf(mk({ class: 'Barbarian', level: 2 }))).toContain('danger-sense');
  expect(featureIdsOf(mk({ class: 'Fighter', level: 20 })).filter(i => i === 'extra-attack-fighter').length).toBe(1);
});

test('@quick a subclass typed the short way finds its record: Life, Open Hand, Devotion, Fiend, Draconic', () => {
  for (const [cls, typed, id] of [['Barbarian', 'Berserker', 'path-of-the-berserker'], ['Bard', 'Lore', 'college-of-lore'], ['Cleric', 'Life', 'life-domain'], ['Druid', 'Circle of the Land', 'circle-of-the-land'], ['Fighter', 'champion', 'champion'], ['Monk', 'Open Hand', 'way-of-the-open-hand'], ['Paladin', 'Devotion', 'oath-of-devotion'], ['Ranger', 'Hunter', 'hunter'], ['Rogue', 'Thief', 'thief'], ['Sorcerer', 'Draconic', 'draconic-bloodline'], ['Warlock', 'Fiend', 'the-fiend'], ['Wizard', 'Evocation', 'school-of-evocation']])
    expect(subclassOf(mk({ class: cls, subclass: typed }))?.id, `${cls} ${typed}`).toBe(id);
});

test('@quick subclass, species, sub-race and background add their features', () => {
  expect(subclassOf(mk({ class: 'Fighter', subclass: 'Champion' })).id).toBe('champion'); expect(subclassOf(mk({ class: 'Wizard', subclass: 'evocation' })).id).toBe('school-of-evocation'); expect(subclassOf(mk({ class: 'Fighter', subclass: 'Thief' }))).toBeNull();
  expect(featureIdsOf(mk({ class: 'Fighter', level: 3, subclass: 'Champion' }))).toContain('improved-critical');
  expect(featureIdsOf(mk({ class: 'Fighter', level: 3 }))).not.toContain('improved-critical');
  const dw = featureIdsOf(mk({ species: 'Hill Dwarf', background: 'Acolyte' })); expect(dw).toEqual(expect.arrayContaining(['dwarven-resilience', 'dwarven-toughness', 'shelter-of-the-faithful']));
  expect(hasFeature(mk({ species: 'Halfling' }), 'lucky')).toBe(true); expect(hasFeature(mk({ traits: ['alert'] }), 'alert')).toBe(true);
  expect(featureIdsOf(mk({ system: 'custom', class: 'Barbarian' }))).toEqual([]);
});

test('@quick the effects file gives Danger Sense, Aura of Protection and Lucky real rolls, and a picked halfling-lucky does not double with the species feature', () => {
  const saves = ch => Object.fromEntries(sheetRolls(ch, null).map(r => [r.key, r]));
  const base = saves(mk({ class: 'Barbarian', level: 1 }))['save:dex'].bonus, ds = saves(mk({ class: 'Barbarian', level: 2 }));
  expect(effectsOf(mk({ class: 'Barbarian', level: 2 })).some(e => e.featureId === 'danger-sense' && e.kind === 'adv')).toBe(true); expect(ds['save:dex'].bonus).toBe(base);
  const pal = saves(mk({ class: 'Paladin', level: 6 })), pal5 = saves(mk({ class: 'Paladin', level: 5 }));
  expect(pal['save:str'].bonus - pal5['save:str'].bonus).toBe(3); expect(pal['save:str'].parts.map(p => p.src)).toContain('Aura of Protection');   // Cha 16 = +3 (and no other change between 5 and 6)
  const both = effectsOf(mk({ class: 'Rogue', species: 'Halfling', traits: ['halfling-lucky'] })).filter(e => e.kind === 'reroll'); expect(both.length).toBe(1);
  expect(effectsOf(mk({ class: 'Rogue', species: 'Halfling' })).filter(e => e.kind === 'reroll').length).toBe(1);
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
utest('the sheet lists the features class, subclass and species give, switches Rage on without picking it, and the Edit form takes a subclass', async ({ app, page }) => {
  await app.open({ seed: 4 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Bram'); o.edit(i, { class: 'Barbarian', level: 3, species: 'Hill Dwarf', subclass: 'Berserker', stats: { str: { base: 16 }, dex: { base: 12 } } }); });
  await app.nav.openSheet();
  await uexpect(page.locator('#chsituation [data-sit="rage"]')).toBeVisible();
  await page.locator('#chfeatures summary').click();
  await uexpect(page.locator('#chfeatures .ch-feat[data-id="frenzy"]')).toContainText('Berserker'); await uexpect(page.locator('#chfeatures .ch-feat[data-id="danger-sense"]')).toBeVisible(); await uexpect(page.locator('#chfeatures .ch-feat[data-id="dwarven-resilience"]')).toBeVisible();
  await page.locator('#charlist button:has-text("Edit")').first().click();
  await uexpect(page.locator('#chsubclass')).toHaveValue('Berserker');
});

test('@quick feature text is the feature, not a class table cell or the next feature (playtest 2026-12-16: Rage, Danger Sense, Sneak Attack, Thieves\' Cant)', () => {
  const t = id => RULES.features[id].text;
  expect(t('rage')).toMatch(/^In battle, you fight with primal ferocity/); expect(t('danger-sense')).toMatch(/^At 2nd level, you gain an uncanny sense/); expect(t('danger-sense')).not.toMatch(/\bRage\b.*\bRage\b/s);
  expect(featureIdsOf(mk({ class: 'Rogue', level: 1 }))).toContain('thieves-cant'); expect(t('thieves-cant')).toMatch(/^During your rogue training/); expect(t('sneak-attack')).not.toMatch(/thieves' cant/i);
  expect(featureIdsOf(mk({ class: 'Fighter', level: 17 }))).toContain('indomitable');
  for (const f of PACK_SRD51.features) { expect(f.text, f.id).not.toMatch(/\b\d+(st|nd|rd|th) \+\d+ /); }
});
