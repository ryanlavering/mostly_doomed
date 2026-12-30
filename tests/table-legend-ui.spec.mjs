// MD-185: a DM who plays the monsters by hand is asked about a legendary action when somebody's turn ends.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, justMe } from './helpers/table.mjs';

for (const width of [390, 320]) test(`a tap on the wings or on Not now answers the question (${width} px)`, async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); }); await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'); loadMapRecord(window.__pdTable, { enc: encode({ w: 14, h: 10, cells: Array(140).fill('o') }), unrevealed: [], secret: [], name: 'Lair' }); });
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, c = 'c:' + Object.values(t.view().game.cards).find(x => !x.away).card.cid; t.submit('g/place', { key: c, x: 3, y: 4 }); t.submit('g/place', { key: 'm:Adult Red Dragon 1', x: 5, y: 4 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: c, total: 25 }, { key: 'm:Adult Red Dragon 1', total: 1 }] }); });
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat' && e.order[e.turn][0] === 'c'; }, null, { timeout: 15000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__pdTable.submit('g/endturn', {}));
  await page.locator('#tabledrawer').getByRole('button', { name: 'Saved', exact: true }).click({ timeout: 8000 });   // the dread of the dragon comes first
  const card = page.locator('#tabledrawer [data-legend]'); await expect(card).toBeVisible({ timeout: 8000 }); await expect(card).toContainText('Adult Red Dragon 1: legendary action?');
  for (const b of await card.getByRole('button').all()) { const r = await b.boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x + r.width).toBeLessThanOrEqual(width); }
  if (width === 320) { await card.getByRole('button', { name: 'Not now' }).click(); await expect(card).toHaveCount(0); expect(await page.evaluate(() => window.__pdTable.view().game.enc.leg)).toBeUndefined(); return; }
  await card.getByRole('button', { name: 'Wing Attack (2)' }).click(); await expect(card).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.join(' '))).toContain('uses Wing Attack (legendary action)');
  expect(await page.evaluate(() => Object.values(window.__pdTable.view().game.enc.leg)[0].used)).toBe(2);
});
