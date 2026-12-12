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
