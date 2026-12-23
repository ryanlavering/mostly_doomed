// PD-363 (owner, 2026-12-21): a captive rescued in a fight rolls initiative and fights or retreats by what they are; an unconscious one stays on the map and is carried. Anyone else who comes in late joins the order the same way.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { capture, restoreOp } from '../src/table/snapshot.js';
import { playTurn, tickBots, meOf } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
function fight({ awake = true, fights = true, turn = 0 } = {}) {
  let n = 0, g = { ...game.init(), dm: 'dm' }; const sent = [];
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d = {}, a = 'dm') => { sent.push(k); const o = g; g = game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return g !== o; } };
  t.submit('g/map', { enc: encode({ w: 30, h: 8, cells: Array.from({ length: 240 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', ac: 12, hp: { cur: 9, max: 9 }, conds: [] } }, p2: { card: { cid: 'b', name: 'Rook', ac: 12, hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [key, x, y] of [['c:a', 3, 3], ['c:b', 3, 6], ['m:Orc 1', 9, 3]]) t.submit('g/place', { key, x, y });
  t.submit('g/loot', { id: 'cap', kind: 'npc', x: 4, y: 3, label: `Old Bram (${awake ? 'bound' : 'unconscious'} captive)`, awake, fights });
  g = { ...g, enc: { ...g.enc, phase: 'combat', queue: [], order: ['c:a', 'm:Orc 1', 'c:b'], init: { 'c:a': 15, 'm:Orc 1': 10, 'c:b': 5 }, turn, round: 1, acts: {}, down: {} } };
  return { t, sent, g: () => g, set: f => { g = f(g); } };
}
const free = T => T.t.submit('g/take', { id: 'cap', key: 'c:a' }, 'p1');

test('@quick freeing takes the rescuer\'s action and turn; the captive stays on the map', () => {
  const late = fight({ turn: 1 }); expect(free(late)).toBe(false);
  const T = fight(); expect(free(T)).toBe(true); const g = T.g();
  expect(g.enc.acts['c:a'].action).toBe(true); expect(g.loot).toEqual([]); expect(g.pos['n:Old Bram']).toMatchObject({ x: 4, y: 3 }); expect(g.npcs['n:Old Bram']).toMatchObject({ mode: 'fight', hp: { cur: 9 } }); expect(g.found).toEqual([]);
  const S = fight(); S.t.submit('g/eact', { key: 'c:a', act: 'action' }); expect(free(S)).toBe(false);
});

test('@quick a lower roll joins this round, a higher one from the next, and the running turn never shifts', () => {
  const T = fight({ turn: 0 }); free(T); T.t.submit('g/join', { key: 'n:Old Bram', total: 7 });
  expect(T.g().enc.order).toEqual(['c:a', 'm:Orc 1', 'n:Old Bram', 'c:b']); expect(T.g().enc.turn).toBe(0); expect(T.t.submit('g/join', { key: 'n:Old Bram', total: 9 })).toBe(false);
  const H = fight(); free(H); H.t.submit('g/endturn'); H.t.submit('g/join', { key: 'n:Old Bram', total: 18 });
  expect(H.g().enc.order).toHaveLength(3); expect(H.g().enc.turn).toBe(1); H.t.submit('g/endturn'); H.t.submit('g/endturn');
  expect(H.g().enc).toMatchObject({ round: 2, turn: 0, join: [] }); expect(H.g().enc.order[0]).toBe('n:Old Bram');
  H.t.submit('g/endturn'); expect(H.g().enc.order[H.g().enc.turn]).toBe('c:a');
  expect(H.t.submit('g/join', { key: 'm:Ghost', total: 3 })).toBe(false); expect(H.t.submit('g/join', { key: 'n:Old Bram', total: 3 }, 'p1')).toBe(false);
});

test('@quick a new monster with the name of one that fell in an earlier fight joins, at the initiative the tracker shows (run 16, 035)', async () => {
  const pd = { bag: { characters: [], init: { rows: [{ name: 'Orc 1', total: 12, kind: 'npc' }] } }, monsterInfo: () => ({ speed: 30, attacks: [], mods: { dex: 1 } }), save() {}, attacksOf: () => [] };
  const T = fight(); T.t.submit('g/down', { key: 'm:Orc 1' }); expect(T.g().enc.phase).toBe('free'); expect(T.g().pos['m:Orc 1']).toBeUndefined(); expect(T.g().enc.down['m:Orc 1']).toBe(true);
  T.set(g => ({ ...g, enc: { ...g.enc, phase: 'combat', queue: [], order: ['c:a', 'm:Wolf 1', 'c:b'], init: { 'c:a': 15, 'm:Wolf 1': 10, 'c:b': 5 }, turn: 0, round: 1, acts: {} }, pos: { ...g.pos, 'm:Wolf 1': { x: 12, y: 3, sz: 1 } } }));
  T.t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 5 }); expect(T.g().enc.down['m:Orc 1']).toBeUndefined();
  tickBots(T.t, T.g(), pd, {}, { rng: () => 0.2, delay: 0 }); await wait(20);
  expect(T.g().enc.init['m:Orc 1']).toBe(12); expect(T.g().enc.order).toContain('m:Orc 1');
  const B = fight(); B.set(g => ({ ...g, enc: { ...g.enc, down: { 'm:Orc 1': true } } })); B.t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 5 }); expect(B.g().enc.down['m:Orc 1']).toBe(true);   // moving a body does not wake it
});

test('@quick a monster that shows up mid-fight joins, and the fight is not over while it waits', async () => {
  const T = fight(); T.t.submit('g/place', { key: 'm:Orc 2', x: 12, y: 3 });
  tickBots(T.t, T.g(), { bag: { init: { rows: [] }, characters: [] }, monsterInfo: () => ({ mods: { dex: 30 } }) }, {}, { rng: () => 0.5, delay: 1e6 });
  expect(T.g().enc.join).toEqual([{ key: 'm:Orc 2', total: 41 }]); T.t.submit('g/down', { key: 'm:Orc 1' }); expect(T.g().enc.phase).toBe('combat');
  T.t.submit('g/endturn'); T.t.submit('g/endturn'); expect(T.g().enc.order[T.g().enc.turn]).toBe('m:Orc 2'); T.t.submit('g/down', { key: 'm:Orc 2' }); expect(T.g().enc.phase).toBe('free');
});

test('@quick unconscious: carried at half speed, one at a time, dropped when the carrier falls; healing wakes them', () => {
  const T = fight({ awake: false }); free(T); const nk = 'n:Old Bram'; expect(T.g().enc.down[nk]).toBe(true);
  expect(T.t.submit('g/carry', { key: nk, by: 'c:b' }, 'p2')).toBe(false); expect(T.t.submit('g/carry', { key: nk, by: 'c:a' }, 'p1')).toBe(true);
  expect(T.g().pos[nk]).toBeUndefined(); T.t.submit('g/move', { key: 'c:a', from: { x: 3, y: 3 }, path: [{ x: 2, y: 3 }, { x: 1, y: 3 }] }, 'p1'); expect(T.g().use['c:a'].ft).toBe(20);
  const snap = restoreOp(capture(T.g(), { kind: 'snap' })); T.t.submit('g/restore', snap); expect(T.g().npcs[nk].by).toBe('c:a');
  const keep = T.g(); T.t.submit('g/carry', { key: nk, by: null }, 'p1'); expect(T.g().npcs[nk].by).toBeNull(); expect(Math.abs(T.g().pos[nk].x - 1)).toBeLessThanOrEqual(1);
  T.set(() => keep); T.t.submit('g/down', { key: 'c:a' }); expect(T.g().pos[nk]).toBeTruthy(); expect(T.g().npcs[nk].by).toBeNull();
  T.t.submit('g/npc', { key: nk, heal: 5 }); expect(T.g().enc.down[nk]).toBeUndefined(); expect(T.g().npcs[nk].hp.cur).toBe(5); expect(T.g().enc.stance[nk].prone).toBe(true); expect(T.g().elog.join()).toContain('Old Bram wakes up');
  T.t.submit('g/npc', { key: nk, dmg: 50 }); expect(T.g().enc.down[nk]).toBe(true); expect(T.g().dying[nk]).toBeUndefined();
});

test('@quick when the fight ends or the party leaves, allies count as rescued; one left lying is left behind', () => {
  const T = fight(); free(T); T.t.submit('g/down', { key: 'm:Orc 1' }); expect(T.g().enc.phase).toBe('free'); expect(T.g().npcs).toEqual({}); expect(T.g().pos['n:Old Bram']).toBeUndefined(); expect(T.g().found).toMatchObject([{ id: 'cap', kind: 'npc' }]); expect(T.g().award.cids).toEqual(['a', 'b']);
  const S = fight({ awake: false }); free(S); S.t.submit('g/enc', { stop: true }); expect(S.g().found).toHaveLength(1);
  const L = fight({ awake: false }); free(L); L.t.submit('g/leave'); expect(L.g().found).toEqual([]); expect(L.g().npcs).toEqual({});
  const O = fight(); O.set(g => ({ ...g, enc: { ...g.enc, phase: 'free', order: [] } })); O.t.submit('g/take', { id: 'cap', key: 'c:a' }, 'p1'); expect(O.g().found).toHaveLength(1);   // outside a fight nothing changes
});

test('@quick after a fight the party stabilises a dying captive, held or freed; a long rest wakes them at 1 HP (PD-423)', () => {
  const rest = (T, kind) => { T.t.submit('g/rest', { kind }); return T.t.submit('g/restans', { id: T.g().rest.id, cid: 'a', ok: true }, 'p1'); };
  const H = fight({ awake: false }); H.t.submit('g/down', { key: 'm:Orc 1' });
  expect(H.g().loot[0].ds.st).toBe('stable'); expect(H.g().elog.join()).toContain('Vex sees to Old Bram, who is stable');
  rest(H, 'short'); expect(H.g().loot[0].hp.cur).toBe(0);
  rest(H, 'long'); expect(H.g().loot[0]).toMatchObject({ awake: true, hp: { cur: 1, max: 9 } }); expect(H.g().loot[0].ds).toBeUndefined(); expect(H.g().elog.filter(x => /Old Bram wakes up/.test(x))).toHaveLength(1);
  const F = fight({ awake: false }); free(F); F.t.submit('g/enc', { stop: true });
  expect(F.g().elog.join()).toContain('Vex sees to Old Bram'); expect(F.g().found[0].out).toBe(true);
  rest(F, 'long'); expect(F.g().found[0].out).toBeUndefined(); expect(F.g().found[0].label).toContain('barely breathing');
  const D = fight({ awake: false }); D.set(g => ({ ...g, loot: g.loot.map(l => ({ ...l, hp: { cur: 0, max: 9 }, ds: { s: 0, f: 3, st: 'dead' } })) })); D.t.submit('g/down', { key: 'm:Orc 1' }); rest(D, 'long'); expect(D.g().loot[0].ds.st).toBe('dead');
  const N = fight({ awake: false }); N.set(g => ({ ...g, dying: { 'c:a': { s: 0, f: 0, st: 'dying' }, 'c:b': { s: 0, f: 0, st: 'dying' } }, enc: { ...g.enc, down: { 'c:a': true, 'c:b': true } } })); N.t.submit('g/enc', { stop: true }); expect((N.g().loot[0].ds || { st: 'dying' }).st).toBe('dying');   // nobody is up to help
});

test('@quick fighters attack, the others run, monsters may go for them but not for one lying unconscious; the DM can change it', async () => {
  const pd = { bag: { characters: [], init: { rows: [] } }, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }), save() {}, attacksOf: () => [] };
  const F = fight(); free(F); F.t.submit('g/place', { key: 'm:Orc 1', x: 6, y: 3 }); expect(plan(F.g(), meOf(F.g(), 'n:Old Bram', pd)).map(s => s.t)).toEqual(['move', 'attack', 'endturn']);
  const orc = plan(F.g(), meOf(F.g(), 'm:Orc 1', pd)).find(s => s.t === 'attack'); expect(orc.target).toBe('n:Old Bram');
  const R = fight({ fights: false }); free(R); R.t.submit('g/place', { key: 'm:Orc 1', x: 5, y: 3 }); const run = plan(R.g(), meOf(R.g(), 'n:Old Bram', pd)); expect(run.map(s => s.t)).toEqual(['disengage', 'move', 'endturn']);
  R.t.submit('g/npc', { key: 'n:Old Bram', mode: 'fight' }); expect(plan(R.g(), meOf(R.g(), 'n:Old Bram', pd)).some(s => s.t === 'attack')).toBe(true);
  const W = fight({ awake: false, fights: false }); free(W); W.t.submit('g/npc', { key: 'n:Old Bram', wake: true }); W.t.submit('g/npc', { key: 'n:Old Bram', mode: 'fight' }); expect(W.g().npcs['n:Old Bram'].hp.cur).toBe(1);   // woken at 1 HP and told to fight: closes in and attacks (run 13 friction 019)
  W.t.submit('g/place', { key: 'm:Orc 1', x: 6, y: 3 }); expect(plan(W.g(), meOf(W.g(), 'n:Old Bram', pd)).map(s => s.t)).toEqual(['move', 'attack', 'endturn']); W.t.submit('g/npc', { key: 'n:Old Bram', mode: 'flee' }); expect(plan(W.g(), meOf(W.g(), 'n:Old Bram', pd)).some(s => s.t === 'attack')).toBe(false);
  const U = fight({ awake: false }); free(U); U.t.submit('g/place', { key: 'm:Orc 1', x: 5, y: 3 }); expect((plan(U.g(), meOf(U.g(), 'm:Orc 1', pd)).find(s => s.t === 'attack') || {}).target).not.toBe('n:Old Bram');
  const Q = fight({ fights: false }); free(Q); Q.set(g => ({ ...g, enc: { ...g.enc, order: ['n:Old Bram', 'm:Orc 1'], turn: 0 } })); playTurn(Q.t, Q.g(), 'n:Old Bram', pd, { rng: () => 0.5, delay: 0, isDM: true, steps: [{ t: 'dodge' }] }); expect(Q.g().enc.stance['n:Old Bram'].dodge).toBeTruthy();   // cornered: they dodge (run 16, 027)
  const S = fight({ fights: false }); free(S); S.t.submit('g/place', { key: 'm:Orc 1', x: 25, y: 3 }); S.t.submit('g/join', { key: 'n:Old Bram', total: 12 }); S.t.submit('g/endturn');
  tickBots(S.t, S.g(), pd, {}, { rng: () => 0.5, delay: 0 }); await wait(20); expect(S.g().found).toHaveLength(1); expect(S.g().enc.order[S.g().enc.turn]).toBe('m:Orc 1'); expect(S.g().elog.join()).toContain('gets away safely');
});

