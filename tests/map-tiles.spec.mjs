// MD-103: each kind of square has a look of its own: water dark and flat, cover and walls standing on the floor; the edges tell nothing of a square nobody has seen.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, showBoard, editMap } from './helpers/table.mjs';
import { artOf, coverArt, variantOf, KITS, COLORS } from '../src/map/tiles.js';
import { moodOf, cleanMood, PLACES } from '../src/map/scenetables.js';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/* the 8 by 8 picture as rows of colours */
const paint = (k, same = () => true, v = 0) => { const p = Array.from({ length: 8 }, () => Array(8).fill('')); for (const [a, b, w, h, c] of artOf(k, same, v).map(([a, b, w, h, c]) => [Math.round(a), Math.round(b), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), c])) for (let y = b; y < Math.min(8, b + h); y++) for (let x = a; x < Math.min(8, a + w); x++) p[y][x] = c; return p; };
const blue = c => { const [r, , b] = rgb(c); return b > r + 40; };

test('@quick water is blue and wavy, cover is stone on the floor: no part of cover is blue', () => {
  for (let v = 0; v < 4; v++) { const w = paint('w', undefined, v).flat(); expect(w.every(blue), 'water ' + v).toBe(true); expect(Math.max(...w.map(c => Math.max(...rgb(c)))), 'dark and quiet').toBeLessThan(0x78); expect(w.filter(c => c !== COLORS.w).length).toBeLessThan(6); }
  for (const k of ['h', 't']) { const c = paint(k).flat(); expect(c.some(blue), k).toBe(false); expect(blue(COLORS[k])).toBe(false); expect(c.filter(x => x !== COLORS.o).length).toBeGreaterThan(9); }
  const high = k => paint(k).findIndex(r => r[4] !== COLORS.o); expect(high('t')).toBeLessThan(high('h'));   // three-quarters cover stands taller
  expect(new Set(Object.keys(COLORS).filter(k => k !== 'u').map(k => JSON.stringify(paint(k, () => false)))).size).toBe(9);
});

test('@quick cover is a rock or a bush: one small one for half, a small one before a big one for three quarters, in every combination', () => {
  const green = c => { const [r, g, b] = rgb(c); return g > r && g > b; }, bush = l => l.map(x => green(x[4]));
  expect([0, 1, 2, 3].map(v => new Set(bush(coverArt('h', v))).size)).toEqual([1, 1, 1, 1]); expect([0, 1].map(v => bush(coverArt('h', v))[0])).toEqual([false, true]);
  expect(new Set([0, 1, 2, 3].map(v => { const b = bush(coverArt('t', v)); return `${b[0]} ${b[b.length - 1]}`; })).size).toBe(4);
  for (const k of ['h', 't']) for (let v = 0; v < 4; v++) for (const [a, b, w, h] of coverArt(k, v)) expect(a >= 0 && b >= 0 && a + w <= 8 && b + h <= 8, k + v).toBe(true);
});

test('@quick each place has its own cover: stalagmites in caves, crates in streets and warehouses, tables and chairs in taverns, bushes outdoors only', () => {   // owner, 2026-12-26
  const at = id => (cleanMood(moodOf({ place: PLACES.findIndex(p => p.id === id) + 1, time: 1, weather: 1 })) || {}).kit, has = id => KITS[at(id) || 'wild'].join(' ');
  expect(['cave', 'mine', 'street-market', 'warehouse', 'tavern', 'upper-floor', 'ruined-keep', 'forest'].map(has)).toEqual(['rock spike', 'rock spike', 'crate bush', 'crate barrel', 'table chair', 'table chair', 'statue bush', 'rock bush']);
  expect(PLACES.filter(p => !p.out && has(p.id).includes('bush')).map(p => p.id)).toEqual([]); expect(cleanMood({ time: 'noon', sky: 'clear', far: 12, kit: '<b>' }).kit).toBeUndefined(); expect(cleanMood({ time: 'noon', sky: 'clear', far: 12, kit: 'toString' }).kit).toBeUndefined();
  const bad = []; for (const kit of Object.keys(KITS)) { const l = k => [0, 1, 2, 3].map(v => coverArt(k, v, kit)), top = x => Math.min(...x.map(r => r[1]));
    if (new Set([...l('h'), ...l('t')].map(x => JSON.stringify(x))).size !== 8) bad.push(kit + ': not all different'); if (Math.max(...l('t').map(top)) >= Math.min(...l('h').map(top))) bad.push(kit + ': three quarters is no taller than half');
    for (const x of [...l('h'), ...l('t')]) for (const [a, b, w, h] of x) if (a < 0 || b < 0 || a + w > 8 || b + h > 8) bad.push(`${kit}: over the edge ${[a, b, w, h]}`); }
  expect(bad).toEqual([]);
});

test('@quick walls stand out from the floor and from what nobody has seen, by torch, by darkvision and as remembered too', () => {   // owner, 2026-12-26
  const mix = (c, [o, a]) => c.map((v, i) => v * (1 - a) + rgb(o)[i] * a), light = c => c[0] * .3 + c[1] * .59 + c[2] * .11, gap = (a, b, l) => light(l.reduce(mix, rgb(a))) - light(l.reduce(mix, rgb(b)));
  for (const [l, least] of [[[], 35], [[['#ffb45a', .2]], 25], [[['#182650', .52]], 15]]) { expect(gap(COLORS.s, COLORS.o, l)).toBeGreaterThan(least); expect(light(l.reduce(mix, rgb(COLORS.s)))).toBeGreaterThan(50); }
});

