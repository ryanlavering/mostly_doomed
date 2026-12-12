// Owner 2026-12-12 (card .12): the creator's controls are at the top of the screen too, and work.
import { test, expect } from './helpers/app.mjs';
test('creator: Cancel, Fill it all in, Skip to the full form and Create are also at the top', async ({ app, page }) => {
  await app.open({ seed: 5 });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('text=+ Add character');
  const top = page.locator('.ch-acts-top');
  await expect(top.getByRole('button')).toHaveText(['Cancel', 'Fill it all in for me', 'Skip to the full form', 'Create']);
  await top.getByRole('button', { name: 'Fill it all in for me' }).click(); await expect(page.locator('#chcrfilled')).toBeVisible();
  await top.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('#chslots, .ch-sheet').first()).toBeVisible();
});
