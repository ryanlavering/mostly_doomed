// Run 6: the public log (g.elog and g.events) and an open opportunity-attack prompt survive a reload of the DM's page on a solo table (the op log replays them).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';

test('the log and an open opportunity-attack prompt survive a reload for the solo DM', async ({ app, page }) => {
  test.setTimeout(120000);
  await app.open({ query: 'tablenet=loopback&seed=11&freshplay' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).some(c => !c.away), null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  // a token next to a monster, a fight, then the character walks away from the monster's reach
  const key = await page.evaluate(() => { const t = window.__pdTable, g = t.view().game, c = Object.values(g.cards).find(x => !x.away); return 'c:' + c.card.cid; });
  const cell = await page.evaluate(() => { const m = window.__pdTable.view().game.map, out = []; for (let y = 1; y < m.h - 1 && out.length < 1; y++) for (let x = 1; x < m.w - 4; x++) if ([0, 1, 2, 3, 4].every(i => m.cells[y * m.w + x + i] === 'o') && [0, 1, 2].every(i => m.cells[(y + 1) * m.w + x + i] === 'o')) { out.push({ x, y }); break; } return out[0]; });
  expect(cell, 'a clear strip of floor on the starter map').toBeTruthy();
  await page.evaluate(([k, c]) => { const t = window.__pdTable; t.submit('g/place', { key: k, x: c.x + 1, y: c.y }); t.submit('g/place', { key: 'm:Orc 1', x: c.x, y: c.y }); t.submit('g/enc', {}); }, [key, cell]);
  await page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'rolling'; }, null, { timeout: 8000 });
  await page.evaluate(([k]) => window.__pdTable.submit('g/init', { rolls: [{ key: k, total: 20 }, { key: 'm:Orc 1', total: 5 }] }), [key]);
  await page.waitForFunction(() => window.__pdTable.view().game.enc.phase === 'combat', null, { timeout: 8000 });
  await page.evaluate(([k, c]) => { const t = window.__pdTable; t.submit('g/move', { key: k, from: { x: c.x + 1, y: c.y }, path: [{ x: c.x + 2, y: c.y }, { x: c.x + 3, y: c.y }] }); t.submit('g/elog', { text: 'Rook hits the Orc for 4' }); }, [key, cell]);
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.oa.length === 1 && g.elog.length === 1; }, null, { timeout: 8000 });
  const before = await page.evaluate(() => { const g = window.__pdTable.view().game; return { oa: g.oa, elog: g.elog, events: g.events }; });
  await page.waitForFunction(() => { try { return (JSON.parse(localStorage.getItem('game_table/v1')).ops || []).length > 6; } catch { return false; } }, null, { timeout: 8000 });
  await page.reload();
  await expect(page.locator('body')).not.toHaveClass(/design/, { timeout: 15000 });
  await page.click('#partybtn');
  await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready && !!window.__pdTable.view().game.map, null, { timeout: 15000 });
  const after = await page.evaluate(() => { const g = window.__pdTable.view().game; return { oa: g.oa, elog: g.elog, events: g.events }; });
  expect(after).toEqual(before);
});
