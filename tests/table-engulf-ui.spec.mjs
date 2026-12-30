// MD-187: by hand on a phone: the DM's Engulf button, and a friend who pulls somebody out of the cube.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, justMe } from './helpers/table.mjs';

const CUBE = 'm:Gelatinous Cube 1';
for (const width of [390, 320]) test(`Engulf and Pull out are a tap away (${width} px)`, async ({ app, page }) => {
  test.setTimeout(45000); const errs = []; page.on('pageerror', e => errs.push(String(e))); await page.setViewportSize({ width, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); }); await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); for (const n of [1, 2]) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, n); }
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'); loadMapRecord(window.__pdTable, { enc: encode({ w: 14, h: 10, cells: Array(140).fill('o') }), unrevealed: [], secret: [], name: 'Lair' }); });
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const [a, b] = await page.evaluate(CUBE => { for (const c of window.__pd.bag.characters) c.hp = { ...c.hp, cur: 90, max: 90 }; const t = window.__pdTable, cs = Object.values(t.view().game.cards).map(x => 'c:' + x.card.cid); cs.forEach((key, i) => t.submit('g/place', { key, x: 4, y: 4 + i })); t.submit('g/place', { key: CUBE, x: 5, y: 4, sz: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: CUBE, total: 30 }, { key: cs[0], total: 20 }, { key: cs[1], total: 10 }] }); return cs; }, CUBE);
  const drawer = page.locator('#tabledrawer'), press = async name => { const x = drawer.getByRole('button', { name }).first(); await expect(x).toBeVisible({ timeout: 8000 }); const r = await x.boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x + r.width).toBeLessThanOrEqual(width); await x.click(); };
  await press('Engulf 2'); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.tpl.filter(x => x.spell === 'Engulf').length)).toBe(2);
  await page.evaluate(([a, b, CUBE]) => { const t = window.__pdTable; for (const x of t.view().game.tpl) { const ok = x.on !== a; t.submit('g/tplsave', { id: x.id, key: x.on, ok }); } t.submit('g/endturn', {}); t.submit('g/endturn', {}); }, [a, b, CUBE]);
  expect(await page.evaluate(a => window.__pdTable.view().game.pos[a].in, a)).toBe(CUBE);
  await press(/^Pull .* out/); await expect.poll(() => page.evaluate(b => !!(window.__pdTable.view().game.enc.acts[b] || {}).action, b)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.events.some(e => /pulls out|cannot pull out/.test(e.w || '')))).toBe(true); expect(errs).toEqual([]);
});
