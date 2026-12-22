// PD-348.3: Zoom out reaches a whole big map, and Fit does it in one tap.
import { test, expect } from './helpers/app.mjs';

test('Fit shows the whole map in the board on a phone; Zoom − goes below the old 24 px floor', async ({ app, page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.locator('#tabledrawer select[aria-label="New map size"]').selectOption('30');
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const dims = () => page.evaluate(() => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), sc = cv.parentElement; return { cell: cv.width / +cv.dataset.w, cw: cv.width, ch: cv.height, sw: sc.clientWidth, sh: sc.clientHeight }; });
  await expect.poll(async () => (await dims()).cw).toBeLessThanOrEqual(390);   // it opens whole (PD-348.17)
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Zoom +' }).click();
  expect((await dims()).cw, 'a 30x30 map zoomed in does not fit').toBeGreaterThan(390);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(async () => { const d = await dims(); return d.cw <= d.sw && d.ch <= d.sh + 1; }, { timeout: 5000 }).toBe(true);
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Zoom −' }).click();
  expect((await dims()).cell, 'zooming out passes the old 24 px floor').toBeLessThan(24);
  expect((await dims()).cell).toBeGreaterThanOrEqual(6);
});
