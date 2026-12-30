// MD-202: a DM who plays the monsters by hand sees what is in their nature as buttons: Reckless before the blow, Rampage after one that dropped somebody.
import { test, expect } from './helpers/app.mjs';
import { justMe } from './helpers/table.mjs';

for (const width of [390, 320]) test(`MD-202: the DM's buttons for a berserker and a gnoll, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0');
    pd.bag.init = { rows: [{ name: 'Berserker 1', ac: 13, hp: { cur: 67, max: 67 } }, { name: 'Gnoll 1', ac: 15, hp: { cur: 22, max: 22 } }] }; t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' });
    const { newCharacter } = await import('/src/characters.js'); for (const i of [1, 2]) pd.bag.characters.push({ ...newCharacter('Hero' + i, '5e'), id: 'h' + i, class: 'Fighter', hp: { cur: 90, max: 90 } });
    for (const [i, x] of [[1, 2], [2, 6]]) { t.submit('g/seat', { bot: true, card: { cid: 'h' + i, name: 'Hero' + i, cls: 'Fighter', level: 1, hp: { cur: 90, max: 90 }, ac: 5, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:h' + i, x, y: 2 }); }
    t.submit('g/place', { key: 'm:Berserker 1', x: 2, y: 3 }); t.submit('g/place', { key: 'm:Gnoll 1', x: 3, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [['m:Berserker 1', 20], ['m:Gnoll 1', 19], ['c:h1', 3], ['c:h2', 2]].map(([key, total]) => ({ key, total })) }); });
  const strip = page.locator('#tabledrawer'), b = n => strip.getByRole('button', { name: n, exact: true }), fits = async () => expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(b('Reckless')).toBeVisible(); expect((await b('Reckless').boundingBox()).height).toBeGreaterThanOrEqual(44); await fits(); await page.screenshot({ path: `test-results/shots/reckless-${width}.png` });
  await b('Reckless').click(); await expect.poll(() => page.evaluate(() => !!((window.__pdTable.view().game.enc.stance || {})['m:Berserker 1'] || {}).reckless)).toBe(true); await expect(b('Reckless')).toHaveCount(0);
  await page.evaluate(() => window.__pdTable.submit('g/endturn')); await expect(b('Rampage')).toHaveCount(0);
  await page.evaluate(() => { Math.random = () => .7; });   // a hit: a miss drops nobody
  await strip.getByRole('button', { name: /^Attack/ }).first().click(); await expect.poll(() => page.evaluate(() => !!(window.__pdTable.view().game.enc.acts['m:Gnoll 1'] || {}).action), { timeout: 15000 }).toBe(true); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.elog.some(x => /^Gnoll 1 .*hits/.test(x)))).toBe(true); await expect(b('Rampage')).toHaveCount(0);
  await page.evaluate(async () => { const { changeHp } = await import('/src/table/hppane.js'), t = window.__pdTable; changeHp(t, t.view().game, 'c:h1', 'damage', 95, window.__pd, true); t.emit('state'); }); await expect(b('Rampage')).toBeVisible(); await expect(b('End turn')).toBeVisible(); await expect(strip).toContainText('it may go on a rampage'); await fits(); await page.screenshot({ path: `test-results/shots/rampage-${width}.png` });
  await b('Rampage').click(); await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return [!!(g.enc.acts['m:Gnoll 1'] || {}).bonus, g.pos['m:Gnoll 1'].x]; }), { timeout: 15000 }).toEqual([true, 5]); await expect(b('Rampage')).toHaveCount(0);
  await strip.getByRole('button', { name: /^Undo/ }).first().click(); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.pos['m:Gnoll 1'].x), 'the run is taken back with the bite').toBe(3);
});
