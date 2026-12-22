// PD-339: a sample map starts dark apart from what is seen from its way in; the party's line of sight opens the rest, and a character put on a dark square lights it up.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';
import { SAMPLES, sampleMap } from '../src/map/samples.js';
import { seenByAll } from '../src/map/los.js';
import { kindAt, blocks } from '../src/map/grid.js';

test('@quick every sample has a way in on open ground, sees something from there, and keeps something for later', () => {
  for (const smp of SAMPLES) {
    const m = sampleMap(smp), [x, y] = smp.start, now = seenByAll(m, [{ x, y }], { secret: new Set(m.secret) }); expect(blocks(kindAt(m, x, y)), smp.id).toBe(false);
    let open = 0, shown = 0; for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (!blocks(kindAt(m, i, j))) { open++; if (now.has(i + ',' + j)) shown++; }
    expect(shown, smp.id).toBeGreaterThan(8); expect(shown / open, smp.id).toBeLessThan(.95);
  }
});

test('a sample starts dark for the player, a character placed in the dark is on the board and sees, and Reveal all shows everything', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => localStorage.setItem('pd.table.los', '0'));
  await page.getByRole('button', { name: 'Use sample map' }).click(); await expect(page.locator('#tabledrawer')).toContainText('Pick a sample map from the list first.');   // P25-1 f: it said nothing
  await page.locator('#tabledrawer select[aria-label="Sample map"]').selectOption('crypt'); await page.getByRole('button', { name: 'Use sample map' }).click();
  await until(b, () => { const m = window.__pdTable.view().game.map; return !!m && m.w === 24; });
  const at = (p, x, y) => p.evaluate(([x, y]) => { const m = window.__pdTable.view().game.map; return m.cells[y * m.w + x]; }, [x, y]), dark = p => p.evaluate(() => window.__pdTable.view().game.map.cells.filter(c => c === 'u').length);
  expect(await at(b, 3, 15)).not.toBe('u'); const n0 = await dark(b); expect(n0).toBeGreaterThan(100); expect(await page.evaluate(() => localStorage.getItem('pd.table.los'))).toBe('1');
  await page.waitForTimeout(1200); expect(await dark(b)).toBe(n0);   // nobody on the map yet: it stays as it was
  await expect.poll(() => b.evaluate(() => { const c = document.querySelector('#tabledrawer canvas'), d = c.closest('.mapscroll'); return c.getBoundingClientRect().width <= d.clientWidth + 1; }), { message: 'the player sees the whole map, so the lit way in is not off the screen' }).toBe(true);
  expect(await b.evaluate(() => { const c = document.querySelector('#tabledrawer [data-board]'); return c.querySelector('.mapscroll').getBoundingClientRect().top - c.querySelector('h2').getBoundingClientRect().bottom; })).toBeLessThan(40);   // P25-1 a: no empty band above the map
  await b.evaluate(() => document.querySelector('#tabledrawer canvas').scrollIntoView({ block: 'center' })); await b.screenshot({ path: 'test-results/shots/pd339-sample-dark.png' });
  const spot = await page.evaluate(async () => { const { loadLocal } = await import('/src/map/mappane.js'), { kindAt } = await import('/src/map/grid.js'), m = loadLocal(window.__pdTable), g = window.__pdTable.view().game.map; for (let y = 0; y < m.h; y++) for (let x = m.w - 1; x >= 0; x--) if (kindAt(m, x, y) === 'o' && kindAt(g, x, y) === 'u') return { x, y }; });
  const key = await page.evaluate(() => 'c:' + Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select').filter({ has: page.locator(`option[value="${key}"]`) }).first().selectOption(key);
  const pt = await page.evaluate(({ x, y }) => { const c = document.querySelector('#tabledrawer canvas'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(), k = r.width / +c.dataset.w; return { x: r.left + (x + .5) * k, y: r.top + (y + .5) * k }; }, spot);
  await page.mouse.click(pt.x, pt.y);
  await until(b, k => !!window.__pdTable.view().game.pos[k], key); expect(await b.evaluate(k => { const p = window.__pdTable.view().game.pos[k]; return { x: p.x, y: p.y }; }, key)).toEqual(spot); expect(await at(b, spot.x, spot.y)).toBe('o');
  expect(await page.evaluate(async () => Object.keys((await import('/src/map/mappane.js')).loadLocal(window.__pdTable).staged))).toEqual([]);
  await page.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details')) d.open = true; }); await page.getByRole('button', { name: 'Reveal all' }).click(); await until(b, () => !window.__pdTable.view().game.map.cells.includes('u'));
});
