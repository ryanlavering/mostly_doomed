// Owner, 2026-12-22: a captive is found full of life, bloodied, at 1 HP, or unconscious with death saves to make; their HP is fixed and they do nothing but death saves until they are rescued, and monsters leave them alone until then. Every lock can have its own DC.
import { test, expect } from './helpers/app.mjs';
import { wholeMap, done, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { FOUND_AS, vitals, capSaves } from '../src/table/npc.js';
import { dcAt, cleanLocks, lockPart } from '../src/table/locks.js';
import { legalActions } from '../src/table/palette.js';
import { tickBots, meOf } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { capture, restoreOp } from '../src/table/snapshot.js';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const pd = { bag: { characters: [], init: { rows: [] } }, save() {}, attacksOf: () => [], monsterInfo: () => null };
/** Vex at 3,3 first in the order, an orc at 9,3, and Old Bram held at 4,3, found as `as`. */
function scene(as, { orc = 9 } = {}) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(20, 8)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', ac: 12, hp: { cur: 9, max: 9 }, speed: 30 } }, 'p1');
  g = red(red(g, 'g/place', { key: 'c:a', x: 3, y: 3 }), 'g/place', { key: 'm:Orc 1', x: orc, y: 3 }); g = red(g, 'g/loot', { id: 'cap', kind: 'npc', x: 4, y: 3, label: 'Old Bram (bound captive)', awake: true, fights: true }); g = red(g, 'g/capt', { id: 'cap', state: as });
  return red(red(g, 'g/enc'), 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }] });
}
const round = g => red(red(g, 'g/endturn'), 'g/endturn'), cap = g => g.loot[0], tick = (g, die) => { const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { g = red(g, k, d); return true; }, emit() {} }, st = {}; for (let i = 0; i < 2; i++) tickBots(t, g, pd, st, { rng: () => (die - 1) / 20, autoMonsters: false }); return g; };