test('@quick depth is only hinted at: one thin line at the far edge of water and at the foot of a wall; the same square always looks the same', () => {
  const near = (a, b) => Math.max(...rgb(a).map((v, i) => Math.abs(v - rgb(b)[i]))), w = paint('w', () => false, 3), p = paint('w', undefined, 3);   // owner, 2026-12-25: "super subtle"
  expect(w.slice(1)).toEqual(p.slice(1)); expect(w[0]).not.toEqual(p[0]); expect(near(w[0][3], COLORS.w)).toBeLessThan(20); expect(Math.max(...paint('s', () => false).flat().map(c => near(c, COLORS.s)))).toBeLessThan(36);
  expect(new Set(paint('s').flat()).size).toBe(1); expect(new Set(paint('s', () => false).flat()).size).toBeGreaterThan(2);
  expect(variantOf(3, 4)).toBe(variantOf(3, 4)); expect(new Set(Array.from({ length: 40 }, (_, i) => variantOf(i, i % 5))).size).toBe(4);
});

test('the board shows them; whoever is in cover stands behind it', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context); await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const t = window.__pdTable, mp = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), j = JSON.parse(mp.rawLocal(t)), m = G.decode(j.enc), put = (x, y, k) => { m.cells[y * m.w + x] = k; };
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) put(x, y, x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1 ? 's' : 'o');
    for (const [x, y] of [[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3], [3, 4], [4, 4]]) put(x, y, 'w');
    for (const x of [6, 7, 8, 9]) { put(x, 1, 'h'); put(x, 2, 'h'); put(x, 3, 't'); put(x, 4, 't'); } for (const [x, y] of [[2, 6], [3, 6], [3, 7], [4, 6]]) put(x, y, 'd'); put(6, 6, 's'); put(7, 6, 'D'); put(8, 6, 's'); put(9, 6, 'L'); put(10, 6, 's'); put(6, 7, 'O');
    mp.putRawLocal(t, JSON.stringify({ ...j, enc: G.encode(m), unrevealed: ['4,3', '5,3'] })); });
  await until(b, () => { const m = window.__pdTable.view().game.map; return m.cells[2 * m.w + 7] === 'h' && m.cells[3 * m.w + 4] === 'u'; });
  await showBoard(b); await b.waitForTimeout(400);
  const px = (p, i, j, ax, ay) => p.evaluate(([i, j, ax, ay]) => { const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / +c.dataset.w; return '#' + [...c.getContext('2d').getImageData(Math.floor((i + ax) * C), Math.floor((j + ay) * C), 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); }, [i, j, ax, ay]);
  expect(blue(await px(b, 7, 2, .5, .75))).toBe(false); expect(blue(await px(b, 3, 3, .5, .02))).toBe(true);
  /* MD-104: somebody in cover stands behind it, with the bar on top */
  await b.evaluate(() => { localStorage.setItem('md.table.emoji', 'off'); const P = CanvasRenderingContext2D.prototype, was = P.fillText; window.__letters = {}; P.fillText = function (w, x, y) { const c = this.canvas, C = c.width / +c.dataset.w; if (c.dataset.map !== undefined && /^[A-Z]{1,2}$/i.test(w) && this.textBaseline === 'middle') window.__letters[Math.floor(x / C) + ',' + Math.floor(y / C)] = [x / C % 1, y / C % 1].map(n => +n.toFixed(2)); return was.apply(this, arguments); }; });
  const letters = at => b.evaluate(at => window.__letters[at], at);   // owner, 2026-12-26: "Don't raise letters on cover. Let them stay as is."
  const before = [await px(b, 7, 2, .5, .8), await px(b, 8, 4, .5, .7)]; await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 7, y: 2 }); });
  await expect(b.locator('#tabledrawer canvas[data-map]')).toHaveAttribute('data-fronts', '7,2'); await b.waitForTimeout(500); expect(await letters('7,2')).toEqual([.5, .5]); expect(await px(b, 7, 2, .5, .8)).toBe(before[0]); expect(await px(b, 7, 2, .5, .3)).not.toBe(await px(b, 8, 2, .5, .3));
  await b.screenshot({ path: 'test-results/shots/tiles-half.png' }); await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'c:thorn', x: 8, y: 4 }));
  await expect(b.locator('#tabledrawer canvas[data-map]')).toHaveAttribute('data-fronts', '8,4'); await b.waitForTimeout(500); expect(await letters('8,4')).toEqual([.5, .5]); expect(await px(b, 8, 4, .5, .7)).toBe(before[1]);
  await page.evaluate(() => { const j = window.__pdTable; j.emit('state'); }); await b.screenshot({ path: 'test-results/shots/tiles-player.png' });
  await editMap(page); await page.waitForTimeout(400); await page.screenshot({ path: 'test-results/shots/tiles-edit.png' });
  expect(await page.locator('.epal.ink button[data-ink=w]').evaluate(e => getComputedStyle(e).backgroundImage)).toMatch(/url\("data:image/);
});
