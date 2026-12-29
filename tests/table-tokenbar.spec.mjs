// PD-442: in a fight each token has a small HP bar. The DM sees everyone's; players see characters', and of a monster only its health band, in three blocks.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, showBoard, openSheet } from './helpers/table.mjs';
import { tokenBar } from '../src/table/hppane.js';

test('@quick a player gets a monster\'s band, never its hit points; nothing outside a fight or on the fallen', () => {
  const pd = { bag: { characters: [], init: { rows: [{ name: 'Orc 1', hp: { cur: 7, max: 15 } }] } } }, proj = band => ({ rows: [{ name: 'Orc 1', band }] });
  const g = { enc: { phase: 'combat', down: {} }, cards: { p: { card: { cid: 'a', hp: { cur: 2, max: 10 } } } }, npcs: {}, proj: proj('bloodied') };
  expect(tokenBar(g, 'm:Orc 1', pd, 'dm', true)).toEqual({ f: .47, tone: 'half' });
  expect(tokenBar(g, 'm:Orc 1', pd, 'p', false)).toEqual({ of: 3, n: 2, tone: 'half' });
  expect(['healthy', 'critical', 'defeated'].map(b => (tokenBar({ ...g, proj: proj(b) }, 'm:Orc 1', pd, 'p', false) || {}).n)).toEqual([3, 1, undefined]);
  expect(tokenBar({ ...g, proj: null }, 'm:Orc 1', pd, 'p', false)).toBeNull();
  expect(tokenBar(g, 'c:a', pd, 'q', false)).toEqual({ f: .2, tone: 'low' });
  expect(tokenBar({ ...g, enc: { phase: 'free' } }, 'c:a', pd, 'p', false)).toBeNull(); expect(tokenBar({ ...g, enc: null }, 'c:a', pd, 'p', false)).toBeNull();
  expect(tokenBar({ ...g, enc: { phase: 'combat', down: { 'm:Orc 1': 1 } } }, 'm:Orc 1', pd, 'dm', true)).toBeNull();
});

test('the bars follow the damage on both devices, and the badge is as big as its token asks', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 1280, height: 1400 });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }, { name: 'Ogre 1', kind: 'npc', total: 0, ac: 11, hp: { cur: 59, max: 59 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); });
  const cv = p => p.locator('#tabledrawer canvas[data-map]');
  await expect(cv(page)).toHaveAttribute('data-bars', '');   // no fight yet
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 2 }); t.submit('g/place', { key: 'm:Ogre 1', x: 6, y: 5, sz: 2 }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  await expect(cv(page)).toHaveAttribute('data-bars', /c:thorn 70%/); await expect(cv(page)).toHaveAttribute('data-bars', /m:Orc 1 100%/);
  await expect(cv(b)).toHaveAttribute('data-bars', /m:Orc 1 3\/3/); await expect(cv(b)).toHaveAttribute('data-bars', /c:thorn 70%/);
  await page.evaluate(() => { window.__size = {}; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('hpop')) window.__size[n.dataset.pop] = parseFloat(getComputedStyle(n).fontSize); }))).observe(document.body, { childList: true, subtree: true }); });
  await showBoard(page);
  await page.evaluate(() => { const pd = window.__pd, r = pd.bag.init.rows; r.find(x => x.name === 'Orc 1').hp.cur = 6; r.find(x => x.name === 'Ogre 1').hp.cur = 10; pd.save(); window.__pdTable.emit('state'); });
  await expect(cv(page)).toHaveAttribute('data-bars', /m:Orc 1 40%/); await expect(cv(b)).toHaveAttribute('data-bars', /m:Orc 1 2\/3/); await expect(cv(b)).toHaveAttribute('data-bars', /m:Ogre 1 1\/3/);
  await expect.poll(() => page.evaluate(() => Object.keys(window.__size).length)).toBe(2);
  const s = await page.evaluate(() => { const c = document.querySelector('#tabledrawer canvas[data-map]'); return { ...window.__size, cell: c.getBoundingClientRect().width / +c.dataset.w }; });
  expect(Math.abs(s['m:Orc 1'] - Math.max(11, s.cell * .42))).toBeLessThanOrEqual(1); expect(Math.abs(s['m:Ogre 1'] - Math.min(56, s.cell * .84))).toBeLessThanOrEqual(1);
  for (const [p, n] of [[page, 'dm'], [b, 'player']]) { await showBoard(p); await p.screenshot({ path: `test-results/shots/bars-${n}.png` }); }
  await b.setViewportSize({ width: 390, height: 700 }); await b.waitForTimeout(500); await showBoard(b); await b.screenshot({ path: 'test-results/shots/bars-phone.png' });
  // PD-443: the fight list has the class icon, and a skull once dead
  await openSheet(b, 'turns');   // built only while it is open (MD-160)
  const icon = b.locator('#tabledrawer .prow.fight .cicon svg'); await expect(icon).toHaveAttribute('data-gi', 'fighter');
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'c:thorn', dead: true })); await expect(icon).toHaveAttribute('data-gi', 'skull');
});
