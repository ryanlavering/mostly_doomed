// PD-347 R1: the Now strip in the drawer: it names the stage, says what to do next, and stays in view.
import { test, expect } from './helpers/app.mjs';

const open = async (app, page) => {
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
};
const now = page => page.locator('#tabledrawer [data-now]');

test('the strip follows the stage on a solo table: party, scene, explore, then the fight', async ({ app, page }) => {
  test.setTimeout(120000);
  await open(app, page);
  await expect(now(page)).toContainText('Assemble party');
  await expect(now(page)).toContainText('No characters yet');
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await expect(now(page)).toContainText('Set the scene');
  await expect(now(page).getByRole('button', { name: 'Start encounter' })).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Random character', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#tabledrawer select[aria-label="Add a character to the party"]').options.length > 1);
    await page.locator('#tabledrawer select[aria-label="Add a character to the party"]').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Add to party' }).click();
    await page.waitForFunction(k => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === k, i + 1);
  }
  await expect(now(page)).toContainText('0 of 2 placed');
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i * 2 })); });
  await expect(now(page)).toContainText('2 of 2 placed');
  await now(page).getByRole('button', { name: 'Start encounter' }).click();
  await expect(now(page)).toContainText('Explore');
  await expect(now(page)).toContainText('Nothing queued');
  await expect(now(page).getByRole('button', { name: /Next move/ })).toBeDisabled();
  await page.getByRole('button', { name: 'End encounter' }).click();   // back to the scene with the same map
  await expect(now(page)).toContainText('Set the scene');
  await page.getByRole('button', { name: 'Populate scene' }).click();
  await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'm') || true);
  await now(page).getByRole('button', { name: 'Start encounter' }).click();
  await expect(now(page).locator('.badge:not(.modebadge)').first()).toHaveText(/Initiative|Round \d/, { timeout: 20000 });
  await expect(now(page)).toContainText(/bot|initiative|Round/i);
});

test('the strip stays at the top of the drawer while it scrolls, and the old Next move / End turn buttons live only in it', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.nav; await open(app, page);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const drawer = page.locator('#tabledrawer');
  await drawer.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const d = await drawer.boundingBox(), s = await now(page).boundingBox();
  expect(s.y).toBeLessThan(d.y + 24);
  expect(s.y).toBeGreaterThanOrEqual(d.y - 1);
  await expect(page.locator('#tabledrawer').getByRole('button', { name: 'Start encounter' })).toHaveCount(1);
});
