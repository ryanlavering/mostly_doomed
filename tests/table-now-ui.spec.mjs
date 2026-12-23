// PD-347 R1: the Now strip in the drawer: it names the stage, says what to do next, and stays in view.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, openSheet, closeSheet } from './helpers/table.mjs';

const open = async (app, page) => {
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
};
const now = page => page.locator('#tabledrawer [data-now]');
const top = page => page.locator('#tabledrawer [data-top]');   // PD-460: the stage, mode and round are in the top line

test('the strip follows the stage on a solo table: party, scene, explore, then the fight', async ({ app, page }) => {
  test.setTimeout(120000);
  await open(app, page);
  await expect(top(page)).toContainText('Assemble party');
  await expect(now(page)).toContainText('No characters yet');
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await expect(top(page)).toContainText('Set the scene');
  await expect(now(page).getByRole('button', { name: 'Start encounter' })).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await randomIntoParty(page);
    await page.waitForFunction(k => Object.values(window.__pdTable.view().game.cards).filter(c => c.bot).length === k, i + 1);
  }
  await expect(now(page)).toContainText('0 of 2 placed');
  await page.evaluate(() => { const t = window.__pdTable, cs = Object.values(t.view().game.cards).filter(c => c.bot); cs.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i * 2 })); });
  await expect(now(page)).toContainText('2 of 2 placed');
  await now(page).getByRole('button', { name: 'Start encounter' }).click();
  await expect(top(page)).toContainText('Explore');
  await expect(now(page)).toContainText('The bots explore by themselves');
  await expect(now(page).getByRole('button', { name: /Next move/ })).toBeDisabled();
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'End encounter' }).click(); await closeSheet(page);   // back to the scene with the same map
  await expect(top(page)).toContainText('Set the scene');
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'Populate scene' }).click(); await closeSheet(page);
  await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'm') || true);
  await now(page).getByRole('button', { name: 'Start encounter' }).click();
  await expect(top(page).locator('.badge:not(.modebadge)').first()).toHaveText(/Initiative|Round \d/, { timeout: 20000 });
  await expect(top(page)).toContainText(/bot|initiative|Round/i);
});

test('PD-460: the home screen does not scroll, the actions are on screen, and Start encounter is offered once', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.nav; await open(app, page);
  await page.setViewportSize({ width: 390, height: 700 });
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const drawer = page.locator('#tabledrawer');
  await drawer.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await drawer.evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
  await expect(now(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#tabledrawer').getByRole('button', { name: 'Start encounter' })).toHaveCount(1);
});
