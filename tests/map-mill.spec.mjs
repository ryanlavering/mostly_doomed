// MD-89 (owner, 2026-12-25): monsters nobody sees move during free movement too: they mill about, mostly at random, unless they guard something.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { countMoves, stroll, millRound, packOf } from '../src/map/mill.js';
import { layScene } from '../src/map/scene.js';
import { makeMap, setKind, kindAt } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';

test('@quick MD-89: a round of free movement is over when the party has made as many moves as it has people up', () => {
  let c = countMoves(null, 'A', { 'c:a': '1,1', 'c:b': '2,1' }); expect(c.round).toBe(false); c = countMoves(c, 'A', { 'c:a': '1,1', 'c:b': '2,1' }); expect(c.n).toBe(0);
  c = countMoves(c, 'A', { 'c:a': '4,1', 'c:b': '2,1' }); expect([c.n, c.round]).toEqual([1, false]); c = countMoves(c, 'A', { 'c:a': '6,1', 'c:b': '2,1' }); expect([c.n, c.round]).toEqual([0, true]);
  expect(countMoves(c, 'B', { 'c:a': '9,9' })).toMatchObject({ n: 0, round: false }); expect(countMoves(c, 'A', {}).round).toBe(false);
});
test('@quick MD-89: a stroll opens no door, goes through no secret one, stops where the party sees it and ends on nobody', () => {
  const m = makeMap(13, 5), at = { x: 3, y: 2 }, go = (map, o = {}, dir = [1, 0], ft = 30) => stroll(map, at, dir, ft, { rng: () => 0, ...o }); for (let y = 0; y < 5; y++) setKind(m, 6, y, 's'); const door = k => { const d = { ...m, cells: [...m.cells] }; setKind(d, 6, 2, k); return d; };
  expect(go(door('D'), {}, [1, 0], 60).x).toBeLessThan(6); expect(go(door('O'), {}, [1, 0], 30).x).toBeGreaterThan(6); expect(go(door('O'), { secret: new Set(['6,2']) }, [1, 0], 60).x).toBeLessThan(6);
  expect(go(door('O'), { inSight: x => x >= 5 })).toMatchObject({ x: 5, seen: true }); expect(go(makeMap(4, 1), {}, [1, 0])).toBe(null); const lane = makeMap(8, 1); expect(stroll(lane, { x: 0, y: 0 }, [1, 0], 15, { others: [{ x: 3, y: 0 }], rng: () => 0 }).x).toBe(2);
});
test('@quick MD-89: over many rounds they wander far and every which way, a pack keeps together, a guard stays, and what the DM hid by hand does not move', () => {
  const m = makeMap(30, 30), ends = []; let apart = 0, rounds = 0;
  for (let seed = 1; seed <= 12; seed++) { const rng = mulberry32(seed); let s = { 'm:Orc 1': { x: 14, y: 14, auto: true }, 'm:Orc 2': { x: 15, y: 14, auto: true }, 'm:Orc 3': { x: 14, y: 15, auto: true }, 'm:Ogre': { x: 25, y: 25, sz: 2, auto: true, post: true }, 'm:Spy': { x: 2, y: 2 }, 'n:Kid': { x: 5, y: 5, auto: true } }, w = {};
    for (let i = 0; i < 25; i++) { const was = s, r = millRound(m, s, w, { rng }); s = r.staged; w = r.ways; for (const k in s) { const d = Math.max(Math.abs(s[k].x - was[k].x), Math.abs(s[k].y - was[k].y)); expect(d).toBeLessThanOrEqual(3); expect(kindAt(m, s[k].x, s[k].y)).toBe('o'); } const o = Object.values(s); for (let a = 0; a < 3; a++) for (let b = 0; b < a; b++) { expect(o[a].x === o[b].x && o[a].y === o[b].y).toBe(false); apart += Math.hypot(o[a].x - o[b].x, o[a].y - o[b].y); rounds++; } }
    expect(s['m:Ogre']).toMatchObject({ x: 25, y: 25 }); expect(s['m:Spy']).toEqual({ x: 2, y: 2 }); expect(s['n:Kid']).toMatchObject({ x: 5, y: 5 }); ends.push(s['m:Orc 1']); }
  expect(apart / rounds, 'squares apart, on average').toBeLessThan(7); const far = ends.map(e => Math.hypot(e.x - 14, e.y - 14)); expect(far.reduce((a, b) => a + b, 0) / far.length).toBeGreaterThan(4);
  expect(new Set(ends.map(e => Math.sign(e.x - 14) + ',' + Math.sign(e.y - 14))).size).toBeGreaterThanOrEqual(4); expect(packOf('m:Dire Wolf 2')).toBe('m:Dire Wolf');
});
test('@quick MD-89: who guards: those by the prize or the captive, a boss, and an ambush; the others wander', () => {
  const m = makeMap(30, 20), pool = [{ name: 'Goblin', cr: '1/4', size: 'Small' }, { name: 'Wolf', cr: '1/4', size: 'Medium' }], posts = (id, o = {}) => { const l = layScene(m, { x: 1, y: 1 }, pool, [2, 2, 2, 2], mulberry32(3), id, o); expect(l.posts).toHaveLength(l.picks.length); return l.posts; };
  for (const id of ['guards', 'quiet', 'captive', 'ambush']) expect(posts(id).every(Boolean), id).toBe(true); for (const id of ['race', 'nest', 'wounded']) expect(posts(id).some(Boolean), id).toBe(false);
  const two = posts('two-groups'); expect(new Set(two).size).toBe(2); expect(posts('nest', { boss: [pool[0], pool[1]] })).toEqual([true, true]);
});

