// Owner 2026-12-11: Class is pick-or-type; a standard class sets the hit die, a write-in leaves it alone.
import { test, expect } from './helpers/app.mjs';
test('Class list: picking a standard class sets the hit die; a write-in class keeps it', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });   // the shared page keeps characters between tests
  await page.click('#bagbtn');
  await page.click('#sheettabs button[data-tab="characters"]');
  await page.click('#charlist .ch-top .btn.pri');
  await page.locator('.ch-arrow').click();
  await page.locator('.ch-opt', { hasText: 'Wizard' }).click();
  await expect(page.locator('#chclass')).toHaveValue('Wizard'); await expect(page.locator('#chhd')).toHaveValue('6');
  await page.locator('.ch-arrow').click(); await page.locator('.ch-opt', { hasText: 'Barbarian' }).click();
  await expect(page.locator('#chhd')).toHaveValue('12');
  await page.fill('#chclass', 'Blood Hunter'); await page.locator('#chclass').dispatchEvent('change');
  await expect(page.locator('#chhd')).toHaveValue('12');
});
