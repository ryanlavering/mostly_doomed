// MD-103: each kind of square has a look of its own: water dark and flat, cover and walls standing on the floor; the edges tell nothing of a square nobody has seen.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, showBoard, editMap } from './helpers/table.mjs';
import { encode, decode } from '../src/map/grid.js';
import { findPath, fits } from '../src/map/path.js';
import { visibleCells } from '../src/map/los.js';
import { coverOf } from '../src/table/range.js';
import { artOf, coverArt, joinOf, largeOf, solidify, bandOf, largeArt, lookOf, variantOf, KITS, COLORS } from '../src/map/tiles.js';
import { LARGE } from '../src/map/art/cover.js';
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

test('@quick MD-172: a table goes on over the edge to the next one, only as far as is seen; cabinets, barrels and graves stay single', () => {
  const row = { 1: 'h', 2: 'h', 3: 'h', 5: 't', 6: 't' }, at = (x, y) => x < 0 || y < 0 || x > 7 || y > 2 ? undefined : y === 1 ? row[x] || 'o' : 'o', dark = (x, y) => x === 3 ? 'u' : at(x, y);
  expect([1, 2, 3].map(x => joinOf('h', x, 1, at, 'room'))).toEqual([2, 3, 1]); expect(joinOf('h', 2, 1, dark, 'room'), 'next to a square nobody has seen it ends').toBe(1); expect(joinOf('t', 5, 1, at, 'room')).toBe(0); for (const kit of Object.keys(KITS)) if (kit !== 'room' && kit !== 'farm') expect(joinOf('h', 2, 1, at, kit)).toBe(0); expect(joinOf('h', 2, 1, at, 'farm'), 'a fence').toBe(3);   // a street: only by a wall (MD-173)
  const span = (l, y0, y1) => { const m = l.filter(([, y, , h]) => y < y1 && y + h > y0); return [Math.min(...m.map(r => r[0])), Math.max(...m.map(r => r[0] + r[2]))]; }, tall = l => [Math.min(...l.map(r => r[1])), Math.max(...l.map(r => r[1] + r[3]))];
  const lone = span(coverArt('h', 0, 'room'), 4, 5); expect(lone[0]).toBeGreaterThan(0); expect(lone[1]).toBeLessThan(8); expect(span(coverArt('h', 0, 'room', 2), 4, 5)).toEqual([lone[0], 8]); expect(span(coverArt('h', 1, 'room', 3), 4, 5), 'the middle, whatever the variant').toEqual([0, 8]); expect(span(coverArt('h', 0, 'room', 1), 4, 5)).toEqual([0, lone[1]]);
  expect(tall(coverArt('h', 0, 'room', 12))).toEqual([0, 8]); expect(tall(coverArt('h', 0, 'room', 8))[0]).toBeGreaterThan(1); for (let j = 1; j < 16; j++) for (const [x, y, w, h] of coverArt('h', 0, 'room', j)) expect(x >= 0 && y >= 0 && x + w <= 8 && y + h <= 8).toBe(true);
});
test('@quick MD-173: in a street the green stands by the walls, joined to a hedge, and the goods in the open', () => {
  const rows = ['ssssssss', 'ohhhotoo', 'oooooooo', 'ohhhoooo'], at = (x, y) => (rows[y] || '')[x], dim = (x, y) => y === 0 ? 'u' : at(x, y), green = l => l.some(r => r[4] === '#47763a');
  for (let x = 0; x < 8; x++) { expect(KITS.street[lookOf('h', x, 1, at, 'street') & 1]).toBe('bush'); expect(KITS.street[lookOf('t', x, 1, at, 'street') & 1]).toBe('bush'); expect(KITS.street[lookOf('h', x, 3, at, 'street') & 1]).toBe('crate'); expect(KITS.street[lookOf('h', x, 1, dim, 'street') & 1], 'a wall nobody has seen is not told').toBe('crate'); }
  expect([1, 2, 3].map(x => joinOf('h', x, 1, at, 'street'))).toEqual([2, 3, 1]); expect(joinOf('h', 2, 3, at, 'street')).toBe(0); expect(joinOf('h', 2, 1, dim, 'street')).toBe(0); expect(lookOf('h', 3, 4, at, 'cave')).toBe(variantOf(3, 4));
  for (let j = 1; j < 16; j++) { const l = coverArt('h', 1, 'street', j); expect(green(l)).toBe(true); for (const [x, y, w, h] of l) expect(x >= 0 && y >= 0 && x + w <= 8 && y + h <= 8, `${j}: ${[x, y, w, h]}`).toBe(true); }
});
test('@quick MD-174: a block of two by two with nothing beside it is one large thing, once all of it is seen', () => {
  const rows = ['oooooooo', 'otoooooo', 'oottoooo', 'oooooooo', 'ohhooott', 'ohhoohtt'], grid = l => (x, y) => (l[y] || '')[x], free = grid(['oooo', 'otto', 'otto', 'oooo']), solid = grid(['oooo', 'oTTo', 'oTTo', 'oooo']), q = (at, k, kit, x, y) => largeOf(k, x, y, at, kit);
  expect([[1, 1], [2, 1], [1, 2], [2, 2]].map(([x, y]) => q(solid, 'T', 'ruin', x, y))).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]].map(([qx, qy]) => ({ pic: q(solid, 'T', 'ruin', 1, 1).pic, qx, qy })));
  expect(q((x, y) => x === 2 && y === 2 ? 'u' : solid(x, y), 'T', 'ruin', 1, 1), 'one square not seen').toBe(null); expect(q(grid(rows), 't', 'ruin', 6, 4), 'cover beside it').toBe(null); expect(q(grid(rows), 't', 'ruin', 2, 2)).toBe(null); expect(q(grid(rows), 'h', 'ruin', 1, 4).pic).toBe('dry');
  expect(q(free, 't', 'ruin', 1, 1), 'what looks like a statue blocks').toBe(null); expect(q(free, 't', 'room', 1, 1)).toBe(null); expect(q(free, 't', 'wild', 1, 1)).toBe(null); expect(q(free, 't', 'wood', 1, 1).pic).toMatch(/^tree/);
  for (const pic of Object.keys(LARGE)) for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const l = largeArt({ pic, qx, qy }); expect(l.length, pic).toBeGreaterThan(5); for (const [x, y, w, h, c] of l) { expect(x >= 0 && y >= 0 && x + w <= 8 && y + h <= 8).toBe(true); expect(c).toMatch(/^#[0-9a-f]{6}$/); } }
});
test('@quick MD-183: a statue painted by hand blocks, what is left of one does not; never beside a wall, in other places or under somebody', () => {
  const map = l => ({ w: l[0].length, h: l.length, cells: [...l.join('')] }), rows = m => Array.from({ length: m.h }, (_, y) => m.cells.slice(y * m.w, (y + 1) * m.w).join('')), ring = k => ['oooo', `o${k}${k}o`, `o${k}${k}o`, 'oooo'];
  expect(rows(solidify(map(ring('t')), 'ruin'))).toEqual(ring('T')); expect(rows(solidify(map(ring('h')), 'tomb'))).toEqual(ring('H')); expect(rows(solidify(map(ring('T')), 'ruin'))).toEqual(ring('T'));
  for (const [k, kit] of [['h', 'ruin'], ['t', 'wood'], ['h', 'street'], ['t', 'wild'], ['t', 'room']]) expect(rows(solidify(map(ring(k)), kit)), kit).toEqual(ring(k));   // fountains and trees one can walk through
  expect(rows(solidify(map(['oooo', 'oToo', 'oTTo', 'oooo']), 'ruin'))).toEqual(['oooo', 'otoo', 'otto', 'oooo']); expect(rows(solidify(map(['osoo', 'otto', 'otto', 'oooo']), 'ruin'))[1]).toBe('otto');
  expect(rows(solidify(map(ring('t')), 'ruin', (x, y) => x === 2 && y === 1))).toEqual(ring('t'));
});
test('@quick MD-183: solid cover: nobody walks through it, one sees and shoots over it, and it covers', () => {
  const m = decode('7x3:7o3o1T3o7o'), way = k => { const w = decode(`7x1:3o1${k}3o`); return findPath(w, { x: 0, y: 0, sz: 1 }, { x: 6, y: 0 }, [], '555', 0, 6000)?.path; };
  expect(encode(m)).toBe('7x3:10o1T10o'); expect(fits(m, 3, 1, 1)).toBe(false); expect(fits(m, 2, 1, 1)).toBe(true); expect(way('t')).toBeTruthy(); expect(way('T')).toBeFalsy(); expect(visibleCells(m, 0, 1).has('6,1')).toBe(true);
  const c = k => coverOf(decode(`7x1:3o1${k}3o`), { x: 0, y: 0, sz: 1 }, { x: 6, y: 0, sz: 1 }).ac; expect([c('H'), c('T'), c('h'), c('t')]).toEqual([2, 5, 2, 5]);
});
test('MD-172, MD-176: cover hides only the lower part of whoever is in it, standing or walking, and never someone before it', async ({ app, page }) => {
  const near = (b, y, h) => { expect(b.y).toBeCloseTo(y, 6); expect(b.h).toBeCloseTo(h, 6); };
  near(bandOf(3, 5), 5.5625, .4375); expect(bandOf(3, 5).at).toEqual([[3, 5]]); near(bandOf(3, 5, 2), 6.5625, .4375); expect(bandOf(3, 5, 2).at).toEqual([[3, 6], [4, 6]]); expect(bandOf(3.5, 5).at).toEqual([[3, 5], [4, 5]]); expect(bandOf(3, 5.25).at).toEqual([[3, 5], [3, 6]]); expect(bandOf(3, 5.5).at).toEqual([[3, 6]]);
  await app.open(); const r = await page.evaluate(async () => { const T = await import('/src/map/tiles.js'), C = 48, out = {};   // a token walks down through a large piece, a sixteenth of a square at a time
    for (const [k, kit] of [['h', 'street'], ['h', 'ruin'], ['t', 'wood']]) { const at = (i, j) => i < 0 || j < 0 || i > 3 || j > 5 ? undefined : i > 0 && i < 3 && j > 0 && j < 3 ? k : 'o', hid = [], top = [];
      for (let y = 0; y <= 3; y += 1 / 16) { const cv = document.createElement('canvas'); cv.width = 4 * C; cv.height = 6 * C; const x = cv.getContext('2d'), b = T.bandOf(1.5, y); for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) T.drawTile(x, at(i, j), i, j, C, at, false, kit);
        const pics = b.at.filter(([i, j]) => at(i, j) === k).map(([i, j]) => [T.liftCover(cv, k, i, j, C, kit, 1, at), i * C, j * C]); x.clearRect(0, 0, cv.width, cv.height); x.beginPath(); x.rect(b.x * C, Math.round(b.y * C), C, Math.round(b.h * C)); x.clip(); for (const p of pics) x.drawImage(...p);
        const d = x.getImageData(1.5 * C, y * C, C, C).data; let n = 0, up = 0; for (let q = 3; q < d.length; q += 4) if (d[q]) { n++; if ((q >> 2) / C < C / 2) up++; } hid.push(n / C / C); top.push(up); }
      out[kit + k] = { hid, top }; } return out; });
  for (const [id, { hid, top }] of Object.entries(r)) { expect(Math.max(...top), id).toBe(0); expect(Math.min(...hid.slice(16, 33)), id + ' behind it all the way').toBeGreaterThan(.1); expect(hid.at(-1), id + ' before it').toBe(0); for (let i = 1; i < hid.length; i++) expect(Math.abs(hid[i] - hid[i - 1]), id + ' no jump at ' + i / 16).toBeLessThan(.13); }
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
