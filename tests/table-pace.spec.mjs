// PD-358 / PD-359: a party of bots all moves in free movement, and bot turns play one step at a time at the DM's chosen speed.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { playTurn, tickBots, PACES, paceOf } from '../src/table/botrun.js';
import { leaders, explorePlan } from '../src/table/botfree.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
function table({ bots = [1, 1, 1], enc }) {
  let n = 0; const sent = [], ids = ['a', 'b', 'c'];
  const pd = { bag: { characters: ids.map(id => ({ id, name: id, class: 'Fighter', hp: { cur: 9, max: 9 } })), init: { rows: [{ name: 'Orc 1', hp: { cur: 15, max: 15 } }] } }, save() {}, attacksOf: () => [], monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }) };
  let g = { ...game.init(), dm: 'dm' };
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); } };
  t.submit('g/map', { enc: encode({ w: 30, h: 8, cells: Array.from({ length: 240 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(ids.map((cid, i) => ['s' + i, { seat: true, ...(bots[i] ? { bot: true } : {}), card: { cid, name: cid, ac: 10, hp: { cur: 9, max: 9 }, conds: [] } }])) };
  ids.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 + i }));
  g = { ...g, enc };
  return { t, pd, sent, g: () => g, set: f => { g = f(g); } };
}
const free = { phase: 'free', queue: [], order: [], init: {}, turn: 0, round: 0, acts: {}, down: {}, report: null };

test('a party of only bots explores together and then settles', async () => {
  const T = table({ enc: free }); T.t.submit('g/loot', { id: 'gem', x: 20, y: 2, label: 'a gem' });
  const at0 = JSON.stringify(T.g().pos), start = T.g().pos, state = {}, opts = { rng: () => 0.5, exploreAfter: 0, freeDelay: 0 }, moved = new Set();
  for (let i = 0; i < 90; i++) {
    tickBots(T.t, T.g(), T.pd, state, opts); await wait(40);
    if (T.g().enc.queue.length) T.t.submit('g/qgo', {});
    for (const k of Object.keys(start)) if (T.g().pos[k].x !== start[k].x) moved.add(k);
    if (moved.size === 3) break;
  }
  expect(JSON.stringify(T.g().pos)).not.toBe(at0); expect([...moved].sort()).toEqual(['c:a', 'c:b', 'c:c']);
});

test('bots answer to one explorer, or to the character the DM plays by hand', () => {
  const T = table({ enc: free });
  expect(leaders(T.g(), 'c:b')).toEqual(['c:a']); expect(leaders(T.g(), 'c:c')).toEqual(['c:a']); expect(leaders(T.g(), 'c:a')).toEqual([]);
  const H = table({ bots: [1, 1, 0], enc: free }); expect(leaders(H.g(), 'c:a')).toEqual(['c:c']); expect(leaders(H.g(), 'c:b')).toEqual(['c:c']);
});

test('the DM sets the bot speed; nobody else can, and an older table plays at Normal', () => {
  const T = table({ enc: free }); T.t.submit('g/mode', { pace: 'slow' }); expect(paceOf(T.g())).toBe(PACES.slow); expect(T.g().mode.move).toBe('turn');
  for (const [fast, slow] of [['faster', 'fast'], ['ludicrous', 'faster']]) { T.t.submit('g/mode', { pace: fast }); expect(paceOf(T.g())).toBe(PACES[fast]); expect(PACES[fast].start).toBeLessThan(PACES[slow].start); expect(PACES[fast].step).toBeLessThan(PACES[slow].step); } T.t.submit('g/mode', { pace: 'slow' });   // MD-42
  T.t.submit('g/mode', { pace: 'warp' }); expect(T.g().mode.pace).toBe('slow');
  expect(game.reduce(T.g(), { k: 'g/mode', d: { pace: 'fast' }, a: 'p1', s: 99 }, { host: 'dm', isActive: () => true }).mode.pace).toBe('slow');
  expect(paceOf({ mode: { move: 'turn', diag: '555' } })).toBe(PACES.normal);
});

test('a paced turn shows one step at a time, survives a second Play tap, and ends once', async () => {
  const T = table({ enc: { ...free, phase: 'combat', order: ['c:a', 'c:b', 'c:c', 'm:Orc 1'], round: 1, tid: 1 } });
  T.t.submit('g/place', { key: 'm:Orc 1', x: 5, y: 1 }); T.sent.length = 0;
  const state = { done: '1:0:c:a' }, opts = { rng: () => 0.5 };
  playTurn(T.t, T.g(), 'c:a', T.pd, { ...opts, step: 120 });
  expect(T.sent).toEqual(['g/move']);
  playTurn(T.t, T.g(), 'c:a', T.pd, { ...opts, step: 120 }); tickBots(T.t, T.g(), T.pd, state, opts); await wait(20); expect(T.sent).toEqual(['g/move']);   // still showing the move
  await wait(120); tickBots(T.t, T.g(), T.pd, state, opts); await wait(20);
  expect(T.sent).toContain('g/eact'); expect(T.sent).not.toContain('g/endturn');
  await wait(130); tickBots(T.t, T.g(), T.pd, state, opts); await wait(20);
  expect(T.sent.filter(k => k === 'g/endturn')).toHaveLength(1); expect(T.sent.filter(k => k === 'g/eact')).toHaveLength(1); expect(T.g().enc.turn).toBe(1);
});

test('nobody ends a move on a captive, a bot looks it over once and then goes on (owner, 2026-12-21)', async () => {
  const T = table({ enc: { ...free, phase: 'combat', order: ['c:a', 'c:b', 'c:c'], round: 1, tid: 1 } });
  T.t.submit('g/loot', { id: 'cap', kind: 'npc', x: 3, y: 1, label: 'Mira' });
  T.t.submit('g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }, { x: 3, y: 1 }] }); expect(T.g().pos['c:a'].x).toBe(1);
  T.t.submit('g/place', { key: 'c:a', x: 3, y: 1 }); expect(T.g().pos['c:a'].x).toBe(1);
  T.t.submit('g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }] }); expect(T.g().pos['c:a'].x).toBe(4);   // past them is fine
  T.set(g => ({ ...g, enc: free })); T.t.submit('g/queue', { key: 'c:b', path: [{ x: 2, y: 1 }, { x: 3, y: 1 }] }); T.t.submit('g/qgo', {}); expect(T.g().pos['c:b'].x).toBe(1);
  expect(explorePlan(T.g(), 'c:b', { speed: 30 }).path.length).toBeGreaterThan(0);
  expect(explorePlan(T.g(), 'c:b', { speed: 30 }, new Set(['cap']))).toBeNull();
});

test('Dash and Disengage are the action: refused when it is spent, and spent by them (run 7 friction 017)', () => {
  const T = table({ enc: { ...free, phase: 'combat', order: ['c:a', 'c:b', 'c:c'], round: 1, tid: 1 } });
  T.t.submit('g/act', { key: 'c:a', act: 'dash' }); expect(T.g().enc.acts['c:a'].action).toBe(true); expect(T.g().use['c:a'].dash).toBe(true);
  T.t.submit('g/act', { key: 'c:a', act: 'disengage' }); expect(T.g().use['c:a'].dis).toBeFalsy();
});

test('nothing kept by turn or round outlives a fight: movement, Disengage, round snapshots, heal and flee counts (run 10 friction 017)', async () => {
  const T = table({ bots: [0, 0, 0], enc: free }), start = () => { T.t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 2 }); T.t.submit('g/enc', {}); T.t.submit('g/init', { rolls: ['c:a', 'm:Orc 1', 'c:b', 'c:c'].map((key, i) => ({ key, total: 20 - i })) }); };
  T.t.submit('g/enc', { stop: true }); start(); expect(T.g().enc).toMatchObject({ phase: 'combat', n: 1, round: 1, turn: 0 });
  T.t.submit('g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }, { x: 3, y: 1 }] }); T.t.submit('g/act', { key: 'c:a', act: 'disengage' }); expect(T.g().use['c:a']).toMatchObject({ ft: 10, dis: true });
  T.t.submit('g/enc', { stop: true }); start(); expect(T.g().enc.n).toBe(2); expect(T.g().use).toEqual({});
  T.t.submit('g/move', { key: 'c:a', from: { x: 3, y: 1 }, path: [{ x: 4, y: 1 }] }); expect(T.g().use['c:a'].ft).toBe(5); expect(T.g().use['c:a'].dis).toBeFalsy();
  const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  try {
    const { autoSnapshot, lastRoundSnap, loadStore } = await import('../src/table/snapctl.js'); T.t.meta = { roomId: 'r' };
    expect(autoSnapshot(T.t, T.g())).toBeTruthy(); expect(autoSnapshot(T.t, T.g())).toBeNull();
    T.t.submit('g/enc', { stop: true }); start(); expect(lastRoundSnap(T.t)).toBeNull();   // the last fight's round 1 is not this one's
    expect(autoSnapshot(T.t, T.g())).toBeTruthy(); expect(lastRoundSnap(T.t).pub.enc.n).toBe(3); expect(loadStore(T.t).snaps.length).toBe(2);
  } finally { delete globalThis.localStorage; }
});
