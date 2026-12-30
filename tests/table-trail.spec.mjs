// Owner, 2026-12-23: a level after 5 at level 1 (300 XP), then one more for each level. MD-188 (owner, 2026-12-29): fights won, not places seen.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, openTable } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { scenesFor, xpGain, dueLevel, wonBy } from '../src/table/trail.js';
import { encode } from '../src/map/grid.js';

let S = 0;
const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++S }, { host: 'dm', isActive: () => true });
const seat = (g, cid, level) => red(g, 'g/seat', { bot: true, card: { cid, name: cid.toUpperCase(), level, hp: { cur: 9, max: 9 }, speed: 30 } });
const enter = g => { g = red(g, 'g/map', { enc: encode({ w: 8, h: 8, cells: Array(64).fill('o') }), label: 'T' }); Object.values(g.cards).forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i }); }); return red(g, 'g/enc'); };
const fight = (g, foes = ['m:G 1', 'm:G 2']) => ({ ...g, combats: (g.combats | 0) + 1, pos: { ...g.pos, ...Object.fromEntries(foes.map((k, i) => [k, { x: 6, y: 1 + i }])) }, enc: { ...g.enc, phase: 'combat', order: [...Object.keys(g.pos).filter(k => k[0] === 'c'), ...foes], turn: 0, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {} } });
const win = (g, foes) => (foes || ['m:G 1', 'm:G 2']).reduce((x, key) => red(x, 'g/down', { key }), fight(g, foes));
const scene = g => win(enter(g.map ? red(g, 'g/leave') : g)), by = g => (g.trail || { by: {} }).by;
const start = () => seat(seat(game.init(), 'a', 1), 'b', 2);

