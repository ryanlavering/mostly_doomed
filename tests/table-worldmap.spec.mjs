// MD-30: the world map: what the party has seen of the places it came through, for everybody, on one sheet (docs/design/world.md).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, until, justMe } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { MAX_OLD, MAX_PICTURES } from '../src/table/worldstate.js';
import { layout, floorsOf, floorName, waysText } from '../src/table/worldpane.js';
import { makeMap, encode } from '../src/map/grid.js';
import { isoLayout, trailOf, pathOf, strands, HALF_W, HALF_H, LIFT, levelColor } from '../src/map/isoworld.js';

const enc = encode(makeMap(12, 10)), place = (id, at, ways = [], kind = 'forest') => ({ id, place: kind, name: `${kind} ${id}`, at, enc, ways: ways.map(([dir, taken]) => ({ x: 1, y: 1, dir, name: '', ...(taken ? { taken: true } : {}) })) });
const start = () => { let n = 0, g = { ...game.init(), dm: 'dm' }; return { get g() { return g; }, set g(v) { g = v; }, red: (d, a = 'dm') => (g = game.reduce(g, { k: 'g/world', d, a, s: ++n }, { host: 'dm', isActive: () => true })) }; };

test('@quick the world map comes from the DM alone, one place at a time, and stays within bounds', () => {
  const s = start(), p1 = place('p1', [0, 0, 0], [['e', true]]), p2 = place('p2', [1, 0, 0], [['w', true]]);
  expect(s.red({ w: 'a', here: 'p1', place: p1 }, 'p').world).toBe(null); s.red({ w: 'a', here: 'p1', place: p1 }); s.red({ w: 'a', here: 'p2', place: p2 }); expect(s.g.world).toEqual({ w: 'a', here: 'p2', places: { p1, p2 } });
  const was = s.g; for (const bad of [{ w: 'a', here: 'p1', place: { ...p1, enc: '9' } }, { w: 'a', here: 'p9', place: place('p9', [1, 0, 0]) }, { here: 'p1' }, null]) expect(s.red(bad)).toBe(was);
  expect(s.red({ w: 'a', here: 'nowhere' }).world.here).toBe(''); expect(Object.keys(s.red({ w: 'b', here: 'p1', place: p1 }).world.places)).toEqual(['p1']); expect(s.red({ clear: true }).world).toBe(null);
  for (let i = 1; i <= 305; i++) s.red({ w: 'a', here: 'p' + i, place: place('p' + i, [i, 0, 0], [['w', true], ['n', false]]) });
  const all = Object.values(s.g.world.places); expect(all, 'MD-280: nothing is forgotten').toHaveLength(305); expect(all.filter(p => p.enc)).toHaveLength(MAX_PICTURES); expect(all.at(-1).enc).toBe(enc);
  expect(s.g.world.places.p1).toEqual({ id: 'p1', place: 'forest', name: '', at: [1, 0, 0], enc: '', ways: [{ x: 0, y: 0, dir: 'w', name: '', taken: true }, { x: 0, y: 0, dir: 'n', name: '' }] }); expect(JSON.stringify(s.g.world).length).toBeLessThan(305 * 200 + MAX_PICTURES * enc.length);
  s.red({ w: 'a', here: 'p1', place: place('p1', [1, 0, 0]) }); expect(s.g.world.places.p1.enc, 'back there: as it looks now').toBe(enc);
});
test('@quick MD-280: places the table had lost come back from the DM as what they were and where, never over one it knows', () => {
  const s = start(), old = (id, at, kind) => ({ ...place(id, at, [['e', true]], kind), name: '', enc: '' }); s.red({ w: 'a', here: 'p9', place: place('p9', [0, 0, 0]) }); const was = s.g;
  for (const [d, a] of [[{ w: 'a', old: [old('p1', [4, 0, 0])] }, 'p'], [{ w: 'a', old: [old('p1', [0, 0, 0]), { ...old('p2', [3, 0, 0]), heard: true }, old('p9', [7, 0, 0]), null] }, 'dm']]) expect(s.red(d, a)).toBe(was);
  s.red({ w: 'a', old: [{ ...old('p1', [1, 0, 0]), name: 'Inn', enc }, old('p2', [0, 1, 0]), old('p3', [0, 1, 0])] }); expect(Object.keys(s.g.world.places)).toEqual(['p1', 'p2', 'p9']); expect(s.g.world.places.p1).toMatchObject({ name: '', enc: '' }); expect(s.g.world.here).toBe('p9');
  s.red({ w: 'a', old: Array.from({ length: MAX_OLD + 9 }, (_, i) => old('p' + (20 + i), [20 + i, 0, 0])) }); expect(Object.keys(s.g.world.places)).toHaveLength(3 + MAX_OLD);
});
test('@quick the layout: a line for a way taken, a stub for one that is not, floors apart, far places near', () => {
  const places = Object.fromEntries([place('p1', [0, 0, 0], [['e', true], ['n', false], ['down', true]]), place('p2', [1, 0, 0], [['w', true], ['up', false]]), place('p3', [0, 0, -1], [['up', true]], 'cave'), place('p4', [5, 0, 0], [])].map(p => [p.id, p])), w = { w: 'a', here: 'p1', places }, l = layout(w, 0);
  expect(l.spots.map(s => [s.p.id, s.x, s.y])).toEqual([['p1', 0, 0], ['p2', 1, 0], ['p4', 2.4, 0]]); expect(l.lines.map(x => x.map(s => s.p.id))).toEqual([['p1', 'p2']]); expect(l.stubs).toEqual([{ x: 0, y: 0, dir: 'n' }]);
  expect(floorsOf(w)).toEqual([0, -1]); expect([2, 1, 0, -1, -2].map(floorName)).toEqual(['Above 2', 'Above', 'Ground', 'Below', 'Below 2']);
  expect(waysText(w, places.p1).map(e => [e.text, e.to])).toEqual([['East: Forest', 'p2'], ['North: nobody has gone this way', ''], ['Down: Cave', 'p3']]);
});
for (const width of [320, 390]) test(`the world map at ${width} px: it opens from the map and the menu, places open large, floors, zoom, Here, and back`, async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await expect(page.locator('[data-worldbtn]')).toBeHidden();
  const go = async how => {   // a place by hand, or past a side
    await page.evaluate(async ({ place, dir }) => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), { OPPOSITE } = await import('/src/map/entries.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); window.__was = t.view().game.map; t.submit('g/pause', { on: false });
      if (dir) S.beginNext(t, t.view().game, null, OPPOSITE[dir]); else S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, place: 1 + T.tableOf('place').list.findIndex(p => p.id === place) }); }, how);
    await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map !== window.__was && g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; }, null, { timeout: 15000 });
    await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));
  }, world = () => page.evaluate(() => window.__pdTable.view().game.world);
  await go({ place: 'tavern' }); await until(page, () => (window.__pdTable.view().game.world || {}).here === 'p1');
  const dir = await page.evaluate(async () => { const w = (await import('/src/table/journey.js')).loadWorld(window.__pdTable); return w.nodes[w.here].ways[1].dir; });
  await go({ dir }); await until(page, () => window.__pdTable.view().game.world.here === 'p2');
  const w = await world(), known = await page.evaluate(async () => { const w = (await import('/src/table/journey.js')).loadWorld(window.__pdTable); return w.nodes.p2.ways.filter(e => w.nodes.p2.taken.includes(e.dir)).length; }); expect(known).toBe(1); expect(w.places.p1.ways.find(e => e.dir === dir) || w.places.p2.ways.find(e => e.taken)).toBeTruthy();
  expect(JSON.stringify(w)).not.toMatch(/staged|loot|secret|unrevealed|land/);
  // from the map
  await page.locator('[data-worldbtn]').click(); const sheet = page.locator('[data-sheet="world"]'), here = sheet.locator('.wmhere'); await sheet.locator('[data-worldview]').click(); await expect(here).toBeVisible();   // the flat map; the one from above has its own test
  await expect(here).toHaveAttribute('data-place', 'p2');
  const inBox = () => page.evaluate(() => { const a = document.querySelector('.wmhere').getBoundingClientRect(), b = document.querySelector('.wmbox').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }); await expect.poll(inBox).toBe(true);
  for (let i = 0; i < 4; i++) await sheet.getByRole('button', { name: 'Zoom in' }).click(); await page.evaluate(() => { document.querySelector('.wmbox').scrollTo(0, 0); }); await sheet.getByRole('button', { name: 'Show where the party is' }).click(); await expect.poll(inBox).toBe(true);
  for (let i = 0; i < 9; i++) await sheet.getByRole('button', { name: 'Zoom out' }).click(); expect(await page.evaluate(() => [...document.querySelectorAll('.wmp')].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('[data-sheet="world"]').scrollWidth <= document.querySelector('[data-sheet="world"]').clientWidth + 1)).toBe(true);
  // a redraw of the table leaves the map where it was dragged to
  for (let i = 0; i < 6; i++) await sheet.getByRole('button', { name: 'Zoom in' }).click(); const spot = () => page.evaluate(() => { const b = document.querySelector('.wmbox'); return [Math.round(b.scrollLeft), Math.round(b.scrollTop)]; }); await page.evaluate(() => { document.querySelector('.wmbox').scrollTo(7, 9); }); const at = await spot(); await page.evaluate(() => window.__pdTable.emit('state')); expect(await spot()).toEqual(at);
  // a place large, on to the next by its way, back
  await sheet.getByRole('button', { name: 'Show where the party is' }).click(); await here.click(); await expect(sheet.getByText('The party is here.')).toBeVisible(); await expect(sheet.locator('.wmone canvas')).toBeVisible(); await sheet.locator('.wmways button').first().click(); await expect(sheet.locator('.wmone h3').first()).toHaveText(/^Tavern/);
  await sheet.locator('[data-wmback]').click(); await expect(sheet.locator('.wmbox')).toBeVisible(); await expect(sheet.locator('[data-place="p1"]')).toBeVisible();
  // from the menu
  await page.keyboard.press('Escape'); await expect(sheet).toBeHidden(); await page.locator('[data-menubtn]').click(); await page.locator('#tabledrawer [data-go="story"]').click(); await page.locator('[data-toworld]').click(); await sheet.locator('[data-worldview]').click(); await expect(here).toBeVisible();
});

