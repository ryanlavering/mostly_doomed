// Owner 2026-12-11: Class is pick-or-type; a standard class sets the hit die, a write-in leaves it alone.
import { test, expect } from './helpers/app.mjs';
test('Class list: picking a standard class sets the hit die; a write-in class keeps it', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });   // the shared page keeps characters between tests
  await page.click('#bagbtn');
  await page.click('#sheettabs button[data-tab="characters"]');
  await page.click('#charlist .ch-top .btn.pri');
  await page.locator('.ch-combo:has(#chclass) .ch-arrow').click();
  await page.locator('.ch-combo:has(#chclass) .ch-opt', { hasText: 'Wizard' }).click();
  await expect(page.locator('#chclass')).toHaveValue('Wizard'); await expect(page.locator('#chhd')).toHaveValue('6');
  await page.locator('.ch-combo:has(#chclass) .ch-arrow').click(); await page.locator('.ch-combo:has(#chclass) .ch-opt', { hasText: 'Barbarian' }).click();
  await expect(page.locator('#chhd')).toHaveValue('12');
  await page.fill('#chclass', 'Blood Hunter'); await page.locator('#chclass').dispatchEvent('change');
  await expect(page.locator('#chhd')).toHaveValue('12');
});
test('Species and Background: pick or type, saved on the character', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-top .btn.pri');
  await page.locator('.ch-combo:has(#chspecies) .ch-arrow').click();
  await page.locator('.ch-combo:has(#chspecies) .ch-opt', { hasText: 'Halfling' }).click();
  await page.fill('#chbackground', 'Ship\'s cat');   // write-in
  await page.fill('#chname', 'Pip');
  await page.locator('#charlist .btn.pri', { hasText: 'Save' }).click();
  const c = await page.evaluate(() => window.__pd.charOps.list().find(x => x.name === 'Pip'));
  expect(c.species).toBe('Halfling'); expect(c.background).toBe("Ship's cat");
});
