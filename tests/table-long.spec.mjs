// MD-21: long games (docs/design/long-games.md): only new ops are folded, the host cuts the log, the device's storage is bounded.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, openTable, twoPlayers, until } from './helpers/table.mjs';
import { reduce, opOrder } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { makeRoom } from '../src/table/makeroom.js';
import { trimLog, LIMITS } from '../src/characters.js';

test('@quick the library: fold only what is new, the cut over a net (late, away, new host, not the host), old and newer saves, a full device', async () => {
  await import('../lib/game_table/test/reducer.test.mjs'); await import('../lib/game_table/test/cut.test.mjs'); await import('../lib/game_table/test/invite.test.mjs');   // asserts as they load
});

test('@quick a full device gives up the oldest automatic snapshot, then the place left longest ago, never one made by hand', () => {
  const m = new Map(), s = { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  m.set('md.table.snap.a', JSON.stringify({ initial: { at: 1 }, snaps: [{ at: 2 }, { at: 5, auto: true }] }));
  m.set('md.table.snap.b', JSON.stringify({ snaps: [{ at: 3, auto: true }] }));
  m.set('md.table.world.a', JSON.stringify({ v: 1, nodes: {}, recs: { p1: { left: 9 }, p2: { left: 4 } } }));
  const snaps = k => JSON.parse(m.get(k)).snaps.map(x => x.at), recs = () => Object.keys(JSON.parse(m.get('md.table.world.a')).recs);
  expect(makeRoom(s)).toBe(true); expect([snaps('md.table.snap.a'), snaps('md.table.snap.b')]).toEqual([[2, 5], []]);
  expect(makeRoom(s)).toBe(true); expect(snaps('md.table.snap.a')).toEqual([2]); expect(recs()).toEqual(['p1', 'p2']);
  expect(makeRoom(s)).toBe(true); expect(recs()).toEqual(['p1']);
  expect(makeRoom(s)).toBe(true); expect(makeRoom(s)).toBe(false); expect(JSON.parse(m.get('md.table.snap.a')).initial).toEqual({ at: 1 });
});

test('@quick a character keeps the newest rolls and every note', () => {
  const log = [{ type: 'note', text: 'first' }, ...Array.from({ length: LIMITS.churn + 50 }, (_, i) => ({ type: i % 2 ? 'roll' : 'hp', text: 'r' + i })), { type: 'level', text: 'up' }];
  const cut = trimLog(log);
  expect(cut.filter(e => e.type === 'roll' || e.type === 'hp')).toHaveLength(LIMITS.churn);
  expect([cut[0].text, cut[1].text, cut.at(-1).text]).toEqual(['first', 'r50', 'up']);
});

const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
const json = o => JSON.parse(JSON.stringify(o));

test('a real game: its state goes through JSON and folds on the same, and no op changes the state it was given', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback', seed: 33 }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 4; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.submit('g/mode', { pace: 'ludicrous' }); S.beginScene(t, t.view().game, T.rollAll()); });
  // 500 ops, or what a minute brings: where most of the party falls early, one hero walks on alone and little happens each second
  await page.waitForFunction(from => window.__pdTable.ops.size > 500 || (Date.now() - from > 60000 && window.__pdTable.ops.size > 250), await page.evaluate(() => Date.now()), { timeout: 75000 });
  const ops = (await page.evaluate(() => [...window.__pdTable.ops.values()])).sort(opOrder);
  const errs = [], was = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ')); };
  try {
    let st = freeze(reduce([], game));
    const marks = new Set([1, 2, 3, 4, 5].map(i => Math.floor(ops.length * i / 6))), saved = [];
    ops.forEach((op, i) => { st = freeze(reduce([op], game, st)); if (marks.has(i)) saved.push([i, st]); });
    const end = JSON.stringify(st);
    expect(end).toBe(JSON.stringify(reduce(ops, game)));
    for (const [i, at] of saved) expect(json(reduce(ops.slice(i + 1), game, json(at))), 'from op ' + i).toEqual(json(st));
  } finally { console.error = was; }
  expect(errs).toEqual([]);
});

const view = p => p.evaluate(() => JSON.parse(JSON.stringify(window.__pdTable.st)));
const cutN = p => p.evaluate(() => (window.__pdTable.cut || {}).n || 0);
const same = async (a, b) => { await expect.poll(async () => JSON.stringify(await view(b)) === JSON.stringify(await view(a)), { timeout: 10000 }).toBe(true); };

test('two phones: after cuts they agree, a reload brings the game back, a snapshot goes back and the DM role changes hands', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => Object.assign(window.__pdTable, { cutAt: 24, cutKeep: 6 }));
  const roll = (p, n) => p.evaluate(n => { for (let i = 0; i < n; i++) window.__pdTable.submit('g/roll', { roll: { label: 'x' + i, notation: '1d6', faces: [1], total: 1 } }); }, n);
  await page.evaluate(async () => { const S = await import('/src/table/snapctl.js'), t = window.__pdTable; window.__snap = S.captureNow(t, t.view().game, 'snap', 'Early'); });
  await roll(page, 30); await roll(b, 10);
  await expect.poll(() => cutN(page)).toBeGreaterThan(0); await expect.poll(() => cutN(b)).toBe(await cutN(page));
  await same(page, b);
  await roll(page, 30); await expect.poll(() => cutN(page)).toBeGreaterThan(1); await same(page, b);
  // back to a snapshot from before the cuts
  await page.evaluate(async () => { const S = await import('/src/table/snapctl.js'), t = window.__pdTable; S.restoreSnap(t, t.view().game, window.__snap); });
  await expect.poll(() => b.evaluate(() => (window.__pdTable.view().game.restored || {}).label)).toBe('Early'); await same(page, b);
  // the DM role, then the host, after a cut: the new host goes on from the cut they have
  const ben = await b.evaluate(() => window.__pdTable.uid);
  await page.evaluate(to => { const t = window.__pdTable; t.submit('g/dm', { to }); t.submit('handoff', { to }); }, ben);
  await expect.poll(() => b.evaluate(() => window.__pdTable.view().iAmHost)).toBe(true);
  const n = await cutN(b);
  await b.evaluate(() => Object.assign(window.__pdTable, { cutAt: 24, cutKeep: 6 })); await roll(b, 30);
  await expect.poll(() => cutN(b)).toBeGreaterThan(n); await expect.poll(() => cutN(page)).toBe(await cutN(b)); await same(b, page);
  const before = await view(b);
  await b.reload(); await b.waitForFunction(() => window.__pd && window.__pd.bag); await openTable(b); await until(b, () => window.__pdTable.view().ready);
  expect(await view(b)).toEqual(before); await same(b, page);
});

test('a full device says so once, in a line that stops nothing', async ({ app, page }) => {
  await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => { const t = window.__pdTable; t.storage = { getItem: () => null, removeItem() {}, setItem() { throw new DOMException('full', 'QuotaExceededError'); } }; t.submit('g/mode', { pace: 'fast' }); });
  const line = page.locator('.gt.notice'); await expect(line).toHaveText(/This device is full\. The game goes on, but a reload loses it\./);
  await page.screenshot({ path: 'test-results/shots/md21-full-320.png' });
  expect(await line.locator('button').evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await line.locator('button').click(); await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'normal' })); await page.waitForTimeout(500);
  await expect(line).toHaveCount(0);
});
