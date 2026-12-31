// MD-263, step 4: the map beside the account: how it stood at any line of it.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, createMap } from './helpers/table.mjs';
import { makeMap, encode } from '../src/map/grid.js';
import { momentAt, framing } from '../src/table/moment.js';
import { news, knownFrom } from '../src/table/chronicle.js';

const m = makeMap(6, 4); m.cells[5] = 'u'; const enc = encode(m);
const rows = [{ k: 'place', name: 'The mill', p: 'a' }, { k: 'frame', why: 'came', map: enc, pos: { 'c:a': [1, 1, 1], 'm:Bat 1': [5, 0, 1] }, who: { a: ['Ash', 'bard', 2] } }, { k: 'walk', w: { key: 'c:a', path: [[1, 1], [2, 1], [3, 1]] } }, { k: 'event', f: 1, r: 1, e: { k: 'turn', a: 'c:a' } }, { k: 'frame', f: 1, r: 1, why: 'fight', map: enc, pos: { 'c:a': [3, 1, 1], 'm:Rat 1': [4, 1, 1] }, who: {} },
  { k: 'event', f: 1, r: 1, e: { k: 'hit', a: 'm:Rat 1', t: 'c:a' } }, { k: 'event', f: 1, r: 1, e: { k: 'down', t: 'c:a' } }, { k: 'event', f: 1, r: 2, e: { k: 'up', t: 'c:a' } }, { k: 'event', f: 1, r: 2, e: { k: 'down', t: 'm:Rat 1', gone: true } }, { k: 'frame', why: 'left', map: enc, pos: { 'c:a': [0, 0, 1] }, who: {} }, { k: 'place', name: 'The weir', p: 'b' }, { k: 'frame', why: 'came', map: enc, pos: { 'c:a': [2, 2, 1] }, who: {} }].map((r, i) => ({ i: i * 2, ...r }));
