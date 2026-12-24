// Owner, 2026-12-23: a level after 5 scenes survived at level 1 (300 XP), then one more scene for each level.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, openTable } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { scenesFor, xpGain, dueLevel } from '../src/table/trail.js';
import { encode } from '../src/map/grid.js';

let S = 0;
const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++S }, { host: 'dm', isActive: () => true });
const seat = (g, cid, level) => red(g, 'g/seat', { bot: true, card: { cid, name: cid.toUpperCase(), level, hp: { cur: 9, max: 9 }, speed: 30 } });
const enter = g => { g = red(g, 'g/map', { enc: encode({ w: 8, h: 8, cells: Array(64).fill('o') }), label: 'T' }); Object.values(g.cards).forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i }); }); return red(g, 'g/enc'); };
const fought = g => ({ ...g, combats: (g.combats | 0) + 1 });
const scene = g => red(fought(enter(g)), 'g/leave');
const start = () => seat(seat(game.init(), 'a', 1), 'b', 2);

test('@quick five scenes at level 1, six at level 2, and the count starts anew with the level', () => {
  expect([1, 2, 3, 10].map(scenesFor)).toEqual([5, 6, 7, 14]);
  let g = start(); for (let i = 0; i < 4; i++) g = scene(g); expect(g.trail.by).toEqual({ a: { lv: 1, n: 4 }, b: { lv: 2, n: 4 } }); expect(g.fx).toEqual([]); expect(g.elog.join()).toContain('Scene survived. 1 more to the next level.');
  g = scene(g); expect(g.fx).toHaveLength(1); expect(g.fx[0]).toMatchObject({ key: 'c:a', kind: 'xp', to: 300 }); expect(dueLevel(g, 'a')).toBe(2); expect(g.elog.join()).toContain('A survived 5 scenes: enough for level 2.');
  g = scene(g); expect(g.fx.map(f => [f.key, f.to])).toEqual([['c:a', 300], ['c:b', 900]]);   // not given to A a second time
  g = seat(g, 'a', 2); expect(dueLevel(g, 'a')).toBe(0); g = scene(g); expect(g.trail.by.a).toEqual({ lv: 2, n: 1 });
  expect(xpGain({ to: 300 }, { xp: 120 })).toBe(180); expect(xpGain({ to: 300 }, { xp: 400 })).toBe(0); expect(xpGain({ n: 50 }, { xp: 400 })).toBe(50);
});
test('@quick what does not count: no fight, leaving a fight, the fallen, the house rule off', () => {
  const g = start(), by = x => (x.trail || { by: {} }).by;
  expect(by(red(enter(g), 'g/leave'))).toEqual({}); let f = fought(enter(g)); expect(by(red({ ...f, enc: { ...f.enc, phase: 'combat', order: [] } }, 'g/leave'))).toEqual({});
  expect(Object.keys(by(red({ ...f, dying: { 'c:a': { st: 'dead' } } }, 'g/leave')))).toEqual(['b']); expect(by(red(f, 'g/leave', {}, 'p'))).toEqual({});
  f = fought(enter(red(g, 'g/allowset', { on: false, mile: 'off' }))); expect(by(red(f, 'g/leave'))).toEqual({});
});
for (const auto of [false, true]) test(`the fifth scene brings the level: ${auto ? 'Full auto takes it itself' : 'a question opens the level-up screen'}`, async ({ app, page }) => {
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
