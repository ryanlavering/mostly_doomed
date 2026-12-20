// PD-348.6: Start over asks first; Cancel keeps the map; confirming clears map and encounter for everyone.
import { test, expect } from './helpers/app.mjs';

test('DM Start over asks first, Cancel keeps the map, confirm clears it', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const so = page.locator('#tabledrawer button[aria-label="Start over"]');
  await so.click();
  await expect(page.locator('[data-confirm-over]')).toBeVisible();
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('[data-confirm-over]')).toHaveCount(0);
  expect(await page.evaluate(() => !!window.__pdTable.view().game.map)).toBe(true);
  await so.click();
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Start over' }).click();
  await page.waitForFunction(() => !window.__pdTable.view().game.map, null, { timeout: 5000 });
  await expect(page.locator('#tabledrawer h2', { hasText: 'Assemble party' })).toBeVisible();
});