const at = n => momentAt(rows, n * 2);
test('@quick MD-263: a moment is the last picture and the steps and falls since; nobody stands in the dark; what was taken back did not happen', () => {
  expect([...at(0).pos]).toEqual([['c:a', { x: 1, y: 1, sz: 1 }]]); expect(at(2)).toMatchObject({ name: 'The mill', from: 'c:a', walk: [[1, 1], [2, 1], [3, 1]] }); expect(at(2).pos.get('c:a').x).toBe(3);
  expect([...at(3).pos.keys()]).toEqual(['c:a', 'm:Rat 1']); expect(at(5)).toMatchObject({ from: 'm:Rat 1', to: 'c:a', r: 1 }); expect([...at(6).out]).toEqual(['c:a']); expect([...at(7).out]).toEqual([]); expect([...at(8).out]).toEqual([]);
  expect(at(9).pos.get('c:a').x).toBe(0); expect(at(10)).toMatchObject({ name: 'The weir' }); expect(at(10).pos.get('c:a').x).toBe(2); expect(momentAt(rows, 5).name).toBe('The mill'); expect(momentAt([], 3)).toBeNull();
  const lit = momentAt([...rows.slice(0, 2), { i: 4, k: 'walk', w: { key: 'c:a', path: [[4, 0], [5, 0]] } }], 4); expect(lit.pos.get('c:a').x).toBe(5); expect(lit.map.cells[5]).toBe('o');   // where a hero stands is no longer dark
  expect(momentAt([{ i: 0, k: 'place', name: 'x' }], 0)).toBeNull();
});
test('@quick MD-263: a small map is shown whole, of a large one the part where it happens, never past its edge', () => {
  const small = framing(at(2), 360, 200); expect(small.C).toBe(50); expect(small.x).toBeLessThanOrEqual(0); const big = { map: makeMap(60, 40), pos: new Map([['c:a', { x: 59, y: 20, sz: 1 }]]), from: 'c:a' }, f = framing(big, 340, 204); expect(f.C).toBe(17); expect(f.x).toBe(40); expect(f.y).toBeCloseTo(14.5);
});
test('@quick MD-263: while they explore, a picture is taken when a good deal more has come to light, not at every step', () => {
  const seen = n => { const g = makeMap(10, 10, 'u'); g.cells.fill('o', 0, n); return { map: { ...g, label: 'Cellar' }, pos: { 'c:a': { x: 0, y: 0 } }, cards: {}, events: [], walks: [], combats: 0, enc: { phase: 'free' } }; };
  const known = knownFrom(), out = []; let was = null; for (const n of [10, 14, 18, 23, 26, 60]) { const g = seen(n); out.push(news(was, g, known).add.filter(r => r.k === 'frame').map(r => r.why).join()); was = g; } expect(out).toEqual(['came', '', '', 'saw', '', 'saw']);
});
test('@quick MD-263: who is set down, moved by a hand or taken off the map without a walk is written down too; a walk is not written twice', () => {
  const g = (pos, walks = []) => ({ map: { ...makeMap(6, 4), label: 'Yard' }, pos: Object.fromEntries(Object.entries(pos).map(([k, [x, y]]) => [k, { x, y, sz: 1 }])), cards: {}, events: [], walks, combats: 0, enc: { phase: 'free' } }), known = knownFrom(), rows = []; let was = null;
  const w = { n: 1, key: 'c:a', path: [[1, 1], [2, 1]] }; for (const s of [g({ 'c:a': [1, 1] }), g({ 'c:a': [1, 1], 'c:b': [1, 2] }), g({ 'c:a': [2, 1], 'c:b': [1, 2] }, [w]), g({ 'c:a': [2, 1], 'c:b': [4, 2] }, [w]), g({ 'c:a': [2, 1] }, [w])]) { rows.push(...news(was, s, known).add); was = s; }
  expect(rows.slice(2).map(r => r.k === 'put' ? r.pos : r.k)).toEqual([{ 'c:b': [1, 2, 1] }, 'walk', { 'c:b': [4, 2, 1] }, { 'c:b': 0 }]); expect([...momentAt(rows, 3).pos.keys()]).toEqual(['c:a', 'c:b']); expect(momentAt(rows, 4).pos.get('c:b').x).toBe(4); expect([...momentAt(rows, 5).pos.keys()]).toEqual(['c:a']);
});
const scene = async (app, page, width) => {
  await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1); await createMap(page);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: k, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Rat 1', x: 3, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: k, total: 20 }, { key: 'm:Rat 1', total: 2 }] }); });
  return page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid, say = ev => t.submit('g/elog', { text: 'x', ev }); for (let i = 0; i < 24; i++) say({ k: 'hit', a: k, t: 'm:Rat 1', n: i + 1, w: 'club', x: 'Club' }); say({ k: 'down', t: 'm:Rat 1' }); for (let i = 0; i < 24; i++) say({ k: 'talk', w: `Line ${i}` }); return k; });
};
for (const width of [390, 320, 1280]) test(`MD-263 at ${width} px: the map goes with the reading, a line or a token on it leads to the other, and it folds away`, async ({ app, page }) => {
  const key = await scene(app, page, width); const top = await page.evaluate(() => Math.round(document.querySelector('#tabledrawer .home').getBoundingClientRect().top)); await page.locator('[data-bookbtn]').click(); const sheet = page.locator('[data-sheet="log"]'), map = sheet.locator('[data-moment]'); await expect(map).toHaveAttribute('data-pos', /Rat 1 3,2/); await sheet.locator('[data-depth="turns"]').click();
  await page.locator('#tabledrawer .sbody').evaluate(b => { b.scrollTop = b.scrollHeight; }); await expect(map).toHaveAttribute('data-out', 'm:Rat 1'); await page.screenshot({ path: `test-results/shots/moment-end-${width}.png` });
  await page.locator('#tabledrawer .sbody').evaluate(b => { b.scrollTop = 0; }); await expect(map).toHaveAttribute('data-out', ''); const fell = sheet.locator('.tlone', { hasText: 'Rat 1' }).last(); await fell.scrollIntoViewIfNeeded(); await fell.click(); await expect(map).toHaveAttribute('data-out', 'm:Rat 1'); await expect(fell).toHaveClass(/slhere/);
  if (width > 700) expect(await page.evaluate(() => { const b = document.querySelector('#tabledrawer .hsheet').getBoundingClientRect(); return Math.round(innerHeight - b.bottom); }), 'beside the map a sheet goes all the way down').toBe(0);
  const blow = sheet.locator('.tlone', { hasText: 'Rat 1' }).nth(12); await blow.click(); await expect(map).toHaveAttribute('data-out', ''); await expect(map.locator('.slcap')).toContainText('round 1'); await expect(blow).toHaveClass(/slhere/); await expect(blow).toBeInViewport(); expect(await page.evaluate(() => Math.round(document.querySelector('#tabledrawer .home').getBoundingClientRect().top)), 'the screen itself stays').toBe(top); await page.screenshot({ path: `test-results/shots/moment-blow-${width}.png` });
  expect(await blow.evaluate(n => { const r = n.getBoundingClientRect(), e = document.elementFromPoint(r.left + 60, r.top + r.height / 2); return n.contains(e); })).toBe(true);   // not under the map or the bar
  // a token on it leads to the lines about it; the ground beside it, back to everything
  const spot = await map.evaluate(async (box, key) => { const { momentAt, framing } = await import('/src/table/moment.js'), C = await import('/src/table/chronicle.js'), { rows } = await C.account(), here = Number(document.querySelector('.slhere').dataset.i), m = momentAt(rows, here), f = framing(m, box.clientWidth, box.clientHeight), p = m.pos.get(key); return { x: (p.x + .5 - f.x) * f.C, y: (p.y + .5 - f.y) * f.C, C: f.C }; }, key);
  await map.locator('canvas').click({ position: { x: spot.x, y: spot.y } }); await expect(sheet.locator('[data-storyfilter]')).toHaveValue(key); await expect(sheet.locator('.tlone', { hasText: 'Line 3' })).toHaveCount(0); await map.locator('canvas').click({ position: { x: spot.x - 2 * spot.C, y: spot.y } }); await expect(sheet.locator('[data-storyfilter]')).toHaveValue('');
  expect(await page.locator('#tabledrawer .sbody').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0); const btn = sheet.locator('[data-storymap]'); expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await btn.click(); await expect(map).toBeHidden(); await page.locator('#tabledrawer .hsheet .sx').click(); await page.locator('[data-bookbtn]').click(); await expect(sheet.locator('.slbar')).toBeVisible(); await expect(map).toBeHidden(); await btn.click(); await expect(map).toBeVisible();
});
