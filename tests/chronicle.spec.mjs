// MD-263: the lasting record of a game: what is written, what is not, and that it outlasts a reload.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { makeMap } from '../src/map/grid.js';
import { news, knownFrom, spare, EVERY } from '../src/table/chronicle.js';

const base = () => ({ map: { ...makeMap(6, 4), label: 'The mill' }, pos: { 'c:a': { x: 1, y: 1, sz: 1 } }, cards: { u: { card: { cid: 'a', name: 'Ash', cls: 'bard', level: 2 } } }, events: [], walks: [], world: { w: 'w', here: 'n1', places: {} }, clock: { t: 3600 }, combats: 0, enc: { phase: 'free' } });
const play = (...states) => { const known = knownFrom(), rows = []; let was = null; for (const g of states) { rows.push(...news(was, g, known).add); was = g; } return { rows, known }; };
const kinds = rows => rows.map(r => r.k === 'frame' ? r.why : r.k === 'event' ? r.e.k : r.k);

test('@quick MD-263: places, lines, walks, story and frames come in order, each once, with the hour, the place and the round', () => {
  const a = base(), b = { ...a, events: [{ id: '1', k: 'talk', w: 'Hello.' }], walks: [{ n: 5, key: 'c:a', path: [[1, 1], [2, 1]], spd: 30 }], story: { list: [{ id: 's', title: '?', of: 2, notes: [{ how: 'note', from: 'a wall', at: 'The mill', text: 'Beware.' }] }] } };
  const c = { ...b, combats: 1, enc: { phase: 'combat', round: 1, turn: 0, down: {} }, pos: { ...b.pos, 'm:Rat 1': { x: 3, y: 1, sz: 1 } } }, d = { ...c, enc: { ...c.enc, round: EVERY, down: { 'm:Rat 1': 1 } } }, e = { ...d, enc: { phase: 'free' }, pos: a.pos }, f = { ...e, map: { ...makeMap(5, 5), label: 'The weir' }, world: { ...a.world, here: 'n2' } };
  const { rows } = play(a, b, b, c, d, e, f); expect(kinds(rows)).toEqual(['place', 'came', 'talk', 'story', 'walk', 'fight', 'round', 'over', 'left', 'place', 'came']); expect(rows.map(r => r.i)).toEqual(rows.map((_, i) => i));
  expect(rows[5]).toMatchObject({ c: 3600, p: 'n1', f: 1, r: 1, pos: { 'm:Rat 1': [3, 1, 1] }, who: { a: ['Ash', 'bard', 2] } }); expect(rows[6].out).toEqual(['m:Rat 1']); expect(rows[8].p).toBe('n1'); expect(rows[9]).toMatchObject({ name: 'The weir', p: 'n2' });
  expect(news(null, f, knownFrom(rows)).add).toEqual([]);   // a reload writes nothing twice
});
test('@quick MD-263: steps one after another stay one row, and a line that is taken back is marked, not lost', () => {
  const ev = (id, n) => ({ id, k: 'move', a: 'c:a', n, r: 1, tn: 0 }), a = base(), known = knownFrom(), rows = []; let was = null;
  for (const events of [[], [ev('1', 5)], [ev('2', 10)], [{ ...ev('2', 10), gone: true }]]) { const g = { ...a, events }; rows.push(...news(was, g, known).add); was = g; }
  const l = rows.filter(r => r.k === 'event'); expect(l).toHaveLength(1); expect(l[0].e).toMatchObject({ id: '2', n: 10, gone: true });
});
test('@quick MD-263: too many rows: old walks go first, places and story never', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ i, ...(i % 10 === 0 ? { k: 'place' } : i % 10 === 1 ? { k: 'story' } : i % 2 ? { k: 'walk', w: {} } : { k: 'event', e: { k: 'hit' } }) }));
  const some = spare(rows, 90, 1000); expect([...some].map(i => rows[i].k)).toEqual(Array(10).fill('walk')); expect(Math.max(...some)).toBeLessThan(30);
  const most = spare(rows, 5, 1000), left = rows.filter(r => !most.has(r.i)); expect(left).toHaveLength(20); expect(left.every(r => ['place', 'story'].includes(r.k))).toBe(true);
});

const rec = page => page.evaluate(async () => { const C = await import('/src/table/chronicle.js'); await C.flush(); return C.readAll(window.__pdTable.meta.roomId); });
test('MD-263: nothing hidden gets into the record; it outlasts a reload and goes on after it; a new game starts a new one', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => {
    const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, w = 16, h = 5, cells = Array.from({ length: w * h }, (_, i) => i % w === 8 ? 's' : 'o'), dark = []; for (let y = 0; y < h; y++) for (let x = 9; x < w; x++) dark.push(x + ',' + y);
    M.putRawLocal(t, JSON.stringify({ enc: G.encode({ w, h, cells: cells.map((k, i) => i === 2 * w + 8 ? 'D' : k) }), unrevealed: dark, secret: ['8,2'], label: 'Front room', bg: null, staged: { 'm:Pantry Ogre 1': { x: 12, y: 2, sz: 1, reach: 5 } }, loot: [{ id: 'l', x: 13, y: 1, kind: 'loot', label: 'a ruby spoon' }], hiddenRows: ['Pantry Ogre 1'], autoPlaced: [], losSeen: [] })); M.publishMap(t, t.view().game);
  });
  await until(page, () => !!window.__pdTable.view().game.map); const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: k, x: 2, y: 2 }); t.submit('g/enc', {}); t.submit('g/move', { key: k, from: { x: 2, y: 2 }, path: [{ x: 3, y: 2 }, { x: 4, y: 2 }] }); t.submit('g/elog', { text: 'A quiet room.' }); }, 'c:' + cid);
  await expect.poll(async () => kinds(await rec(page))).toContain('came'); const rows = await rec(page), text = JSON.stringify(rows); expect(text).toContain('Front room'); expect(text).toContain('A quiet room.'); expect(text).not.toMatch(/Ogre|ruby|secret|staged/i);
  const f = rows.find(r => r.why === 'came'); expect(f.pos).toEqual({ ['c:' + cid]: [2, 2, 1] }); const { decode } = await import('../src/map/grid.js'), m = decode(f.map); expect(m.cells[2 * 16 + 8]).not.toBe('D'); expect(m.cells[2 * 16 + 12]).toBe('u');
  await page.reload(); await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready && window.__pdTable.view().game.map, null, { timeout: 15000 }); await page.evaluate(() => window.__pdTable.submit('g/elog', { text: 'After the break.' }));
  await expect.poll(async () => JSON.stringify(await rec(page))).toContain('After the break.'); const more = await rec(page); expect(more.map(r => r.i)).toEqual(more.map((_, i) => i)); expect(more.filter(r => r.k === 'place')).toHaveLength(1); const ids = more.filter(r => r.k === 'event').map(r => r.e.id); expect(new Set(ids).size).toBe(ids.length);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/world', { w: 'one', here: '' }); t.submit('g/world', { clear: true }); }); await expect.poll(async () => JSON.stringify(await rec(page))).not.toContain('A quiet room.');
});