test('on a phone the DM frees, carries and wakes a captive from the Encounter card', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await page.setViewportSize({ width: 390, height: 844 }); await b.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('pd.table.automon', '0')); await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/loot', { id: 'cap', kind: 'npc', x: 2, y: 1, label: 'Old Bram (unconscious captive)', fights: true }); t.submit('g/place', { key: 'm:Orc 1', x: 8, y: 8 }); t.submit('g/enc', {}); });
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat'; });
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] !== 'c:thorn') t.submit('g/endturn', {}); });
  await openSheet(b, 'turns'); await b.getByRole('button', { name: 'Free (action)' }).click(); const row = p => p.locator('#tabledrawer [data-ally="n:Old Bram"]');
  await expect(row(b)).toContainText('unconscious'); await expect(row(b).getByRole('button', { name: 'Wakes up' })).toHaveCount(0);
  await b.getByRole('button', { name: 'Carry' }).click(); await expect(row(page)).toContainText('carried by Thorn, at half speed');
  await openSheet(page, 'turns'); await expect(async () => { await row(page).scrollIntoViewIfNeeded({ timeout: 1000 }); await page.screenshot({ path: 'test-results/shots/rescue-carried-390.png' }); }).toPass();
  await page.getByRole('button', { name: 'Wakes up' }).click(); await expect(row(page)).toContainText('fighting · 1/9 HP');
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e.order.includes('n:Old Bram') || (e.join || []).some(j => j.key === 'n:Old Bram'); });
  await expect(async () => { await row(page).scrollIntoViewIfNeeded({ timeout: 1000 }); await page.screenshot({ path: 'test-results/shots/rescue-awake-390.png' }); }).toPass();
  expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth <= d.clientWidth; })).toBe(true);
});