test('@quick four ways to be found, fixed once the encounter runs; freed they keep those HP', () => {
  expect(FOUND_AS.map(([id]) => vitals(cap(scene(id))).hp.cur)).toEqual([9, 4, 1, 0]); expect(cap(scene('hurt')).label).toBe('Old Bram (bloodied, bound captive)');
  const g = scene('hurt'); expect(red(g, 'g/capt', { id: 'cap', state: 'well' })).toBe(g); expect(red(g, 'g/capt', { id: 'cap', state: 'well' }, 'p1')).toBe(g);
  const f = as => red(scene(as), 'g/take', { id: 'cap', key: 'c:a' }, 'p1'); expect(f('hurt').npcs['n:Old Bram']).toMatchObject({ hp: { cur: 4, max: 9 }, mode: 'fight' }); expect(f('hurt').elog.at(-1)).toContain('who has 4 of 9 HP'); expect(f('barely').npcs['n:Old Bram']).toMatchObject({ hp: { cur: 1, max: 9 }, mode: 'flee' });
  const d = f('dying'); expect(d.enc.down['n:Old Bram']).toBe(true); expect(d.elog.at(-1)).toContain('unconscious and dying'); expect(JSON.parse(JSON.stringify(red(d, 'g/restore', restoreOp(capture(d, { kind: 'snap' }))).npcs))).toEqual(JSON.parse(JSON.stringify(d.npcs)));
});
test('@quick held: no turn, not a target, not hurt by an area; only the dying roll, once a round', () => {
  const g = scene('well', { orc: 5 }), T = red(g, 'g/endturn'); expect(g.enc.order).toEqual(['c:a', 'm:Orc 1']); expect(plan(T, meOf(T, 'm:Orc 1', pd)).filter(s => s.t === 'attack').map(s => s.target)).toEqual(['c:a']);   // the captive is right beside the orc
  expect(red(g, 'g/tpl', { shape: 'sphere', x: 4, y: 3, size: 20, spell: 'Fireball', save: 'dex', dc: 12 }).tpl[0].hits.sort()).toEqual(['c:a', 'm:Orc 1']); expect(capSaves(round(g))).toEqual([]);
  let d = scene('dying'); expect(capSaves(d)).toEqual([]); d = tick(round(d), 12); expect(cap(d).ds).toMatchObject({ s: 1, f: 0, st: 'dying' }); expect(d.elog.at(-1)).toBe('Old Bram: death save 12 (1 success, 0 failures).'); expect(red(d, 'g/capt', { id: 'cap', save: 12 })).toBe(d);
  d = tick(round(tick(round(d), 1)), 5); expect(cap(d)).toMatchObject({ ds: { st: 'dead' }, label: 'Old Bram (dead captive)' }); expect(red(d, 'g/take', { id: 'cap', key: 'c:a' }, 'p1')).toBe(d); expect(legalActions(d, 'c:a', pd).some(a => a.id.startsWith('free:'))).toBe(false);
  const up = tick(round(scene('dying')), 20); expect(vitals(cap(up))).toEqual({ hp: { cur: 1, max: 9 }, ds: null }); let ok = scene('dying'); for (let i = 0; i < 3; i++) ok = tick(round(ok), 10); expect(cap(ok).ds.st).toBe('stable');
});
test('@quick rescued but dying: saves go on, a natural 20 wakes them, a hit fails one; the dead do not count as rescued', () => {
  let g = red(scene('dying'), 'g/take', { id: 'cap', key: 'c:a' }, 'p1'); const nk = 'n:Old Bram'; expect(capSaves(g)).toEqual([]); g = round(g); expect(capSaves(g)).toEqual([{ key: nk }]); expect(tick(g, 20).npcs[nk].hp.cur).toBe(1); expect(tick(g, 20).enc.down[nk]).toBeUndefined();
  let x = tick(g, 5); expect(x.npcs[nk].ds.f).toBe(1); x = red(red(x, 'g/npc', { key: nk, dmg: 3 }), 'g/npc', { key: nk, dmg: 3 }); expect(x.npcs[nk].ds.st).toBe('dead'); expect(red(x, 'g/npc', { key: nk, heal: 5 })).toBe(x);
  x = red(x, 'g/down', { key: 'm:Orc 1' }); expect(x.found).toEqual([]); expect(x.elog.join()).toContain('Old Bram did not survive.');
  const h = red(g, 'g/npc', { key: nk, heal: 3 }); expect(h.npcs[nk]).toMatchObject({ hp: { cur: 3 } }); expect(h.npcs[nk].ds).toBeUndefined();
});
test('@quick stabilise: an action and Medicine 10, for a captive, an ally or a fallen character next to you', () => {
  const g = scene('dying'), act = legalActions(g, 'c:a', pd).find(a => a.tend); expect(act).toMatchObject({ label: 'Stabilise Old Bram', ok: true, tend: 'l:cap' });
  const no = red(g, 'g/tend', { key: 'c:a', on: 'l:cap', total: 9 }, 'p1'); expect(no.elog.at(-1)).toBe('Vex tries to stabilise Old Bram, without success (Medicine 9).'); expect(no.enc.acts['c:a'].action).toBe(true); expect(red(no, 'g/tend', { key: 'c:a', on: 'l:cap', total: 19 }, 'p1')).toBe(no);
  const yes = red(g, 'g/tend', { key: 'c:a', on: 'l:cap', total: 10 }, 'p1'); expect(cap(yes).ds.st).toBe('stable'); expect(capSaves(round(yes))).toEqual([]);
  let p = red(g, 'g/card', { card: { cid: 'b', name: 'Rook', hp: { cur: 0, max: 9 } } }, 'p2'); p = { ...p, pos: { ...p.pos, 'c:b': { x: 3, y: 4, sz: 1, reach: 5 } }, dying: { 'c:b': { s: 0, f: 1, st: 'dying', due: false } } }; expect(red(p, 'g/tend', { key: 'c:a', on: 'c:b', total: 15 }, 'p1').dying['c:b'].st).toBe('stable');
});
test('@quick each lock has its own DC, else the map\'s, else 13', () => {
  const m = { lockDc: 15, lockDcs: { '2,1': 20 } }; expect([dcAt(m, 2, 1), dcAt(m, 5, 5), dcAt({}, 1, 1)]).toEqual([20, 15, 13]); expect(cleanLocks({ '2,1': 20, '3,1': 99, x: 5, '4,1': '7' })).toEqual({ '2,1': 20 }); expect(lockPart({})).toEqual({}); expect(lockPart(m)).toEqual(m);
});
test('on a phone the DM sets how a captive is found and the DC of one door', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click(); await page.waitForFunction(() => window.__pdTable.view().ready);
  const m = makeMap(12, 6); m.cells[1 * 12 + 5] = 'L'; m.cells[3 * 12 + 5] = 'L';
  await page.evaluate(async enc => { const t = window.__pdTable, mp = await import('./src/map/mappane.js'); mp.putRawLocal(t, JSON.stringify({ enc, unrevealed: ['9,3'], secret: [], label: 'T', loot: [{ id: 'captive', kind: 'npc', x: 9, y: 3, label: 'Old Bram (bound captive)', awake: true, fights: true }] })); t.submit('g/map', { enc, label: 'T' }); t.emit('state'); }, encode(m));
  const row = page.locator('#tabledrawer [data-captive]'); await openSheet(page, 'turns'); await expect(row).toContainText('still hidden'); await row.locator('select').selectOption('hurt'); await expect(row).toContainText('bloodied, bound'); await expect(row).toContainText('4/9 HP');
  await closeSheet(page); await wholeMap(page); const dc = page.getByLabel('Lock DC of the door at 5,1'); await expect(dc).toBeAttached(); await dc.evaluate(e => { e.value = '18'; e.dispatchEvent(new Event('change')); });
  expect(await page.evaluate(async () => { const mp = await import('./src/map/mappane.js'), l = mp.loadLocal(window.__pdTable); return [l.lockDcs, l.loot[0].hp]; })).toEqual([{ '5,1': 18 }, { cur: 4, max: 9 }]);
  await dc.scrollIntoViewIfNeeded().catch(() => {}); await page.screenshot({ path: 'test-results/shots/locks-390.png' });
  await page.getByRole('button', { name: 'Close', exact: true }).click(); await done(page); await openSheet(page, 'turns'); await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/captive-390.png' });
  const kept = await page.evaluate(() => { const pd = window.__pd, l = { lockDc: 15, lockDcs: { '5,1': 18 } }; pd.saveMap('Locks', { enc: '3x1:1o1L1o', ...l }); return pd.savedMaps().find(m => m.name === 'Locks'); }); expect(kept).toMatchObject({ lockDc: 15, lockDcs: { '5,1': 18 } });
  await page.reload(); await page.waitForFunction(() => window.__pd && window.__pd.savedMaps && window.__pd.savedMaps().length); expect(await page.evaluate(() => window.__pd.savedMaps()[0])).toMatchObject({ lockDc: 15, lockDcs: { '5,1': 18 } });   // through the bag's own check
});