test('MD-89: while the party explores, hidden monsters mill about on the DM\'s device alone; a guard stays; the house rule stops them', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.automon', '1'); });
  await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const { encode, makeMap, setKind } = await import('/src/map/grid.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, m = makeMap(24, 16), un = []; for (let y = 0; y < 16; y++) { setKind(m, 6, y, 's'); for (let x = 6; x < 24; x++) un.push(x + ',' + y); }
    const k = window.__k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; localStorage.setItem('md.table.los', '1'); M.importLocal(t, { enc: encode(m), label: 'T', secret: [], unrevealed: un }); t.emit('state');
    M.hideInScene(t, { monsters: [{ key: 'm:Orc 1', x: 14, y: 8 }, { key: 'm:Orc 2', x: 15, y: 8 }, { key: 'm:Ogre', x: 20, y: 3, sz: 2, post: true }] }); });
  await until(page, () => { const t = window.__pdTable, g = t.view().game; if (!g.map) return false; if (!g.pos[window.__k]) t.submit('g/place', { key: window.__k, x: 1, y: 1 }); return !!t.view().game.pos[window.__k]; }); await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  const staged = () => page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable).staged);
  /** The party's one character steps to and fro `n` times. */
  const steps = n => page.evaluate(async n => { const t = window.__pdTable; for (let i = 0; i < n; i++) { const p = t.view().game.pos[window.__k]; t.submit('g/place', { key: window.__k, x: p.x === 1 ? 2 : 1, y: 1 }); t.emit('state'); await new Promise(r => setTimeout(r, 60)); } }, n);
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'free'); const was = await staged(), ops = () => page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()]));
  const went = l => [l['m:Orc 1'], l['m:Orc 2']].some((p, i) => p.x !== was['m:Orc ' + (i + 1)].x || p.y !== was['m:Orc ' + (i + 1)].y); let now; for (let i = 0; i < 8; i++) { await steps(14); now = await staged(); if (went(now)) break; }   // a pack rests now and then: a few rounds may bring nothing
  expect(now['m:Ogre']).toMatchObject({ x: 20, y: 3 }); expect(went(now)).toBe(true);
  expect(await ops(), 'nothing of it leaves the device').not.toMatch(/Orc|Ogre/); expect((await page.evaluate(() => window.__pdTable.view().game.enc)).phase).toBe('free');
  await page.waitForTimeout(500); const idle = await staged(); await page.waitForTimeout(700); expect(await staged(), 'the party stands: so do they').toEqual(idle);
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { on: false, mill: 'off' })); await steps(8); expect(await staged()).toEqual(idle);
});
