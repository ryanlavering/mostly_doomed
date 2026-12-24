// v5.0 slice 7b: offers (situational features the app cannot know), class-table columns in formulas.
import { test as pwtest, expect } from '@playwright/test';
import { test as apptest, expect as appexpect } from './helpers/app.mjs';
const test = pwtest;
import { resolveRoll } from '../src/traits.js';
import { effectsOf, ctxOf } from '../src/effects.js';
import { classColsOf } from '../src/rules.js';

const mk = (o = {}) => ({ id: 'x', name: 'X', class: 'Fighter', level: 5, stats: { str: { base: 14 }, dex: { base: 14 }, con: { base: 12 }, int: { base: 10 }, wis: { base: 10 }, cha: { base: 16 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, ...o });
const d20 = [{ count: 1, sides: 20 }];
const save = (ch, ability = 'con') => resolveRoll({ terms: d20, mod: 0, ability }, ch, ['save']);

test('@quick class table columns are numbers a formula can read at the character\'s level', () => {
  expect(classColsOf(mk({ class: 'Rogue', level: 5 })).sneakAttack).toBe(3);
  expect(classColsOf(mk({ class: 'Rogue', level: 20 })).sneakAttack).toBe(10);
  expect(classColsOf(mk({ class: 'Barbarian', level: 17 })).rageDamage).toBe(4);
  expect(ctxOf(mk({ class: 'Rogue', level: 11 }))['col.sneakAttack']).toBe(6);
  expect(classColsOf(mk({ class: 'Nobody' }))).toEqual({});
});

test('@quick Dwarven Resilience is an offer: nothing until switched on, advantage on the next save, then used up', () => {
  const dw = mk({ species: 'Hill Dwarf' });
  expect(effectsOf(dw).some(e => e.kind === 'offer' && e.id === 'vs-poison')).toBe(true);
  const plain = save(dw); expect(plain.terms[0].count).toBe(1); expect(plain.consumed).not.toContain('offer:vs-poison');
  const r = save({ ...dw, active: { 'offer:vs-poison': true } }); expect(r.terms[0]).toMatchObject({ count: 2, keep: { mode: 'h', n: 1 } }); expect(r.consumed).toContain('offer:vs-poison');
  const atk = resolveRoll({ terms: d20, mod: 0, ability: 'str' }, { ...dw, active: { 'offer:vs-poison': true } }, ['attack']);
  expect(atk.terms[0].count).toBe(1); expect(atk.consumed).not.toContain('offer:vs-poison');   // an attack does not use it up
});

test('@quick Gnome Cunning only fits Int, Wis and Cha saves; Brave and Fey Ancestry have their own offers', () => {
  const g = mk({ species: 'Rock Gnome', active: { 'offer:vs-magic': true } });
  expect(save(g, 'wis').terms[0].count).toBe(2); expect(save(g, 'dex').terms[0].count).toBe(1);
  expect(effectsOf(mk({ species: 'Halfling' })).some(e => e.id === 'vs-frightened')).toBe(true);
  expect(effectsOf(mk({ species: 'Elf' })).some(e => e.id === 'vs-charmed')).toBe(true);
  expect(effectsOf(mk({ species: 'Half-Elf' })).some(e => e.id === 'vs-charmed')).toBe(true);
});

test('@quick Sneak Attack adds the class table\'s d6s to a damage roll once switched on', () => {
  const rg = lvl => mk({ class: 'Rogue', level: lvl, active: { 'offer:sneak': true } });
  const dmg = (ch, extra = {}) => resolveRoll({ terms: [{ count: 1, sides: 6 }], mod: 0, ability: 'dex', ...extra }, ch, ['damage']);
  expect(dmg(rg(5)).terms.at(-1)).toMatchObject({ count: 3, sides: 6 }); expect(dmg(rg(11)).terms.at(-1)).toMatchObject({ count: 6, sides: 6 });
  expect(dmg(rg(5)).consumed).toContain('offer:sneak');
  expect(dmg({ ...rg(5), active: {} }).terms.length).toBe(1);
  expect(dmg(mk({ class: 'Rogue', level: 1, active: { 'offer:sneak': true } })).terms.at(-1).count).toBe(1);
});

apptest('the Situation strip offers Sneak Attack and the species saves on a phone: tap on, tap off, big enough to hit', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Sly'); o.edit(id, { class: 'Rogue', level: 5, species: 'Halfling', stats: { dex: { base: 17 } } }); });
  await app.nav.openSheet();
  const chip = page.locator('#chsituation [data-sit="offer:sneak"]'), brave = page.locator('#chsituation [data-sit="offer:vs-frightened"]');
  await appexpect(chip).toBeVisible(); await appexpect(brave).toBeVisible();
  expect((await chip.boundingBox()).height).toBeGreaterThanOrEqual(32);
  await chip.click(); await appexpect(page.locator('#chsituation [data-sit="offer:sneak"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#chsituation [data-sit="offer:sneak"]').click(); await appexpect(page.locator('#chsituation [data-sit="offer:sneak"]')).toHaveAttribute('aria-pressed', 'false');
});

test('@quick Fast Movement and Unarmored Movement add speed by what is worn; a typed speed is left to the sheet', async () => {
  const { speedBonusOf } = await import('../src/armor.js'); const ref = null;
  expect(speedBonusOf(mk({ class: 'Barbarian', level: 5 }), ref).bonus).toBe(10);
  expect(speedBonusOf(mk({ class: 'Barbarian', level: 4 }), ref).bonus).toBe(0);
  expect(speedBonusOf(mk({ class: 'Monk', level: 2 }), ref).bonus).toBe(10);
  expect(speedBonusOf(mk({ class: 'Monk', level: 9 }), ref).bonus).toBe(15);
  expect(speedBonusOf(mk({ class: 'Fighter', level: 20 }), ref).bonus).toBe(0);
});

test('@quick critical hits: Champion range, Brutal Critical and Savage Attacks dice for melee only, Sneak Attack dice double', async () => {
  const { styleFx } = await import('../src/weapons.js');
  const crit = ch => Math.min(20, ...effectsOf(ch).filter(e => e.kind === 'crit' && e.range).map(e => e.range));
  expect(crit(mk({ class: 'Fighter', level: 3, subclass: 'Champion' }))).toBe(19); expect(crit(mk({ class: 'Fighter', level: 15, subclass: 'Champion' }))).toBe(18);
  expect(crit(mk({ class: 'Fighter', level: 15 }))).toBe(20);
  const n = (ch, c) => styleFx(ch, 'damage', c).filter(f => f.kind === 'critdice').reduce((a, f) => a + f.n, 0);
  expect(n(mk({ class: 'Barbarian', level: 9 }), { ranged: false })).toBe(1); expect(n(mk({ class: 'Barbarian', level: 17 }), { ranged: false })).toBe(3);
  expect(n(mk({ class: 'Barbarian', level: 17 }), { ranged: true })).toBe(0); expect(n(mk({ class: 'Barbarian', level: 8 }), { ranged: false })).toBe(0);
  expect(n(mk({ class: 'Fighter', level: 5, species: 'Half-Orc' }), { ranged: false })).toBe(1);
  const r = resolveRoll({ terms: [{ count: 2, sides: 6 }], crit: true, mod: 0, ability: 'dex' }, mk({ class: 'Rogue', level: 5, active: { 'offer:sneak': true } }), ['damage']);
  expect(r.terms.at(-1)).toMatchObject({ count: 6, sides: 6 });
});

apptest('a Barbarian level 9 with a critical armed rolls doubled dice plus the Brutal Critical die on the sheet, then it is used up', async ({ app, page }) => {
  await app.open({ seed: 1 });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Brun'); o.edit(i, { class: 'Barbarian', level: 9, hitDie: 12, hp: { max: 90, cur: 90 }, stats: { str: { base: 16 } } }); o.addItem(i, { name: 'Greataxe', type: 'melee', equipped: true }); });
  await app.nav.openChars(); await page.locator('#charlist [data-id]').first().click();
  const key = await page.evaluate(async () => (await import('/src/characters.js')).sheetRolls(window.__pd.charOps.list()[0], null).find(r => r.key.startsWith('dmg:')).key);
  await app.run((pd, k) => { const o = pd.charOps, c = o.list()[0]; o.edit(c.id, { active: { ...(c.active || {}), ['crit:' + k]: true } }); }, key);
  await page.locator('.shd-body .atk button[aria-label*="roll damage"]').first().click();
  const d = await app.run(pd => pd.bag.log.at(-1).detail);
  appexpect(d).toMatch(/^3d12|^2d12.*\+.*1d12/);
  appexpect((await app.run(pd => Object.keys(pd.charOps.list()[0].active || {}))).some(k => /^crit:/.test(k))).toBe(false);
});

test('@quick Reliable Talent floors the d20 at 10 on trained skills only; Remarkable Athlete adds half proficiency rounded up on Str, Dex, Con checks', async () => {
  const { sheetRolls } = await import('../src/characters.js');
  const rogue = mk({ class: 'Rogue', level: 11, proficient: { skills: { stealth: 1 }, saves: [] } });
  const stealth = sheetRolls(rogue, null).find(r => r.key === 'skill:stealth'), arc = sheetRolls(rogue, null).find(r => r.key === 'skill:arcana');
  const go = r => resolveRoll({ terms: d20, mod: r.bonus, ability: r.ability, sheet: true }, rogue, r.tags);
  expect(go(stealth).terms[0].min).toBe(10); expect(go(arc).terms[0].min).toBeUndefined();
  const low = mk({ class: 'Rogue', level: 10, proficient: { skills: { stealth: 1 }, saves: [] } });
  expect(resolveRoll({ terms: d20, mod: 0, ability: 'dex' }, low, ['check', 'skill']).terms[0].min).toBeUndefined();
  const fighter = lvl => mk({ class: 'Fighter', level: lvl, subclass: 'Champion', proficient: { skills: {}, saves: [] } });
  const ath = (ch, key) => sheetRolls(ch, null).find(r => r.key === key).bonus;
  expect(ath(fighter(7), 'skill:athletics') - ath(fighter(6), 'skill:athletics')).toBe(2);   // proficiency 3: half rounded up is 2; Jack of All Trades would round down to 1
  expect(ath(fighter(7), 'skill:arcana') - ath(fighter(6), 'skill:arcana')).toBe(0);   // Int is not in the list
});

test('@quick choices to make: subclass when due, Fighting Style, Expertise; each goes away once decided', async () => {
  const { choicesDue } = await import('../src/rules.js'); const ids = ch => choicesDue(ch).map(x => x.id);
  expect(ids(mk({ class: 'Fighter', level: 1 }))).toEqual(['fighting-style']);
  expect(ids(mk({ class: 'Fighter', level: 3 }))).toEqual(['subclass', 'fighting-style']);
  expect(ids(mk({ class: 'Fighter', level: 3, subclass: 'Champion', traits: ['style-dueling'] }))).toEqual([]);
  expect(ids(mk({ class: 'Rogue', level: 1 }))).toEqual(['expertise']);
  expect(ids(mk({ class: 'Rogue', level: 1, proficient: { skills: { stealth: 2, thieves: 2 }, saves: [] } }))).toEqual([]);
  expect(ids(mk({ class: 'Rogue', level: 6, proficient: { skills: { stealth: 2, acrobatics: 2 }, saves: [] }, subclass: 'Thief' }))).toEqual(['expertise']);
  expect(ids(mk({ class: 'Cleric', level: 1 }))).toEqual(['subclass']); expect(ids(mk({ class: 'Wizard', level: 1 }))).toEqual([]);
  expect(ids(mk({ class: 'Fighter', level: 5, freeform: true }))).toEqual([]);
});

for (const [sub, shown] of [[undefined, true], ['Life', false]]) apptest(`the sheet ${shown ? 'says what is left to decide' : 'has no decide note once the subclass is set'}`, async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run((pd, sub) => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Cleo'); o.edit(id, { class: 'Cleric', level: 3, stats: { wis: { base: 16 } }, subclass: sub }); }, sub);
  await app.nav.openSheet();
  if (shown) await appexpect(page.locator('#chdue')).toContainText('Divine Domain'); else { await appexpect(page.locator('#chfeatures')).toBeVisible(); await appexpect(page.locator('#chdue')).toHaveCount(0); }
});

apptest('Resist ½ takes half the typed amount rounded down (resistance), and says raging when Rage is on', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Brun'); o.edit(id, { class: 'Barbarian', level: 3, hp: { max: 40, cur: 40 }, stats: { str: { base: 16 } }, active: { rage: true } }); });
  await app.nav.openSheet();
  await page.locator('#chhppill').click(); await page.locator('#chamt').fill('15');
  const halve = page.locator('#charlist [data-act="halve"]'); await appexpect(halve).toHaveText('Resist ½ (raging)'); expect((await halve.boundingBox()).height).toBeGreaterThanOrEqual(32);
  await halve.click();
  expect(await app.run(pd => pd.charOps.list()[0].hp.cur)).toBe(33);
});

test('@quick features and backgrounds hand out proficiencies: Keen Senses, Menacing, Acolyte, Slippery Mind, Diamond Soul; a ticked skill keeps its rank', async () => {
  const { skillLevel, saveProficient, sheetRolls } = await import('../src/characters.js');
  const elf = mk({ species: 'Elf', background: 'Acolyte' });
  expect(skillLevel(elf, 'perception')).toBe(1); expect(skillLevel(elf, 'insight')).toBe(1); expect(skillLevel(elf, 'religion')).toBe(1); expect(skillLevel(elf, 'stealth')).toBe(0);
  expect(skillLevel(mk({ species: 'Half-Orc' }), 'intimidation')).toBe(1); expect(skillLevel(mk({ species: 'Human' }), 'intimidation')).toBe(0);
  expect(skillLevel(mk({ species: 'Elf', proficient: { skills: { perception: 2 }, saves: [] } }), 'perception')).toBe(2);
  expect(saveProficient(mk({ class: 'Rogue', level: 15 }), 'wis')).toBe(true); expect(saveProficient(mk({ class: 'Rogue', level: 14 }), 'wis')).toBe(false);
  expect(['str', 'dex', 'con', 'int', 'wis', 'cha'].every(a => saveProficient(mk({ class: 'Monk', level: 14 }), a))).toBe(true);
  const row = sheetRolls(elf, null).find(r => r.key === 'skill:perception'); expect(row.tags).not.toContain('untrained');
  expect(skillLevel(mk({ species: 'Elf', freeform: true }), 'perception')).toBe(0);
  // Divine Strike: Life cleric 8 and 14
  const dmg = lvl => resolveRoll({ terms: [{ count: 1, sides: 8 }], mod: 0, ability: 'str' }, mk({ class: 'Cleric', level: lvl, subclass: 'Life', active: { 'offer:divine-strike': true } }), ['damage']).terms.at(-1);
  expect(dmg(8)).toMatchObject({ count: 1, sides: 8 }); expect(dmg(14)).toMatchObject({ count: 2, sides: 8 });
});

test('@quick Bardic Inspiration held: the next d20 roll adds the die and uses it up; a damage roll does not', () => {
  const ch = die => mk({ class: 'Fighter', active: { ['inspired:' + die]: true } });
  const r = resolveRoll({ terms: d20, mod: 0, ability: 'str' }, ch('d8'), ['attack']); expect(r.terms.at(-1)).toMatchObject({ count: 1, sides: 8, src: 'Bardic Inspiration' }); expect(r.consumed).toContain('inspired:d8');
  expect(resolveRoll({ terms: [{ count: 1, sides: 8 }], mod: 0, ability: 'str' }, ch('d8'), ['damage']).consumed).not.toContain('inspired:d8');
  expect(resolveRoll({ terms: d20, mod: 0, ability: 'dex' }, mk({ active: {} }), ['save']).terms.length).toBe(1);
});

apptest('the Inspired chip cycles the die on a phone: off, d6, d8, d10, d12, off', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Pip'); o.edit(id, { class: 'Fighter', level: 2 }); });
  await app.nav.openSheet();
  await page.locator('#chsitmore').click();
  const chip = () => page.locator('#chsituation [data-sit="inspired"]');
  expect((await chip().boundingBox()).height).toBeGreaterThanOrEqual(32);
  for (const t of ['Inspired d6', 'Inspired d8', 'Inspired d10', 'Inspired d12', 'Inspired']) { await chip().click(); await appexpect(chip()).toHaveText(t); }
  await appexpect(chip()).toHaveAttribute('aria-pressed', 'false');
});

