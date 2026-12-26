// MD-103: each kind of square has a look of its own: water below the floor, cover and walls standing on it; the edges tell nothing of a square nobody has seen.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, showBoard, editMap } from './helpers/table.mjs';
import { artOf, variantOf, COLORS } from '../src/map/tiles.js';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/* the 8 by 8 picture as rows of colours */
const paint = (k, same = () => true, v = 0) => { const p = Array.from({ length: 8 }, () => Array(8).fill('')); for (const [a, b, w, h, c] of artOf(k, same, v)) for (let y = b; y < Math.min(8, b + h); y++) for (let x = a; x < Math.min(8, a + w); x++) p[y][x] = c; return p; };
const blue = c => { const [r, , b] = rgb(c); return b > r + 40; };

test('@quick water is blue and wavy, cover is stone on the floor: no part of cover is blue', () => {
  for (let v = 0; v < 4; v++) { const w = paint('w', undefined, v).flat(); expect(w.every(blue), 'water ' + v).toBe(true); expect(new Set(w).size).toBeGreaterThan(1); }
  for (const k of ['h', 't']) { const c = paint(k).flat(); expect(c.some(blue), k).toBe(false); expect(blue(COLORS[k])).toBe(false); expect(c.filter(x => x !== COLORS.o).length).toBeGreaterThan(30); }
  const high = k => paint(k).findIndex(r => r[4] !== COLORS.o); expect(high('t')).toBeLessThan(high('h'));   // three-quarters cover stands taller
  expect(new Set(Object.keys(COLORS).filter(k => k !== 'u').map(k => JSON.stringify(paint(k, () => false)))).size).toBe(9);
});

test('@quick the bank of a pond is drawn where the water ends, and the front of a wall where the room begins; the same square always looks the same', () => {
  const top = dir => paint('w', (dx, dy) => !(dx === dir[0] && dy === dir[1])); const plain = JSON.stringify(paint('w'));
  for (const d of [[0, -1], [1, 0], [0, 1], [-1, 0]]) expect(JSON.stringify(top(d)), d.join()).not.toBe(plain);
  const sum = c => rgb(c).reduce((a, b) => a + b); expect(sum(top([0, -1])[0][4])).toBeLessThan(sum(COLORS.w)); expect(sum(top([0, 1])[7][4])).toBeGreaterThan(sum(COLORS.w));   // the far bank shades it, the near one is lit: it lies lower
  expect(new Set(paint('s').flat()).size).toBe(1); expect(new Set(paint('s', () => false).flat()).size).toBeGreaterThan(2);
  expect(variantOf(3, 4)).toBe(variantOf(3, 4)); expect(new Set(Array.from({ length: 40 }, (_, i) => variantOf(i, i % 5))).size).toBe(4);
});

test('the board shows them, and draws no bank or wall front beside a square a player has not seen', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const t = window.__pdTable, mp = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), j = JSON.parse(mp.rawLocal(t)), m = G.decode(j.enc), put = (x, y, k) => { m.cells[y * m.w + x] = k; };
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) put(x, y, x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1 ? 's' : 'o');
    for (const [x, y] of [[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3], [3, 4], [4, 4]]) put(x, y, 'w');
    put(7, 2, 'h'); put(8, 2, 'h'); put(7, 4, 't'); put(8, 4, 't'); for (const [x, y] of [[2, 6], [3, 6], [3, 7], [4, 6]]) put(x, y, 'd'); put(6, 6, 's'); put(7, 6, 'D'); put(8, 6, 's'); put(9, 6, 'L'); put(10, 6, 's'); put(6, 7, 'O');
    mp.putRawLocal(t, JSON.stringify({ ...j, enc: G.encode(m), unrevealed: ['4,3', '5,3'] })); });
  await until(b, () => { const m = window.__pdTable.view().game.map; return m.cells[2 * m.w + 7] === 'h' && m.cells[3 * m.w + 4] === 'u'; });
  await showBoard(b); await b.waitForTimeout(400);
  const px = (p, i, j, ax, ay) => p.evaluate(([i, j, ax, ay]) => { const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / +c.dataset.w; return '#' + [...c.getContext('2d').getImageData(Math.floor((i + ax) * C), Math.floor((j + ay) * C), 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); }, [i, j, ax, ay]);
  const bank = await px(b, 4, 4, .9, .8), open = await px(b, 3, 3, .9, .8);   // the pond ends east of 4,4; east of 3,3 it goes on, unseen
  expect(blue(open)).toBe(true); expect(open).not.toBe(bank); expect(await px(b, 5, 2, .5, .5)).not.toBe(bank); expect(open).toBe(await px(b, 2, 2, .9, .8));
  expect(blue(await px(b, 7, 2, .5, .75))).toBe(false); expect(blue(await px(b, 3, 3, .5, .02))).toBe(true);
  await page.evaluate(() => { const j = window.__pdTable; j.emit('state'); }); await b.screenshot({ path: 'test-results/shots/tiles-player.png' });
  await editMap(page); await page.waitForTimeout(400); await page.screenshot({ path: 'test-results/shots/tiles-edit.png' });
  expect(await page.locator('.epal.ink button[data-ink=w]').evaluate(e => getComputedStyle(e).backgroundImage)).toMatch(/url\("data:image/);
});
