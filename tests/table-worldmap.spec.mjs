// MD-30: the world map: what the party has seen of the places it came through, for everybody, on one sheet (docs/design/world.md).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, until, justMe } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { MAX_PICTURES, MAX_PLACES } from '../src/table/worldstate.js';
import { layout, floorsOf, floorName, waysText } from '../src/table/worldpane.js';
import { makeMap, encode } from '../src/map/grid.js';

const enc = encode(makeMap(12, 10)), place = (id, at, ways = [], kind = 'forest') => ({ id, place: kind, name: `${kind} ${id}`, at, enc, ways: ways.map(([dir, taken]) => ({ x: 1, y: 1, dir, name: '', ...(taken ? { taken: true } : {}) })) });
const start = () => { let n = 0, g = { ...game.init(), dm: 'dm' }; return { get g() { return g; }, set g(v) { g = v; }, red: (d, a = 'dm') => (g = game.reduce(g, { k: 'g/world', d, a, s: ++n }, { host: 'dm', isActive: () => true })) }; };

test('@quick the world map comes from the DM alone, one place at a time, and stays within bounds', () => {
  const s = start(), p1 = place('p1', [0, 0, 0], [['e', true]]), p2 = place('p2', [1, 0, 0], [['w', true]]);
  expect(s.red({ w: 'a', here: 'p1', place: p1 }, 'p').world).toBe(null); s.red({ w: 'a', here: 'p1', place: p1 }); s.red({ w: 'a', here: 'p2', place: p2 }); expect(s.g.world).toEqual({ w: 'a', here: 'p2', places: { p1, p2 } });
  const was = s.g; for (const bad of [{ w: 'a', here: 'p1', place: { ...p1, enc: '9' } }, { w: 'a', here: 'p9', place: place('p9', [1, 0, 0]) }, { here: 'p1' }, null]) expect(s.red(bad)).toBe(was);
  expect(s.red({ w: 'a', here: 'nowhere' }).world.here).toBe(''); expect(Object.keys(s.red({ w: 'b', here: 'p1', place: p1 }).world.places)).toEqual(['p1']); expect(s.red({ clear: true }).world).toBe(null);
  for (let i = 1; i <= MAX_PLACES + 5; i++) s.red({ w: 'a', here: 'p' + i, place: place('p' + i, [i, 0, 0]) });
  const all = Object.values(s.g.world.places); expect(all).toHaveLength(MAX_PLACES); expect(all.filter(p => p.enc)).toHaveLength(MAX_PICTURES); expect(all.at(-1).enc).toBe(enc); expect(all.some(p => p.id === 'p1')).toBe(false);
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
  await page.locator('[data-worldbtn]').click(); const sheet = page.locator('[data-sheet="world"]'), here = sheet.locator('.wmhere'); await expect(here).toBeVisible(); await expect(here).toHaveAttribute('data-place', 'p2');
  const inBox = () => page.evaluate(() => { const a = document.querySelector('.wmhere').getBoundingClientRect(), b = document.querySelector('.wmbox').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }); await expect.poll(inBox).toBe(true);
  for (let i = 0; i < 4; i++) await sheet.getByRole('button', { name: 'Zoom in' }).click(); await page.evaluate(() => { document.querySelector('.wmbox').scrollTo(0, 0); }); await sheet.getByRole('button', { name: 'Show where the party is' }).click(); await expect.poll(inBox).toBe(true);
  for (let i = 0; i < 9; i++) await sheet.getByRole('button', { name: 'Zoom out' }).click(); expect(await page.evaluate(() => [...document.querySelectorAll('.wmp')].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('[data-sheet="world"]').scrollWidth <= document.querySelector('[data-sheet="world"]').clientWidth + 1)).toBe(true);
  // a redraw of the table leaves the map where it was dragged to
  for (let i = 0; i < 6; i++) await sheet.getByRole('button', { name: 'Zoom in' }).click(); const spot = () => page.evaluate(() => { const b = document.querySelector('.wmbox'); return [Math.round(b.scrollLeft), Math.round(b.scrollTop)]; }); await page.evaluate(() => { document.querySelector('.wmbox').scrollTo(7, 9); }); const at = await spot(); await page.evaluate(() => window.__pdTable.emit('state')); expect(await spot()).toEqual(at);
  // a place large, on to the next by its way, back
  await sheet.getByRole('button', { name: 'Show where the party is' }).click(); await here.click(); await expect(sheet.getByText('The party is here.')).toBeVisible(); await expect(sheet.locator('.wmone canvas')).toBeVisible(); await sheet.locator('.wmways button').first().click(); await expect(sheet.locator('.wmone h3')).toHaveText(/^Tavern/);
  await sheet.locator('[data-wmback]').click(); await expect(sheet.locator('.wmbox')).toBeVisible(); await expect(sheet.locator('[data-place="p1"]')).toBeVisible();
  // from the menu
  await page.keyboard.press('Escape'); await expect(sheet).toBeHidden(); await page.locator('[data-menubtn]').click(); await page.locator('#tabledrawer [data-go="story"]').click(); await page.locator('[data-toworld]').click(); await expect(here).toBeVisible();
});
