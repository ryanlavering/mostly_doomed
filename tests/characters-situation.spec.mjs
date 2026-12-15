// Traits model (PD-142.14.52): universal Advantage/Disadvantage toggles, situational traits (Rage), applicability filter.
import { test, expect } from './helpers/app.mjs';
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { resolveRoll, traitFits, TRAITS } from '../src/traits.js';
const d20 = [{ count: 1, sides: 20 }];
const mk = (o = {}) => ({ id: 'x', name: 'X', level: 1, stats: { str: 14, wis: 10 }, proficient: { skills: {}, saves: [] }, traits: [], ...o });

nodeTest('@quick adv and dis rewrite a lone d20 for any character, cancel each other, and ignore non-d20 tags', () => {
  const adv = resolveRoll({ terms: d20, mod: 0 }, mk({ active: { adv: true } }), ['check']);
  nodeExpect(adv.terms[0]).toMatchObject({ count: 2, keep: { mode: 'h', n: 1 } }); nodeExpect(adv.notes[0].trait).toBe('adv');
  nodeExpect(resolveRoll({ terms: d20, mod: 0 }, mk({ active: { dis: true } }), ['save']).terms[0].keep.mode).toBe('l');
  const both = resolveRoll({ terms: d20, mod: 0 }, mk({ active: { adv: true, dis: true } }), ['check']); nodeExpect(both.terms[0].count).toBe(1); nodeExpect(both.notes[0].trait).toBe('advdis');
  nodeExpect(resolveRoll({ terms: [{ count: 2, sides: 6 }], mod: 0 }, mk({ active: { adv: true } }), ['damage']).terms[0].count).toBe(2);
});
nodeTest('@quick Rage needs its switch and a Strength roll', () => {
  const rage = (active, ability, tags = ['check']) => resolveRoll({ terms: d20, mod: 0, ability }, mk({ traits: ['rage'], active }), tags);
  nodeExpect(rage({}, 'str').terms[0].count).toBe(1);                     // not switched on
  nodeExpect(rage({ rage: true }, 'str').terms[0].count).toBe(2);         // on, Strength
  nodeExpect(rage({ rage: true }, 'dex').terms[0].count).toBe(1);         // on, but a Dexterity roll
  nodeExpect(TRAITS.rage.toggle).toBe(true);
});
nodeTest('@quick traits fit by species and class', () => {
  nodeExpect(traitFits(TRAITS['halfling-lucky'], { species: ' Halfling ' })).toBe(true); nodeExpect(traitFits(TRAITS['halfling-lucky'], { species: 'Orc' })).toBe(false);
  nodeExpect(traitFits(TRAITS.rage, { class: 'Barbarian' })).toBe(true); nodeExpect(traitFits(TRAITS.alert, {})).toBe(true);
});

test('the sheet has Advantage and Disadvantage; a roll uses the switch and clears it (decision 13)', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Brun'); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await expect(page.locator('#chsituation [data-sit="rage"]')).toHaveCount(0);
  await page.click('#chsituation [data-sit="adv"]'); await expect(page.locator('#chsituation [data-sit="adv"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(i => window.__pd.charOps.find(i).active, id)).toEqual({ adv: true });
  await page.locator('.ch-row[data-key="init"] .ch-zap').click();
  await expect.poll(() => page.evaluate(i => window.__pd.charOps.find(i).active, id)).toEqual({});
  await expect(page.locator('#chsituation [data-sit="adv"]')).toHaveAttribute('aria-pressed', 'false');
  const last = await page.evaluate(() => window.__pd.bag.log.at(-1)); expect(JSON.stringify(last)).toMatch(/Advantage/);
});
test('a Barbarian gets a Rage switch; Edit offers only traits that fit unless Standard rules is off', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Brun'); o.edit(i, { class: 'Barbarian', traits: ['rage'] }); return i; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await expect(page.locator('#chsituation [data-sit="rage"]')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('[data-k="rage"]')).toBeVisible(); await expect(page.locator('[data-k="halfling-lucky"]')).toHaveCount(0);
});