// MD-263: the world from above
const five = () => [place('p1', [0, 0, 0], [['e', true], ['n', false], ['down', true]]), place('p2', [1, 0, 0], [['w', true], ['s', true]], 'coast'), place('p3', [1, 1, 0], [['n', true]], 'swamp'), place('p4', [0, 0, -1], [['up', true], ['e', true]], 'cave'), place('p5', [1, 0, -1], [['w', true]], 'crypt')];
test('@quick MD-263: from above no slab of a level lies under another of it, a level below is drawn straight under it and first, ways and stairs join their places', () => {
  const w = { w: 'a', here: 'p5', places: Object.fromEntries(five().map(p => [p.id, p])) }, l = isoLayout(w), at = Object.fromEntries(l.spots.map(s => [s.p.id, s]));
  for (const a of l.spots) for (const b of l.spots) if (a !== b && a.p.at[2] === b.p.at[2]) expect(Math.abs(a.x - b.x) / HALF_W + Math.abs(a.y - b.y) / HALF_H, `${a.p.id} ${b.p.id}`).toBeGreaterThanOrEqual(2);
  for (const s of l.spots) { expect(s.x - HALF_W).toBeGreaterThan(0); expect(s.y - HALF_H).toBeGreaterThan(0); expect(s.x + HALF_W).toBeLessThan(l.W); expect(s.y + HALF_H).toBeLessThan(l.H); }
  expect(at.p4.y - at.p1.y).toBe(LIFT); expect(l.down(-1) - l.down(0)).toBe(LIFT); expect(at.p4.x).toBe(at.p1.x); expect(l.spots.slice(0, 2).map(s => s.p.at[2])).toEqual([-1, -1]); expect(l.lines.map(([a, b, k]) => [a.p.id, b.p.id].sort().join('') + k).sort()).toEqual(['p1p2way', 'p1p4stairs', 'p2p3way', 'p4p5way']); expect(l.stubs.map(s => s.dir)).toEqual(['n']);
});
test('@quick MD-263: the way is the places in the order they were come to; a way walked twice is one line, as fresh as the last time (MD-271); the marks count what happened there', () => {
  const w = { w: 'a', here: 'p2', places: Object.fromEntries(five().map(p => [p.id, p])) }, at = (i, p) => ({ i, k: 'place', p, name: p }), rows = [at(0, 'p1'), { i: 1, k: 'story', how: 'note', p: 'p1' }, at(2, 'p2'), { i: 3, k: 'event', p: 'p2', e: { k: 'down', t: 'c:a' } }, { i: 4, k: 'event', p: 'p2', e: { k: 'down', t: 'm:Rat 1' } }, at(5, 'p3'), at(6, 'p2'), at(7, 'gone')], t = trailOf(rows, w);
  expect(t.stops.map(s => s.id)).toEqual(['p1', 'p2', 'p3', 'p2']); expect(t.at.get('p2')).toMatchObject({ fell: 1, notes: 0 }); expect(t.at.get('p2').visits.map(v => v.i)).toEqual([2, 6]); expect(t.at.get('p1').notes).toBe(1);
  const l = pathOf(t.stops, isoLayout(w).spots); expect(l.map(p => [p.n, p.age])).toEqual([[1, 0], [2, 1]]);
  const many = pathOf(Array.from({ length: 41 }, (_, i) => ({ id: i % 2 ? 'p2' : 'p1' })), isoLayout(w).spots); expect(many).toHaveLength(1); expect(many[0]).toMatchObject({ n: 40, age: 1 }); expect(pathOf([{ id: 'p1' }], isoLayout(w).spots)).toEqual([]);
  expect(new Set([4, 3, 2, 1, 0, -1, -2, -3, -4].map(levelColor)).size).toBe(9); expect(levelColor(-9)).toBe(levelColor(-4));
  expect(l.map(p => strands(p).length)).toEqual([1, 2]); const wide = strands(many[0]); expect(wide).toHaveLength(3); expect(wide[1]).toEqual({ x1: many[0].x1, y1: many[0].y1, x2: many[0].x2, y2: many[0].y2 }); expect(Math.hypot(wide[0].x1 - wide[2].x1, wide[0].y1 - wide[2].y1)).toBeCloseTo(10);   // MD-272: once, twice, more
});
for (const width of [320, 390, 1280]) test(`MD-263 at ${width} px: the compass opens the world from above with the way through it; a slab leads to its chapter; the flat map is one tap away, and only for this look`, async ({ app, page }) => {
  test.setTimeout(45000); await page.setViewportSize({ width, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async places => {
    const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid, wait = ms => new Promise(r => setTimeout(r, ms)); t.submit('g/pause', { on: true });
    for (const id of ['p1', 'p2', 'p3', 'p2', 'p1', 'p4', 'p5']) {
      const p = places.find(x => x.id === id), cells = Array.from({ length: 120 }, (_, i) => (i * 7 + Number(id[1]) * 13) % 11 === 0 ? 's' : (i * 5) % 17 === 0 ? 'w' : 'o'), enc = G.encode({ w: 12, h: 10, cells }); M.putRawLocal(t, JSON.stringify({ enc, unrevealed: [], secret: [], label: p.name + ', noon', bg: null, staged: {}, loot: [], hiddenRows: [], autoPlaced: [], losSeen: [] }));
      M.publishMap(t, t.view().game); for (let i = 0; i < 60 && !(t.view().game.map || {}).label?.startsWith(p.name); i++) await wait(20); for (let i = 12; i < 30 && !t.submit('g/place', { key: k, x: i % 12, y: i / 12 | 0 }); i++); t.submit('g/world', { w: 'a', here: id, place: { ...p, enc } }); await wait(60);
    }
  }, five());
  await page.locator('[data-worldbtn]').click(); const sheet = page.locator('[data-sheet="world"]'), slab = id => sheet.locator(`[data-place="${id}"]`); await expect(sheet.locator('.wmiso')).toHaveCount(5); await expect(sheet.locator('line.trail')).toHaveCount(6); await page.screenshot({ path: `test-results/shots/world-above-${width}.png` });
  expect(await page.evaluate(async () => { const b = document.querySelector('.wmiso'); await new Promise(r => setTimeout(r, 400)); return b.isConnected; }), 'the slabs stay while nothing changes').toBe(true);
  const near = await page.evaluate(() => { const a = document.querySelector('.wmhere').getBoundingClientRect(), b = document.querySelector('.wmbox').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }); expect(near).toBe(true);
  expect(await sheet.locator('.wmbox').evaluate(b => { return [...b.querySelectorAll('line.trail')].every(x => { const svg = x.closest('svg'); return x.compareDocumentPosition(svg.querySelector('.slab')) & 4 && svg.compareDocumentPosition(svg.parentNode.querySelector('.wmiso')) & 4; }); }), 'the way runs behind the places').toBe(true);
  // MD-280: the level they are on is clear, the one above an outline that takes no taps; a button goes to a level; the picture fills the main view beside the column
  const level = z => sheet.locator(`[data-level="${z}"]`), box = await sheet.locator('.wmbox').boundingBox(), side = await page.locator('#tabledrawer .hsheet').boundingBox(); await expect(level(-1)).toHaveAttribute('aria-pressed', 'true'); await expect(slab('p2')).toBeHidden(); await expect(slab('p5')).toBeVisible();
  if (width === 1280) { expect(box.x + box.width).toBeLessThanOrEqual(side.x + 1); expect(box.width).toBeGreaterThan(700); await expect(sheet.locator('.wmone h3').first()).toContainText('crypt p5'); } else { expect(box.height).toBeGreaterThan(500); await expect(sheet.locator('.wmone')).toBeHidden(); }
  await level(0).click(); await expect(level(0)).toHaveAttribute('aria-pressed', 'true'); await expect(slab('p2')).toBeVisible(); await expect(slab('p5')).toBeVisible(); expect(await level(0).evaluate(e => e.offsetHeight)).toBeGreaterThanOrEqual(44); await page.waitForTimeout(250); await expect(level(0), 'and stays there').toHaveAttribute('aria-pressed', 'true');
  await slab('p2').click(); await expect(slab('p2')).toHaveClass(/wmsel/); await expect(sheet.locator('.wmbox')).toBeVisible(); await expect(sheet.locator('.wmone h3').first()).toContainText('coast p2'); await expect(sheet.locator('[data-visit]')).toHaveCount(2); await page.screenshot({ path: `test-results/shots/world-one-${width}.png` });
  await sheet.locator('[data-visit]').last().click(); await expect(page.locator('[data-sheet="log"] .slhere')).toBeInViewport(); const map = page.locator('[data-moment]'), body = page.locator('#tabledrawer .sbody'); await expect(map).toHaveAttribute('data-shows', 'place'); await expect(map.locator('.slcap')).toContainText('coast p2');
  // step 4: the way grows with the reading; a slab leads to its chapter
  await map.locator('.slflip').click(); await expect(map).toHaveAttribute('data-been', 'p1 p2 p3 p2'); await page.screenshot({ path: `test-results/shots/moment-world-${width}.png` }); await page.locator('[data-storylog]').click(); await page.locator('[data-depth="turns"]').click(); await body.evaluate(b => { b.scrollTop = b.scrollHeight; b.dispatchEvent(new Event('scroll')); }); await page.locator('.slplace').last().click(); await expect(map).toHaveAttribute('data-been', 'p1 p2 p3 p2 p1 p4 p5'); await page.screenshot({ path: `test-results/shots/moment-world-all-${width}.png` });
  await page.locator('.slplace').first().click(); await expect(map).toHaveAttribute('data-been', 'p1'); { const b = await map.boundingBox(); await map.locator('canvas').click({ position: { x: b.width / 2, y: b.height / 2 } }); } await expect(page.locator('.slplace').first()).toHaveClass(/slhere/); await map.locator('.slflip').click(); await expect(map).toHaveAttribute('data-shows', 'place');
  await page.locator('#tabledrawer .hsheet .sx').click();
  await page.locator('[data-worldbtn]').click(); await sheet.locator('[data-worldview]').click(); await expect(sheet.locator('.wmiso')).toHaveCount(0); await expect(sheet.locator('.wmp').first()).toBeVisible(); await expect(sheet.locator('[data-worldview]')).toHaveText('3D map');
  await page.screenshot({ path: `test-results/shots/world-flat-${width}.png` }); await sheet.locator('[data-worldview]').click(); await expect(sheet.locator('.wmiso')).toHaveCount(5); await expect(sheet.locator('line.trail')).toHaveCount(6); await expect(sheet.locator('[data-worldview]')).toHaveText('Flat map'); await page.screenshot({ path: `test-results/shots/world-back-${width}.png` }); await sheet.locator('[data-worldview]').click(); await expect(sheet.locator('.wmiso')).toHaveCount(0); await page.locator('#tabledrawer .hsheet .sx').click(); await page.locator('[data-worldbtn]').click(); await expect(sheet.locator('.wmiso')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('MD-280: a game that had lost places gets them back from the DM\'s own record; an old place is a plain tile without a name, one with a piece of the story has its picture; scrolling makes another level clear; alone no word about the players', async ({ app, page }) => {
  test.setTimeout(45000); await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async places => {
    const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), C = await import('/src/table/chronicle.js'), W = await import('/src/table/worldpane.js'), t = window.__pdTable, wait = ms => new Promise(r => setTimeout(r, ms)), enc = G.encode(G.makeMap(12, 10)); t.submit('g/pause', { on: true });
    const nodes = Object.fromEntries(places.map(p => [p.id, { id: p.id, place: p.place, land: 'forest', at: p.at, name: p.name, ways: p.ways.map(e => ({ ...e, name: 'secret way' })), taken: p.ways.filter(e => e.taken).map(e => e.dir), w: 12, h: 10 }])); nodes.p6 = { ...nodes.p1, id: 'p6', at: [9, 9, 0], name: 'never told', taken: [] };
    localStorage.setItem('md.table.world.' + t.meta.roomId, JSON.stringify({ v: 1, key: 'a', n: 6, here: 'p1', nodes, recs: {} })); t.submit('g/world', { w: 'a', here: 'p1', place: { ...places[0], enc } });
    M.putRawLocal(t, JSON.stringify({ enc, unrevealed: [], secret: [], label: 'forest p1', bg: null, staged: {}, loot: [], hiddenRows: [], autoPlaced: [], losSeen: [], entries: places[0].ways.map(e => ({ x: e.x, y: e.y, name: '', dir: e.dir })) })); M.publishMap(t, t.view().game); await wait(300); t.emit('state'); W.tickWorld(t, t.view().game);
    await C.flush(); await C.bring(String(t.meta.roomId), [{ k: 'place', name: 'coast, noon', p: 'p2' }, { k: 'story', how: 'note', id: 's1', t: 'A letter', p: 'p2' }, { k: 'frame', why: 'left', map: enc, pos: {}, who: {}, p: 'p2' }, { k: 'place', name: 'swamp, noon', p: 'p3' }, { k: 'frame', why: 'left', map: enc, pos: {}, who: {}, p: 'p3' }].map((r, i) => ({ ...r, i: 90000 + i, c: i })));
  }, five());
  await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.world.places).sort().join())).toBe('p1,p2,p3,p4,p5'); expect(await page.evaluate(() => { const { p1, ...lost } = window.__pdTable.view().game.world.places; return JSON.stringify(lost); }), 'what it was and where, no names').not.toMatch(/secret way|never told/);
  await expect(page.locator('#tabledrawer [data-unpublished]')).toHaveCount(0);
  await page.locator('[data-worldbtn]').click(); const sheet = page.locator('[data-sheet="world"]'), slab = id => sheet.locator(`[data-place="${id}"]`); await expect(slab('p2').locator('canvas')).toHaveCount(1); await expect(slab('p3')).toHaveClass(/wmplain/); await expect(slab('p3').locator('canvas')).toHaveCount(0);
  await expect(sheet.locator('[data-floor="0"] .wmin')).toHaveCount(2); await expect(sheet.locator('[data-floor="0"] .wmin', { hasText: 'Coast' })).toHaveCount(1); await slab('p3').click(); await expect(sheet.locator('.wmone canvas')).toBeVisible();   // large: as this device wrote it down
  await sheet.locator('[data-wmback]').click(); await expect(sheet.locator('.wmone')).toBeHidden(); const kept = await slab('p2').evaluate(e => (window.__tile = e, true)); expect(kept).toBe(true);
  for (let i = 0; i < 4; i++) await sheet.getByRole('button', { name: 'Zoom in' }).click();
  await sheet.locator('.wmbox').evaluate(b => { const e = b.querySelector('[data-place="p5"]').getBoundingClientRect(), r = b.getBoundingClientRect(); b.scrollLeft += e.left + e.width / 2 - r.left - r.width / 2; b.scrollTop += e.top + e.height / 2 - r.top - r.height / 2; }); await expect(sheet.locator('[data-level="-1"]')).toHaveAttribute('aria-pressed', 'true'); await expect(slab('p2')).toBeHidden();
  await page.evaluate(() => { const t = window.__pdTable, w = t.view().game.world; t.submit('g/world', { w: 'a', here: '' }); }); await expect(sheet.locator('.wmhere')).toHaveCount(0); expect(await slab('p2').evaluate(e => e === window.__tile), 'a tile is kept, not built anew').toBe(true);
});
test('@quick MD-273: a floor nobody has seen under one they have is there as a shape of its own, not as a place', () => {
  const w = { w: 'a', here: 'p2', places: { p1: place('p1', [0, 0, 0], [['up', true]]), p2: place('p2', [0, 0, 1], [['down', true], ['e', true]]), p3: place('p3', [1, 0, 2], []), p4: place('p4', [1, 0, 1], [['w', true]]) } }, l = isoLayout(w); expect(l.spots).toHaveLength(4); expect(l.ghosts.map(s => s.p.at)).toEqual([[1, 0, 0]]); expect(l.ghosts[0].x).toBe(l.spots.find(s => s.p.id === 'p4').x); expect(l.ghosts[0].y).toBeGreaterThan(l.spots.find(s => s.p.id === 'p4').y); expect(l.ghosts[0].y + HALF_H).toBeLessThan(l.H);
  expect(isoLayout({ w: 'a', here: 'p4', places: { p4: place('p4', [0, 0, -1], []) } }).ghosts).toEqual([]);
});
