// PD-437: the character creator rolls up random dice, rerolls them in place, and opens them in the Design room.
import { test, expect } from './helpers/app.mjs';

test('roll dice for a new character, roll again, then edit them', async ({ app, page }) => {
  await app.open(); await app.nav.toPlay();
  await page.evaluate(() => { window.__pd.newCharacter(); }); await expect(page.locator('.ch-create')).toBeVisible();
  const n0 = await page.evaluate(() => window.__pd.bag.designs.length), live = await page.evaluate(() => window.__pd.bag.active.design);
  await page.locator('[data-act="rolldice"]').click();
  const first = await page.evaluate(() => { const b = window.__pd.bag, d = b.designs.at(-1); return { n: b.designs.length, id: d.id, look: JSON.stringify(d.design), active: b.active.design }; });
  expect(first.n).toBe(n0 + 1); expect(first.active).toBe(live);
  await expect(page.locator(`.ch-dz.on[data-d="${first.id}"]`)).toBeVisible();
  await page.getByRole('button', { name: 'Roll again', exact: true }).click();
  const again = await page.evaluate(() => { const b = window.__pd.bag, d = b.designs.at(-1); return { n: b.designs.length, id: d.id, look: JSON.stringify(d.design) }; });
  expect(again.n).toBe(n0 + 1); expect(again.id).toBe(first.id); expect(again.look).not.toBe(first.look);
  await page.locator('[data-act="editdice"]').click();
  await page.waitForFunction(id => window.__pd.bag.active.design === id, first.id);
  await expect(page.locator('#bagsheet')).toBeHidden();
});
