// PD-340: line, rectangle, oval and fill for the map's paint tools: by drag with a preview, or by tapping both ends; one undo step each.
import { test, expect } from './helpers/app.mjs';
import { on } from './helpers/table.mjs';
import { shapeCells, floodCells } from '../src/map/shapes.js';

const pic = (cells, w, h) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => cells.some(c => c.x === x && c.y === y) ? '#' : '.').join(''));
const draw = (s, a, b, w = 7, h = 5) => { const c = shapeCells(s, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, w, h); expect(new Set(c.map(q => q.x + ',' + q.y)).size).toBe(c.length); return pic(c, w, h); };

test('@quick lines, rectangles and ovals, outlined and filled, from any corner, clipped to the map', () => {
  expect(draw('line', [0, 0], [4, 4])).toEqual(['#......', '.#.....', '..#....', '...#...', '....#..']); expect(draw('line', [5, 2], [2, 2])[2]).toBe('..####.');
  expect(draw('rect', [5, 4], [1, 1])).toEqual(['.......', '.#####.', '.#...#.', '.#...#.', '.#####.']); expect(draw('rectfill', [1, 1], [3, 2])).toEqual(['.......', '.###...', '.###...', '.......', '.......']);
  expect(draw('oval', [1, 0], [5, 4])).toEqual(['..###..', '.#...#.', '.#...#.', '.#...#.', '..###..']); expect(draw('ovalfill', [1, 0], [5, 4])).toEqual(['..###..', '.#####.', '.#####.', '.#####.', '..###..']);
  for (const s of ['line', 'rect', 'rectfill', 'oval', 'ovalfill']) expect(draw(s, [3, 2], [3, 2]), s).toEqual(['.......', '.......', '...#...', '.......', '.......']);
  expect(draw('rect', [-2, -2], [1, 1])).toEqual(['.#.....', '##.....', '.......', '.......', '.......']); expect(shapeCells('line', { x: 9, y: 9 }, { x: 12, y: 9 }, 7, 5)).toEqual([]);
});

test('@quick a fill stops where the ground changes and does not slip through a corner', () => {
  const m = ['..#..', '..#..', '##...', '.....'], key = (x, y) => m[y][x];
  expect(pic(floodCells(0, 0, 5, 4, key), 5, 4)).toEqual(['##...', '##...', '.....', '.....']); expect(floodCells(4, 0, 5, 4, key)).toHaveLength(12); expect(floodCells(9, 9, 5, 4, key)).toEqual([]);
});

test('on a phone: a rectangle by drag, a line by two taps, Cancel, a filled room, one undo step each, and no wall over a token', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await page.locator('#tabledrawer select[aria-label="New map size"]').selectOption('10'); await page.getByRole('button', { name: 'Create map' }).click(); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc 1', x: 1, y: 3 })); await page.waitForFunction(() => !!window.__pdTable.view().game.pos['m:Orc 1']);
  const cv = page.locator('#tabledrawer canvas[data-map]'), count = k => page.evaluate(k => window.__pdTable.view().game.map.cells.filter(c => c === k).length, k), tool = v => page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption(v), shape = v => page.locator('#tabledrawer select[aria-label="Paint shape"]').selectOption(v), panel = page.locator('#tabledrawer');
  const at = async (x, y) => { const { position: p } = await on(cv, { x: x * 40 + 20, y: y * 40 + 20 }), r = await cv.boundingBox(); return [r.x + p.x, r.y + p.y]; }, tap = async (x, y) => cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 }));
  await tool('s'); await shape('rect'); await expect(panel).toContainText('drag from one end to the other, or tap both ends'); await cv.scrollIntoViewIfNeeded();
  await page.mouse.move(...await at(1, 1)); await page.mouse.down(); await page.mouse.move(...await at(4, 3)); await page.mouse.move(...await at(5, 5)); expect(await count('s')).toBe(0); await page.screenshot({ path: 'test-results/shots/pd340-preview.png' }); await page.mouse.up();
  await expect.poll(() => count('s')).toBe(15); expect(await page.evaluate(() => !!window.__pdTable.view().game.pos['m:Orc 1'])).toBe(true); await expect(panel).toContainText('A token is standing there');   // 16 cells, one of them the orc's
  await page.getByRole('button', { name: 'Undo edit' }).click(); await expect.poll(() => count('s')).toBe(0); await page.getByRole('button', { name: 'Redo edit' }).click(); await expect.poll(() => count('s')).toBe(15);
  await page.evaluate(() => window.__pdTable.submit('g/unplace', { key: 'm:Orc 1' })); await page.waitForFunction(() => !window.__pdTable.view().game.pos['m:Orc 1']); await shape('free'); await tap(1, 3); await expect.poll(() => count('s')).toBe(16);   // the gap the orc left is closed, or the fill would run out through it
  await tool('d'); await shape('fill'); await tap(3, 3); await expect.poll(() => count('d')).toBe(9);
  await tool('w'); await shape('line'); await tap(7, 1); await expect(page.getByRole('button', { name: 'Cancel shape' })).toBeVisible(); expect(await count('w')).toBe(0); await page.getByRole('button', { name: 'Cancel shape' }).click(); await expect(page.getByRole('button', { name: 'Cancel shape' })).toHaveCount(0);
  await tap(7, 1); await expect(page.getByRole('button', { name: 'Cancel shape' })).toBeVisible(); await tap(7, 8); await expect.poll(() => count('w')).toBe(8);
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); await page.screenshot({ path: 'test-results/shots/pd340-done.png' });
  await tool('secret'); await expect(page.locator('#tabledrawer select[aria-label="Paint shape"]')).toHaveCount(0);
});
