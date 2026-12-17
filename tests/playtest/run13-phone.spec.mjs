// Run 13 P2: on a phone the board and the spell form must be on screen after Create map / Cast area.
import { test, expect } from '../helpers/app.mjs';
import { startTable, createMap, inView } from './fixture.mjs';

test('run 13 P2: Create map and Cast area bring the board and the spell form into view (390x844)', async ({ app, page }) => {
  await startTable(app, page, { phone: true });
  await createMap(page);
  await expect.poll(() => inView(page, '.mapscroll'), { timeout: 5000 }).toBe(true);
  await page.getByRole('button', { name: 'Cast area' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Cast area' }).click();
  await expect.poll(() => inView(page, '[data-spellform]'), { timeout: 5000 }).toBe(true);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => inView(page, '.mapscroll'), { timeout: 5000 }).toBe(true);
});
