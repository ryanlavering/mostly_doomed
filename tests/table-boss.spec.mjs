// MD-60 (owner, 2026-12-24): a boss with a few helpers shows up before a character is about to level.
import { test, expect } from './helpers/app.mjs';
import { pickBoss, pickMonsters, layScene, hitOf, budgetOf, xpOf, crNum, TOUGH } from '../src/map/scene.js';
import { sampleMap, SAMPLES } from '../src/map/samples.js';
import * as S from '../src/map/scenetables.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { mulberry32 } from '../src/rand.js';
import { bossSeen } from '../src/table/cheer.js';
import { bossDue } from '../src/table/boss.js';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { prizeOf } from '../src/map/treasure.js';

const pool = PACK_SRD51.monsters;
test('@quick a boss: one big foe and small helpers, in every place, within the danger set', () => {
  for (const L of [1, 2, 3, 5]) for (const p of S.PLACES) for (let i = 1; i <= 8; i++) {
    const l = [L, L, L, L], b = pickBoss(S.poolFor(pool, p.id, m => xpOf(m.cr) >= 25 && crNum(m.cr) <= L + 2), l, mulberry32(i), { share: TOUGH.hard, hp: 6 * L + 4 }), tag = `${L} ${p.id} ${i} ${b.map(m => m.name)}`;
    expect(b.length, tag).toBeGreaterThan(1); expect(b.length, tag).toBeLessThanOrEqual(7); expect(crNum(b[0].cr), tag).toBeLessThanOrEqual(L + 2);
    for (const m of b.slice(1)) expect(xpOf(m.cr) * 3, tag).toBeLessThanOrEqual(xpOf(b[0].cr));
    expect(b.reduce((n, m) => n + xpOf(m.cr), 0), tag).toBeLessThanOrEqual(budgetOf(l) * TOUGH.hard + 50); if (L < 3) expect(hitOf(b[0]), tag).toBeLessThan(6 * L + 4);
  }
  expect(hitOf(pool.find(m => m.name === 'Ogre'))).toBe(13); expect(pickBoss([], [1], Math.random)).toEqual([]);
});
test('@quick the boss guards the prize, whatever the trouble, and the prize is a better one', () => {
  const map = sampleMap(SAMPLES[0]), start = { x: SAMPLES[0].start[0], y: SAMPLES[0].start[1] }, boss = pickBoss(S.poolFor(pool, 'cave', m => crNum(m.cr) <= 4), [2, 2, 2], mulberry32(3), { share: 1.5 });
  for (const t of S.TROUBLES.filter(x => x.id !== 'welcome')) { const l = layScene(map, start, pool, [2, 2, 2], mulberry32(4), t.id, { taken: [start], boss }), d = Math.max(Math.abs(l.spots[0].x - l.reward.x), Math.abs(l.spots[0].y - l.reward.y)); expect(l.picks, t.id).toBe(boss); expect(d, t.id).toBeLessThanOrEqual(7); }
  expect(prizeOf('coins', { levels: [1], more: true })).toBe('a pouch of 60 gp'); expect(prizeOf('potion', { more: true })).toBe('2 potions of healing'); expect(prizeOf('dagger', { levels: [1], more: true })).toBe('a +1 dagger'); expect(prizeOf('dagger', { levels: [1] })).toBe('a silvered dagger');
});
test('@quick a boss is due when half the living are one fight from a level, once per level', () => {
  const g = (by = {}, o = {}) => ({ cards: { a: { card: { cid: 'a', level: 1 } }, b: { card: { cid: 'b', level: 1 } } }, trail: { at: 0, by }, ...o }), left = n => ({ left: () => n, fight: 75 });
  expect(bossDue(g(), left(200))).toBe(false); expect(bossDue(g(), left(75))).toBe(true); expect(bossDue(g(), left(null))).toBe(false); expect(bossDue(g(), left(0))).toBe(false);
  const four = { a: { lv: 1, n: 4 }, b: { lv: 1, n: 4 } }; expect(bossDue(g({ a: { lv: 1, n: 3 }, b: { lv: 1, n: 3 } }))).toBe(false); expect(bossDue(g(four))).toBe(true);
  expect(bossDue(g(four), { had: { a: 1, b: 1 } })).toBe(false); expect(bossDue(g({ a: { lv: 2, n: 5 }, b: { lv: 2, n: 5 } }, { cards: { a: { card: { cid: 'a', level: 2 } }, b: { card: { cid: 'b', level: 2 } } } }), { had: { a: 1, b: 1 } })).toBe(true);
  expect(bossDue(g({ a: { lv: 1, n: 5, due: 2 }, b: { lv: 1, n: 5, due: 2 } }))).toBe(false);   // the level is there to be taken
  expect(bossDue(g(four, { allow: { boss: 'off' } }))).toBe(false); expect(bossDue(g(four, { allow: { mile: 'off' } }))).toBe(false);
  const one = n => g({ a: { lv: 1, n: 4 } }, { cards: Object.fromEntries('abc'.slice(0, n).split('').map(c => [c, { card: { cid: c, level: 1 } }])) }); expect(bossDue(one(2))).toBe(true); expect(bossDue(one(3))).toBe(false);   // somebody new, close to a level, brings none on their own
  expect(bossDue({ ...one(3), dying: { 'c:b': { st: 'dead' } } })).toBe(true); expect(bossDue({ cards: {} })).toBe(false);
});
test('@quick MD-201: a leader with a few helpers is the common fight, a horde of one kind a rare one, and it is no harder than before', () => {
  for (const L of [1, 2, 3, 5]) { const rng = mulberry32(9), lv = [L, L, L, L]; let n = 0, mini = 0, horde = 0, worth = 0;
    for (const p of S.PLACES) for (let i = 0; i < 60; i++) { const m = pickMonsters(S.poolFor(pool, p.id, m => xpOf(m.cr) > 0 && crNum(m.cr) <= L + 1), lv, rng, { share: TOUGH.hard, hp: 6 * L + 4 }); if (!m.length) continue; n++; worth += m.reduce((a, c) => a + xpOf(c.cr), 0);
      const by = {}; for (const x of m) by[x.name] = (by[x.name] || 0) + 1; const top = Math.max(...m.map(x => xpOf(x.cr))); if (Math.max(...Object.values(by)) >= 4) horde++; if (m.length > 1 && m.filter(x => xpOf(x.cr) * 2.5 <= top).length === m.length - 1) mini++; }
    expect(horde / n, `hordes at level ${L}`).toBeLessThan(.12); expect(mini / n, `leaders at level ${L}`).toBeGreaterThan(.25); expect(worth / n / budgetOf(lv) / TOUGH.hard, `level ${L}`).toBeLessThan(.75); }
});
test('@quick MD-201: every device learns of a boss from the log, only once it is seen', () => {
  expect(bossSeen({})).toEqual({ id: '', name: '' }); expect(bossSeen({ events: [{ id: 'dm:3.0', k: 'cond', t: 'm:Ogre 1', w: 'leads the enemies here' }, { id: 'dm:4.0', k: 'cond', t: 'm:Orc 1', w: 'is prone' }] })).toEqual({ id: 'dm:3.0', name: 'Ogre' });
});
test('a party close to a level walks into a boss: only this device knows until the party sees it; once per level', async ({ app, page }) => {
  test.setTimeout(80000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); });
  const scene = async () => { const n = await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, old = JSON.stringify((M.loadLocal(t) || {}).cells || 0); window.__n = (window.__n || 4) + 1;
      S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, size: 5, layout: 4, place: 1 + T.tableOf('place').list.findIndex(p => p.id === 'crypt') }, (await import('/src/rand.js')).mulberry32(window.__n)); return old; });
    await expect.poll(() => page.evaluate(async old => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, m = M.loadLocal(t), g = t.view().game; return !!g.enc && !!m && JSON.stringify(m.cells) !== old && (m.loot || []).some(l => l.id === 'reward'); }, n), { timeout: 15000 }).toBe(true);
    return page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, m = M.loadLocal(t); return { r: JSON.parse(localStorage.getItem('md.table.boss.' + t.meta.roomId) || '{}'), hidden: [...Object.keys(m.staged), ...Object.keys(t.view().game.pos).filter(k => k[0] === 'm')], sent: JSON.stringify([...t.ops.values()].map(o => o.d)), n: Object.keys(t.view().game.cards).length }; }); };
  const first = await scene(); expect(first.r).toEqual({}); expect(first.hidden.length).toBeGreaterThan(0);   // far from a level: an ordinary scene
  await page.evaluate(() => { const pd = window.__pd; for (const c of Object.values(window.__pdTable.view().game.cards)) pd.charOps.edit(c.card.cid, { xp: 260 }); });
  const boss = await scene(); expect(boss.hidden).toContain(boss.r.key); expect(boss.hidden.length).toBeGreaterThan(1); expect(boss.r.had, 'not seen yet: not had').toEqual({}); expect(boss.sent).not.toContain(boss.r.key.slice(2)); expect(boss.sent).not.toMatch(/boss|leads the enemies/);
  // it steps to where the party can see: it is on the board by itself, and the log says who it is, once
  await page.evaluate(async key => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, g = t.view().game, at = Object.values(g.pos), i = g.map.cells.findIndex((c, i) => c === 'o' && !at.some(p => p.y * g.map.w + p.x === i)); M.hideInScene(t, { monsters: [{ key, x: i % g.map.w, y: Math.floor(i / g.map.w), sz: 1 }] }); }, boss.r.key);
  const said = () => page.evaluate(() => (window.__pdTable.view().game.events || []).filter(e => /leads the enemies here/.test(e.w || '')).map(e => e.t)); await expect.poll(said, { timeout: 8000 }).toEqual([boss.r.key]); await expect(page.locator('#tabledrawer .cheer.grim')).toContainText('leads the enemies here'); await page.waitForTimeout(600); await page.screenshot({ path: 'test-results/shots/boss.png' }); expect(await said()).toHaveLength(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/boss-390.png` });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/enc', { end: true }); }); const again = await scene(); expect(again.r.key).toBeUndefined(); expect(Object.values(again.r.had)).toEqual([1, 1]);
});
