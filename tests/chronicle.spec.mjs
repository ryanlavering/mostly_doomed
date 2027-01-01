// MD-263: the lasting record of a game: what is written, what is not, and that it outlasts a reload.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until, createMap } from './helpers/table.mjs';
import { makeMap } from '../src/map/grid.js';
import { tellAll, fightWords, depthFor, depthOf, fateOf } from '../src/table/account.js';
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
test('@quick MD-263: a place is told once though its map, its name and its place in the world come one after another; a later hour is no new place', () => {
  const a = { ...base(), world: null }, a1 = { ...a, world: { w: 'w', here: 'p1' } }, gone = { ...a1, map: null, pos: {} }, bare = { ...a1, map: { ...makeMap(5, 5), label: 'Forest, dawn' }, pos: {} }, b = { ...bare, pos: a.pos }, b2 = { ...b, world: { w: 'w', here: 'p2' } }, late = { ...b2, map: { ...b2.map, label: 'Forest, noon' } };
  const known = knownFrom(), rows = []; let was = null, changed = 0; for (const g of [a, a1, gone, bare, b, b2, late]) { const n = news(was, g, known); rows.push(...n.add); changed += n.change.length; was = g; }
  expect(kinds(rows)).toEqual(['place', 'came', 'left', 'place', 'came']); expect(rows.map(r => r.p)).toEqual(['p1', 'p1', 'p1', 'p2', 'p2']); expect(changed).toBe(4); expect(rows[3].name).toBe('Forest, dawn');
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

const row = (i, k, o = {}) => ({ i, k, ...o }), line = (i, e, o = {}) => row(i, 'event', { e: { id: 'e' + i, ...e }, ...o });
const TALE = [row(0, 'place', { name: 'The mill', p: 'a' }), row(1, 'story', { how: 'note', id: 's.0', t: 'Beware.', from: 'a wall' }), line(2, { k: 'check', a: 'c:a', w: 'looks around' }),
  row(3, 'frame', { f: 1, r: 1, pos: { 'm:Rat 1': [1, 1, 1], 'm:Rat 2': [2, 1, 1], 'c:a': [3, 1, 1] } }), line(4, { k: 'hit', a: 'c:a', t: 'm:Rat 1', n: 3 }, { f: 1, r: 1 }), line(5, { k: 'down', t: 'm:Rat 1' }, { f: 1, r: 1 }), line(6, { k: 'down', t: 'c:b' }, { f: 1, r: 2 }), line(7, { k: 'down', t: 'm:Rat 2' }, { f: 1, r: 3 }),
  line(8, { k: 'loot', a: 'c:b', w: 'finds 3 gp' }), row(9, 'walk', { w: { key: 'c:a', path: [[1, 1], [2, 1]] } }), row(10, 'place', { name: 'The weir', p: 'b' }), row(11, 'place', { name: 'The mill', p: 'a' })];
const told = (depth, want) => tellAll(TALE, depth, want).items.map(x => x.t === 'fight' ? 'fight' : (x.t === 'place' ? 'at ' : '') + x.row.i).join(' ');
test('@quick MD-263: each depth adds rows between the ones that were there and takes none away; a fight is one line first', () => {
  expect(told(1)).toBe('at 0 1 at 10 at 11'); expect(told(2)).toBe('at 0 1 fight 8 at 10 at 11'); expect(told(3)).toBe('at 0 1 2 fight 4 5 6 7 8 at 10 at 11'); expect(told(4)).toBe('at 0 1 2 fight 4 5 6 7 8 9 at 10 at 11');
  const { items } = tellAll(TALE, 2), x = items.find(i => i.t === 'fight'); expect(fightWords(x.fight, () => 'Bo')).toEqual({ head: 'Fight against 2 × Rat', tail: '3 rounds, all of them fell, Bo went down' }); expect(x.rows.map(r => r.i)).toEqual([4, 5, 6, 7]); expect(items.at(-1).again).toBe(true);
  expect([depthFor(TALE, 'e4'), depthFor(TALE, 'e2'), depthFor(TALE, 'e8')]).toEqual([3, 3, 2]);
});
test('@quick MD-268: the shortest account tells milestones only: deaths, returns to life, new heroes and choices, not who is down or awake again', () => {
  const at = e => depthOf(line(1, e)), c = 'c:a';
  for (const w of ['is down and dying', 'is down, dying 2', 'is hurt while down: 1 of 3 failed', undefined]) expect(at({ k: 'down', t: c, w }), String(w)).toBe(3);
  for (const w of ['is awake again', 'is back on their feet', 'is stabilised', 'is awake again, lying on the ground']) expect(at({ k: 'up', t: c, w }), w).toBe(3);
  expect(at({ k: 'up', a: c, t: 'c:b' })).toBe(3); expect(at({ k: 'dsave', a: c, n: 4, w: '1 of 3 failed' })).toBe(3); expect(at({ k: 'vote', w: 'Half the party is down: stand or flee?' })).toBe(2);
  for (const e of [{ k: 'down', t: c, w: 'is killed outright' }, { k: 'down', t: c, w: 'is hurt while down: dead' }, { k: 'down', t: c, w: 'is down, and it is one time too many: dead' }, { k: 'dsave', a: c, n: 2, w: 'dead' }]) { expect(fateOf(e)).toBe('dead'); expect(at(e)).toBe(1); expect(at({ ...e, gone: 1 })).toBe(3); }
  expect(fateOf({ k: 'down', t: c, w: 'was left behind' })).toBe('left'); expect(at({ k: 'up', t: c, w: 'is brought back to life' })).toBe(1); expect(at({ k: 'down', t: 'm:Rat 1', w: 'is hurt while down: dead' })).toBe(3);
  expect(at({ k: 'join', a: c })).toBe(1); expect(at({ k: 'join', a: 'n:Ida' })).toBe(3); expect(at({ k: 'vote', w: 'The party decides: go in' })).toBe(1);
});
test('@quick MD-263: a filter leaves out the rest, says how much, and keeps the places something happened in', () => {
  expect(told(2, 'finds')).toBe('at 0 8'); expect(tellAll(TALE, 2, 'finds').out).toBe(1); expect(told(2, 'fights')).toBe('at 0 fight'); expect(told(3, 'c:a')).toBe('at 0 2 fight 4'); expect(told(1, 'story')).toBe('at 0 1');
});
for (const width of [390, 320]) test(`MD-263 at ${width} px: the book beside the compass opens the account; the depth keeps the place; a filter; a line of the log leads to itself`, async ({ app, page }) => {
  await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1); await createMap(page);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: k, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Rat 1', x: 3, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: k, total: 20 }, { key: 'm:Rat 1', total: 2 }] }); });
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; for (let i = 0; i < 30; i++) t.submit('g/elog', { text: 'x', ev: { k: 'hit', a: k, t: 'm:Rat 1', n: i + 1, w: 'club', x: `Club, ${i} to hit` } }); t.submit('g/saga', { fact: { id: 'pie', t: 'The ninth pie was the best one.', from: 'a thief', at: 'The pie stall' } }); });
  const book = page.locator('[data-bookbtn]'), sheet = page.locator('[data-sheet="log"]'), depth = d => sheet.locator(`[data-depth="${d}"]`); await book.click(); await expect(sheet.locator('.dyday')).toHaveCount(1); await sheet.locator('[data-storylog]').click(); await expect(depth('scenes')).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.locator('.slplace')).toHaveCount(1); await expect(sheet.locator('[data-fight]')).toContainText('Fight against a Rat'); await expect(sheet.locator('[data-how="fact"]')).toContainText('A thief · The pie stall'); await expect(sheet.locator('.tlone').first()).toBeHidden(); await page.screenshot({ path: `test-results/shots/story-scenes-${width}.png` });
  await sheet.locator('[data-fight] summary').first().click(); await expect(sheet.locator('.tlone').first()).toBeVisible(); await page.screenshot({ path: `test-results/shots/story-open-${width}.png` });
  await depth('turns').click(); const l = sheet.locator('.tlone').nth(12); await l.evaluate(n => { const b = n.closest('.sbody'); for (let k = 0; k < 2; k++) b.scrollTop += n.getBoundingClientRect().top - document.querySelector('.slbar').getBoundingClientRect().bottom - 6; });   // the first line that is read, under the map and the bar
  const y = async () => (await l.boundingBox()).y, was = await y(); await depth('detail').click(); expect(Math.abs(await y() - was)).toBeLessThan(80);
  await expect(l).toContainText('to hit'); await page.screenshot({ path: `test-results/shots/story-detail-${width}.png` }); await sheet.locator('[data-storyfilter]').selectOption('story'); await expect(sheet.locator('.tlone')).toHaveCount(0); await expect(sheet.locator('.slout')).toContainText('left out');
  expect(await page.locator('#tabledrawer .sbody').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0); expect(await sheet.locator('.slbar button:visible, .slbar select').evaluateAll(l => l.filter(n => n.getBoundingClientRect().height < 44).length)).toBe(0);
  await page.locator('#tabledrawer .hsheet .sx').click(); await page.screenshot({ path: `test-results/shots/story-home-${width}.png` }); await page.locator('#tabledrawer [data-log] .ev', { hasText: 'ninth pie' }).click(); await expect(sheet.locator('.slstory.on, .dyclue.slhere')).toContainText('ninth pie');
  await page.locator('#tabledrawer .hsheet .sx').click(); await page.locator('#tabledrawer [data-log] .ev[data-kind="hit"]').first().click(); await expect(sheet.locator('.tlone.on')).toBeInViewport();
});
for (const width of [390, 320]) test(`MD-284 at ${width} px: the story opens at its beginning; the bookmark follows the reading, not a jump, and stays once it is put somewhere`, async ({ app, page }) => {
  test.setTimeout(45000); page.setDefaultTimeout(8000);
  await page.setViewportSize({ width, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await randomIntoParty(page); await until(page, () => window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1); await createMap(page);
  await page.evaluate(async () => { const t = window.__pdTable, C = await import('/src/table/chronicle.js'); t.submit('g/pause', { on: true }); await C.flush(); const rows = [{ i: 5000, c: 0, p: 'p1', k: 'place', name: 'The first inn' }]; for (let i = 1; i < 320; i++) rows.push({ i: 5000 + i, c: i, p: 'p1', k: 'story', how: 'fact', t: `Fact ${i} of them.` }); await C.bring(String(t.meta.roomId), rows); });
  const sheet = page.locator('[data-sheet="log"]'), body = page.locator('#tabledrawer .sbody'), ribbon = sheet.locator('.slmark'), saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('md.table.bookmark.' + window.__pdTable.meta.roomId))), fact = n => sheet.locator('.dyclue', { hasText: `Fact ${n} of` });
  const open = async () => { await page.locator('[data-bookbtn]').click(); await expect(sheet.locator('.dyclue').first()).toBeAttached(); }, close = () => page.locator('#tabledrawer .hsheet .sx').click(), settle = () => page.waitForTimeout(1000), down = async y => { await body.evaluate((b, y) => { b.scrollTop += y; }, y); await settle(); };
  await open(); await expect(sheet.locator('.dyday').first()).toBeInViewport(); expect(await body.evaluate(b => b.scrollTop)).toBe(0);
  await down(1500); const a = await saved(); expect(a.set).toBe(false); expect(a.i).toBeGreaterThan(5005); await expect(ribbon).toHaveCount(1); await expect(ribbon).toBeInViewport();
  await down(-900); expect((await saved()).i).toBe(a.i);   // the furthest, not the last
  // after a reload it opens there
  await close(); await page.reload(); await page.waitForFunction(() => window.__ready === true && window.__pdTable.view().ready); await open(); await expect(ribbon).toBeInViewport(); await expect(ribbon).toHaveAttribute('data-i', String(a.i)); await settle(); expect((await saved()).i).toBe(a.i);
  // the newest line and back: a jump is not reading
  await sheet.locator('.tlmore').click(); await expect(fact(319)).toBeInViewport(); await settle(); await down(-60); expect((await saved()).i).toBe(a.i);
  const flag = sheet.locator('[data-bookmark]'); await flag.click(); await expect(sheet.locator('.slmarks')).toContainText('follows your reading'); await page.screenshot({ path: `test-results/shots/story-bookmark-${width}.png` });
  expect(await body.evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0); expect(await sheet.locator('.slbar button:visible, .slbar select:visible').evaluateAll(l => l.filter(n => n.getBoundingClientRect().height < 44 || n.getBoundingClientRect().width < 44).length)).toBe(0);
  await sheet.locator('[data-gomark]').click(); await expect(ribbon).toBeInViewport(); await down(600); const b = await saved(); expect(b.i).toBeGreaterThan(a.i);   // and reading goes on from there
  // put by hand, it stays
  const line = sheet.locator(`.dyclue[data-i="${b.i - 2}"]`); await line.click(); await flag.click(); await sheet.locator('[data-putmark]').click(); await expect(line).toHaveClass(/slmark/); expect(await saved()).toEqual({ i: b.i - 2, set: true }); await page.screenshot({ path: `test-results/shots/story-ribbon-${width}.png` });
  await down(900); expect(await saved()).toEqual({ i: b.i - 2, set: true }); await flag.click(); await sheet.locator('[data-freemark]').click(); await settle(); await down(60); const c = await saved(); expect(c.set).toBe(false); expect(c.i).toBeGreaterThan(b.i);
});
