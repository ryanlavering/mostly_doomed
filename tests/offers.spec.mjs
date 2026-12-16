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