nodeTest('@quick a Halfling with Lucky can still have advantage, disadvantage or Rage (round 10 bug)', () => {
  const hl = (active, ability, tags) => resolveRoll({ terms: d20, mod: 0, ability }, mk({ traits: ['halfling-lucky', 'rage'], active }), tags);
  const a = hl({ adv: true }, 'dex', ['check']); nodeExpect(a.terms[0]).toMatchObject({ count: 2, keep: { mode: 'h', n: 1 }, reroll: { op: '=', v: 1 } });
  nodeExpect(hl({ dis: true }, 'dex', ['save']).terms[0].keep.mode).toBe('l');
  nodeExpect(hl({ rage: true }, 'str', ['check']).terms[0].count).toBe(2);
});

test('round 10: Max HP starts at the 5e value for the starting level; ability checks are rolls; Standard rules note follows its state', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-top .btn.pri');
  await page.click('#chcrall-in'); await page.fill('#chcrlevel', '3'); await expect(page.locator('#chcrfilled')).toContainText('Filled in: scores');
  const note = page.locator('#chcrrules + b + small, #chcrrules ~ small'); const before = await note.first().textContent();
  await page.uncheck('#chcrrules'); expect(await note.first().textContent()).not.toBe(before); expect(await note.first().textContent()).toMatch(/^Off/);
  await page.check('#chcrrules');
  await page.click('#chcrfinish');
  const c = await page.evaluate(() => window.__pd.charOps.list()[0]); expect(c.level).toBe(3); expect(c.hp.max).toBeGreaterThan(14 - 8);   // 3 levels, not one
  const first = c.hitDie + Math.floor(((c.stats.con.base || c.stats.con) - 10) / 2); expect(c.hp.max).toBeGreaterThan(first);
  await expect(page.locator('.ch-row[data-key="ability:str"]')).toBeVisible();
});

test('round 11: a lightning attack roll carries the applied condition note; level up brings XP to the threshold', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Mira'); o.edit(i, { class: 'Cleric', hitDie: 8, hp: { max: 10, cur: 10 }, conditions: ['Poisoned'] }); o.addItem(i, { name: 'Mace', type: 'melee', equipped: true }); return i; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await page.locator('.ch-row[data-key^="atk:"] .ch-zap').click();
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__pd.bag.log.at(-1)))).toMatch(/Disadvantage: Poisoned/);
  const r = await page.evaluate(i => { const o = window.__pd.charOps; const x = o.levelUp(i, null, null); const c = o.find(i); return { ok: x.ok, level: c.level, xp: c.xp }; }, id);
  expect(r).toEqual({ ok: true, level: 2, xp: 300 });
});

nodeTest('@quick conditions change the d20: disadvantage and advantage by roll kind, cancelling with the toggles', () => {
  const r = (conditions, tags, o = {}, ability) => resolveRoll({ terms: d20, mod: 0, ability }, mk({ conditions, ...o }), tags);
  const mode = res => res.terms[0].keep ? res.terms[0].keep.mode : 'n';
  nodeExpect(mode(r(['Poisoned'], ['attack']))).toBe('l'); nodeExpect(mode(r(['Poisoned'], ['check', 'skill']))).toBe('l'); nodeExpect(mode(r(['Poisoned'], ['save']))).toBe('n');
  nodeExpect(mode(r(['Prone'], ['attack']))).toBe('l'); nodeExpect(mode(r(['Prone'], ['check']))).toBe('n');
  nodeExpect(mode(r(['Exhausted'], ['check']))).toBe('l'); nodeExpect(mode(r(['Exhausted'], ['attack']))).toBe('n');
  nodeExpect(mode(r(['Restrained'], ['save'], {}, 'dex'))).toBe('l'); nodeExpect(mode(r(['Restrained'], ['save'], {}, 'wis'))).toBe('n');
  nodeExpect(mode(r(['Restrained'], ['save', 'death']))).toBe('n');                     // a death save is no Dexterity save
  nodeExpect(mode(r(['Invisible'], ['attack']))).toBe('h');
  const c = r(['Poisoned'], ['attack']); nodeExpect(c.notes[0].text).toBe('Disadvantage: Poisoned');
  const cancel = r(['Poisoned'], ['attack'], { active: { adv: true } }); nodeExpect(mode(cancel)).toBe('n'); nodeExpect(cancel.notes[0].trait).toBe('advdis');
  nodeExpect(mode(r(['Poisoned', 'Prone'], ['attack']))).toBe('l'); nodeExpect(r(['Poisoned', 'Prone'], ['attack']).terms[0].count).toBe(2);   // two sources never stack
  nodeExpect(mode(r(['Invisible', 'Poisoned'], ['attack']))).toBe('n');
});