apptest('To decide: one tap picks a Fighting Style', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Fi'); o.edit(id, { class: 'Fighter', level: 1, stats: { str: { base: 16 } } }); });
  await app.nav.openSheet();
  await appexpect(page.locator('#chdue')).toContainText('Fighting Style');
  await page.locator('#chdue [data-pick="fighting-style"] [data-id="style-dueling"]').click();
  await appexpect(page.locator('#chdue')).toHaveCount(0);
  expect(await app.run(pd => pd.charOps.list()[0].traits)).toContain('style-dueling');
});

apptest('To decide: one tap doubles a proficient skill for Expertise, two picks finish it', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Ro'); o.edit(id, { class: 'Rogue', level: 1, proficient: { skills: { stealth: 1, acrobatics: 1, perception: 1 }, saves: [] } }); });
  await app.nav.openSheet();
  await appexpect(page.locator('#chdue')).toContainText('Expertise');
  await page.locator('#chdue [data-skill="stealth"]').click();
  await page.locator('#chdue [data-skill="acrobatics"]').click();
  await appexpect(page.locator('#chdue')).toHaveCount(0);
  expect(await app.run(pd => pd.charOps.list()[0].proficient.skills)).toMatchObject({ stealth: 2, acrobatics: 2, perception: 1 });
});