test('@quick five fights won at level 1, six at level 2, and the count starts anew with the level', () => {
  expect([1, 2, 3, 10].map(scenesFor)).toEqual([5, 6, 7, 14]);
  let g = start(); for (let i = 0; i < 4; i++) g = scene(g); expect(g.trail.by).toEqual({ a: { lv: 1, n: 4 }, b: { lv: 2, n: 4 } }); expect(g.fx).toEqual([]); expect(g.elog.join()).toContain('Fight won. 1 more to the next level.');
  g = scene(g); expect(g.fx).toHaveLength(1); expect(g.fx[0]).toMatchObject({ key: 'c:a', kind: 'xp', to: 300 }); expect(dueLevel(g, 'a')).toBe(2); expect(g.elog.join()).toContain('A won 5 fights: enough for level 2.');
  g = scene(g); expect(g.fx.map(f => [f.key, f.to])).toEqual([['c:a', 300], ['c:b', 900]]);   // not given to A a second time
  g = seat(g, 'a', 2); expect(dueLevel(g, 'a')).toBe(0); g = scene(g); expect(g.trail.by.a).toEqual({ lv: 2, n: 1 });
  expect(xpGain({ to: 300 }, { xp: 120 })).toBe(180); expect(xpGain({ to: 300 }, { xp: 400 })).toBe(0); expect(xpGain({ n: 50 }, { xp: 400 })).toBe(50);
});
test('@quick MD-188: fights won count, one for each visit to a place, however many are won there; leaving adds nothing', () => {
  let g = scene(start()); expect(g.enc.phase).toBe('free'); expect(by(g).a).toEqual({ lv: 1, n: 1 }); g = win(g, ['m:Orc']); expect(by(g).a.n, 'a second fight in the same place').toBe(1);
  g = red(g, 'g/leave'); expect(by(g).a.n).toBe(1); g = red(enter(g), 'g/leave'); expect(by(g).a.n, 'a quiet place').toBe(1);
  g = fight(win(enter(g))); expect(by(g).a.n, 'back in the same room, with new enemies: one more').toBe(2); g = red(g, 'g/leave'); expect(by(g).a.n, 'left in the middle of the next fight: the one won stays').toBe(2);
  g = win(red(fight(enter(g)), 'g/enc', { stop: true }), ['m:Orc']); expect(by(g).a.n, 'the first fight not won, the second is').toBe(3);
  g = win(red(g, 'g/map', { enc: encode({ w: 8, h: 8, cells: Array(64).fill('o') }), label: 'T' }), ['m:Orc']); expect(by(g).a.n, 'the same map, sent again').toBe(3);
  g = win(red(g, 'g/map', { enc: encode({ w: 8, h: 8, cells: Array(64).fill('o') }), label: 'U', fresh: true }), ['m:Orc']); expect(by(g).a.n, 'another map').toBe(4);
  const hurt = { ...fight(enter(start()), ['m:Orc']), dying: { 'c:a': { s: 0, f: 1, st: 'dying' } } }; expect(Object.keys(by(red(hurt, 'g/down', { key: 'm:Orc' }))), 'down, but alive').toEqual(['a', 'b']);
});
test('@quick what does not count: seeing a place, a fight left, fled, lost or stopped with the foes up; the dead; the house rule off', () => {
  const g = start(), f = fight(enter(g)), half = red(f, 'g/down', { key: 'm:G 1' }), orc = fight(enter(g), ['m:Orc']);
  expect(by(red(enter(g), 'g/leave'))).toEqual({}); expect(by(half), 'one still stands').toEqual({}); expect(by(red(half, 'g/leave'))).toEqual({}); expect(by(red(f, 'g/enc', { stop: true }))).toEqual({});
  const op = { k: 'g/place', a: 'dm', s: 999 }, over = { ...half, enc: null }; expect(wonBy(half, over, op), 'the rest ran off').toBe(true);
  expect(wonBy(half, { ...over, flight: { st: 'gone' } }, op), 'the party fled').toBe(false); expect(wonBy(half, { ...over, enc: { ...half.enc, phase: 'free', defeat: true } }, op), 'lost').toBe(false); expect(wonBy(f, { ...f, enc: null }, op), 'nobody beaten').toBe(false);
  expect(Object.keys(by(red({ ...orc, dying: { 'c:a': { s: 0, f: 3, st: 'dead' } } }, 'g/down', { key: 'm:Orc' })))).toEqual(['b']);
  expect(by(win(enter(red(g, 'g/allowset', { on: false, mile: 'off' }))))).toEqual({});
});
for (const auto of [false, true]) test(`the fifth fight won brings the level: ${auto ? 'Full auto takes it itself' : 'a question opens the level-up screen'}`, async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page);
  await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(1);
  const cid = await page.evaluate(async auto => { const t = window.__pdTable, cid = Object.values(t.view().game.cards)[0].card.cid; localStorage.setItem('md.table.decide.' + t.meta.roomId, auto ? 'auto' : 'big'); return cid; }, auto);
  await page.evaluate(async cid => {
    const { encode } = await import('/src/map/grid.js'), t = window.__pdTable, enc = encode({ w: 8, h: 8, cells: Array(64).fill('o') }), key = 'c:' + cid;
    for (let i = 0; i < 6; i++) { t.submit('g/map', { enc, label: 'M' + i }); t.submit('g/place', { key, x: 1, y: 1 }); if (i === 5) { t.submit('g/enc', {}); return; }
      t.submit('g/place', { key: 'm:Goblin', x: 3, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key, total: 12 }, { key: 'm:Goblin', total: 3 }] }); t.submit('g/down', { key: 'm:Goblin' }); t.submit('g/award', { id: t.view().game.award.id, dismiss: true }); t.submit('g/leave', {}); }
  }, cid);
  const sheet = () => page.evaluate(c => { const x = window.__pd.charOps.find(c); return [x.level || 1, x.xp]; }, cid);
  if (auto) { await expect.poll(sheet, { timeout: 15000 }).toEqual([2, 300]); return; }
  await expect.poll(sheet, { timeout: 15000 }).toEqual([1, 300]); const q = page.locator('#tabledrawer [data-decide="level"]'); await expect(q).toContainText('enough for level 2'); await page.screenshot({ path: 'test-results/shots/trail-390x700.png' });
  await q.getByRole('button', { name: 'Level up' }).click(); await expect(page.locator('#chlvapply')).toBeVisible();
});
