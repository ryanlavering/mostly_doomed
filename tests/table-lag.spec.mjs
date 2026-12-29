// MD-160: a slow phone keeps up while bots move: many ops in a row are one drawing, closed pages are not built, and what is worked out once for the same sheet or view is remembered, never stale.
import { test, expect } from './helpers/app.mjs';
import { openTable, until, createMap, randomIntoParty, justMe } from './helpers/table.mjs';
import { visibleCells } from '../src/map/los.js';
import { setKind } from '../src/map/grid.js';

test('@quick a view is remembered, but a door that opens or a wall that comes changes it', () => {
  const map = { w: 9, h: 3, cells: Array(27).fill('o') }, a = visibleCells(map, 0, 1); expect(a.has('8,1')).toBe(true);
  expect(visibleCells(map, 0, 1)).toBe(a);   // the same one, not worked out again
  for (let y = 0; y < 3; y++) setKind(map, 4, y, 'D');
  const b = visibleCells(map, 0, 1); expect(b.has('4,1')).toBe(true); expect(b.has('8,1')).toBe(false);
  expect(visibleCells(map, 0, 1, { radius: 2 }).has('4,1')).toBe(false);
  setKind(map, 4, 1, 'O'); expect(visibleCells(map, 0, 1).has('8,1')).toBe(true);
  expect(visibleCells(map, 0, 1, { secret: new Set(['4,1']) }).has('8,1')).toBe(false);
});

test('390: steps in a row are drawn together, the last one is on the map, and closed pages are not built', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 664 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page); await createMap(page, '10'); await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => window.__pdTable.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }), cid); await page.waitForTimeout(600);
  const r = await page.evaluate(async c => {
    const t = window.__pdTable, box = document.querySelector('#tabledrawer'); let draws = 0; const o = new MutationObserver(() => { draws++; }); o.observe(box, { childList: true, subtree: true });
    for (let x = 2; x <= 7; x++) { t.submit('g/place', { key: 'c:' + c, x, y: 1 }); await Promise.resolve(); }
    const now = draws; await new Promise(f => setTimeout(f, 700)); o.disconnect(); return { now, draws, x: t.view().game.pos['c:' + c].x };
  }, cid); 
  expect(r.x).toBe(7); expect(r.now).toBe(0); expect(r.draws).toBeGreaterThan(0);   // before MD-160: r.now was one for every step
  // the attacks of a sheet follow the sheet at once, and a caller may write on its rows
  const at = await page.evaluate(c => { const pd = window.__pd, n = () => pd.attacksOf(c).map(a => a.label).join(), was = n(); pd.attacksOf(c)[0].label = 'x'; const ch = pd.bag.characters.find(q => q.id === c), items = ch.items; ch.items = []; const less = n(); ch.items = items; return { was, less, back: n(), label: pd.attacksOf(c)[0].label }; }, cid);
  expect(at.less).not.toBe(at.was); expect(at.back).toBe(at.was); expect(at.label).not.toBe('x');
});
