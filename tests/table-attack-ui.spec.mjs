// PD-348 run 5 (friction 009): a person playing a character attacks from the Now strip: one tap rolls against the nearest foe in reach and lands in the Recent events list.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';

test('the Attack button in the Now strip attacks the adjacent foe and uses the action', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('pd.table.newbot', '0'));
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; }, null, { timeout: 15000 });
  const strip = page.locator('#tabledrawer [data-now]');
  await expect(strip.getByRole('button', { name: 'Attack', exact: true })).toBeVisible({ timeout: 20000 });
  await strip.getByRole('button', { name: 'Attack', exact: true }).click();
  await page.waitForFunction(() => (window.__pdTable.view().game.elog || []).some(l => /Goblin/.test(l)), null, { timeout: 8000 });
  await expect(strip.getByRole('button', { name: 'Attack', exact: true })).toHaveCount(0);   // the action is spent
});

test('the Attack button on an opportunity-attack prompt rolls the monster\'s attack and logs it (run-5 friction 015)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('pd.table.newbot', '0'));
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); t.submit('g/enc', {}); }, cid);
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; }, null, { timeout: 15000 });
  await expect(page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Attack', exact: true })).toBeVisible({ timeout: 20000 });   // the character's turn
  await page.evaluate(c => window.__pdTable.submit('g/move', { key: 'c:' + c, from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }, { x: 1, y: 3 }] }), cid);
  const card = page.locator('#tabledrawer [data-pending]', { hasText: 'Opportunity attacks' });
  await expect(card).toBeVisible({ timeout: 8000 });
  await card.getByRole('button', { name: 'Attack' }).click();
  await page.waitForFunction(() => (window.__pdTable.view().game.elog || []).some(l => /^Goblin/.test(l)), null, { timeout: 8000 });
  expect(await page.evaluate(() => window.__pdTable.view().game.oa.length)).toBe(0);
});
