// PD-342 E0: Start game -> Just me | New table | Join a table.
import { test, expect } from './helpers/app.mjs';

test('Start game offers Just me, New table and Join; Just me makes a one-person table with no invite', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' });
  await app.nav.toPlay(); await page.click('#partybtn');
  const menu = page.locator('#tabledrawer .startmenu');
  await expect(menu.locator('button')).toHaveCount(3);
  await expect(menu).toContainText('Just me'); await expect(menu).toContainText('New table'); await expect(menu).toContainText('Join a table');
  await menu.getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await expect(menu).toBeHidden();
  await expect(page.locator('.modal-back')).toHaveCount(0);   // no invite window
  expect(await page.evaluate(() => window.__pdTable.view().members.length)).toBe(1);
  await expect(page.getByRole('button', { name: 'Build a map' })).toBeVisible();
});
