// PD-364 (owner, 2026-12-21): outside a fight the party explores until three rounds pass with nothing new, before or after combat; then the bots stop and the DM is asked where to go.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { quietRounds, settled } from '../src/table/encounter.js';
import { nowState } from '../src/table/now.js';
import { tickBots } from '../src/table/botrun.js';

const cells = (seen = 60) => Array.from({ length: 200 }, (_, i) => i % 20 < seen ? 'o' : 'u'), enc = seen => encode({ w: 20, h: 10, cells: cells(seen) });
function table({ seen = 8, bots = true } = {}) {
  let n = 0; const sent = []; let g = { ...game.init(), dm: 'dm' };
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d = {}) => { sent.push(k); g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); } };
  t.submit('g/map', { enc: enc(seen), label: 'T' });
  g = { ...g, cards: Object.fromEntries(['a', 'b'].map(c => ['s' + c, { seat: true, ...(bots ? { bot: true } : {}), card: { cid: c, name: c, hp: { cur: 9, max: 9 }, conds: [] } }])) };
  t.submit('g/place', { key: 'c:a', x: 1, y: 1 }); t.submit('g/place', { key: 'c:b', x: 1, y: 3 }); t.submit('g/enc', {});
  let side = 0; const round = () => { side = 1 - side; for (const [k, y] of [['c:a', 1], ['c:b', 3]]) { t.submit('g/queue', { key: k, path: [{ x: 1 + side, y }] }); t.submit('g/qgo', {}); } };
  return { t, sent, round, g: () => g };
}
test('three quiet rounds settle the party; any find starts the count again; the DM can keep exploring', () => {
  const T = table(); T.round(); T.round(); expect(quietRounds(T.g())).toBe(2); expect(settled(T.g())).toBe(false);
  T.t.submit('g/map', { enc: enc(9), label: 'T' }); expect(quietRounds(T.g())).toBe(0);   // new ground
  T.round(); T.round(); T.round(); expect(settled(T.g())).toBe(false);   // nobody met yet: a little longer than after a fight (owner, 2026-12-24)
  T.round(); T.round(); expect(settled(T.g())).toBe(true);
  expect(nowState(T.g(), 'dm', { isDM: true })).toMatchObject({ text: 'Nothing new for 5 rounds. Where next?', actions: [{ id: 'next-map' }, { id: 'offer-rest' }, { id: 'keep-exploring' }] });
  expect(nowState(T.g(), 'p', { isDM: false }).actions).toEqual([]);
  T.t.submit('g/queue', { key: 'c:a', path: [{ x: 3, y: 1 }] }); expect(nowState(T.g(), 'dm', { isDM: true }).actions[0].id).toBe('release-move');   // a person may still move
  T.t.submit('g/qgo', {}); T.t.submit('g/idle', {}); expect(settled(T.g())).toBe(false);
  for (let i = 0; i < 5; i++) T.round(); T.t.submit('g/loot', { id: 'gem', x: 6, y: 6, label: 'gem' }); expect(settled(T.g())).toBe(false);
  for (let i = 0; i < 5; i++) T.round(); expect(settled(T.g())).toBe(false);   // a reward in view is still something to do
  T.t.submit('g/take', { id: 'gem', key: 'c:a' }); expect(quietRounds(T.g())).toBe(0);
  const p = game.reduce(T.g(), { k: 'g/idle', d: { done: true }, a: 'p1', s: 999 }, { host: 'dm', isActive: () => true }); expect(settled(p)).toBe(false);   // the DM's call only
});
test('after a fight three quiet rounds are enough, also for a DM who is asked', () => {
  const T = table(); T.t.submit('g/place', { key: 'm:Rat', x: 6, y: 1 }); T.t.submit('g/init', { rolls: [['c:a', 9], ['c:b', 8], ['m:Rat', 7]].map(([key, total]) => ({ key, total })) }); expect(T.g().enc.phase).toBe('combat');
  T.t.submit('g/down', { key: 'm:Rat' }); expect(T.g().enc.phase).toBe('free'); T.round(); T.round(); expect(settled(T.g())).toBe(false); T.round(); expect(settled(T.g())).toBe(true);
  expect(nowState(T.g(), 'dm', { isDM: true }).text).toBe('Nothing new for 3 rounds. Where next?');
});
test('bots stop when settled, say so when nothing is left, and go on when told to', async () => {
  const run = async (T, state, n) => { for (let i = 0; i < n; i++) { tickBots(T.t, T.g(), { bag: { characters: [] }, attacksOf: () => [] }, state, { exploreAfter: 0, freeDelay: 0, rng: () => 0 }); await new Promise(r => setTimeout(r, 6)); } };
  const T = table({ seen: 20 }); await run(T, {}, 4); expect(settled(T.g())).toBe(true);   // the whole map is known: no wandering
  const S = table({ seen: 8 }), st = {}; for (let i = 0; i < 5; i++) S.round(); expect(settled(S.g())).toBe(true); S.sent.length = 0;
  await run(S, st, 60); expect(S.sent).toEqual([]);
  S.t.submit('g/idle', {}); S.sent.length = 0; for (let i = 0; i < 80 && !S.sent.includes('g/queue'); i++) await run(S, st, 1).then(() => new Promise(r => setTimeout(r, 10))); expect(S.sent).toContain('g/queue');
});

test('the walk back to a closed door is not "nothing new": the bots get there and ask to open it (PD-478)', async () => {
  // a long known corridor, the party at one end, the only unseen place behind the door at the other
  const w = 60, map = encode({ w, h: 4, cells: Array.from({ length: w * 4 }, (_, i) => { const x = i % w, y = Math.floor(i / w); return y === 3 ? 's' : x === 0 ? 'u' : x === 1 ? (y === 1 ? 'D' : 's') : 'o'; }) });
  const T = table(), ids = ['a', 'b', 'c', 'd'], st = {}; T.t.submit('g/enc', { stop: true }); T.t.submit('g/map', { enc: map, label: 'Corridor' });
  Object.assign(T.g(), { cards: Object.fromEntries(ids.map(c => ['s' + c, { seat: true, bot: true, card: { cid: c, name: c, hp: { cur: 9, max: 9 }, conds: [] } }])) });
  ids.forEach((c, i) => T.t.submit('g/place', { key: 'c:' + c, x: 58 - (i >> 1), y: i % 2 })); T.t.submit('g/enc', {});
  for (let i = 0; i < 900 && !T.sent.includes('g/dreq') && !settled(T.g()); i++) { tickBots(T.t, T.g(), { bag: { characters: [] }, attacksOf: () => [] }, st, { exploreAfter: 0, freeDelay: 0, rng: () => 0 }); if (T.g().enc.queue.length) T.t.submit('g/qgo', {}); await new Promise(r => setTimeout(r, 10)); }
  expect(settled(T.g())).toBe(false); expect(T.sent).toContain('g/dreq');
});
test('steps that lead nowhere new do end: a party that only goes back and forth settles', () => {
  const T = table(); let n = 0; for (; n < 200 && !settled(T.g()); n++) { T.t.submit('g/queue', { key: 'c:a', path: [{ x: n % 2 ? 1 : 2, y: 1 }], way: true }); T.t.submit('g/qgo', {}); }
  expect(settled(T.g())).toBe(true); expect(n).toBeLessThan(30);
});

test('a search never gives a hidden door away, and a closed vote and a taken rest stay in the event list (run 8)', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { resolveDoors, putRawLocal } = await import('../src/map/mappane.js');
  const say = (secret, die) => { const T = table(), sent = []; T.t.meta = { roomId: 'q' + secret + die }; putRawLocal(T.t, JSON.stringify({ enc: enc(20), unrevealed: [], secret: secret ? ['2,1'] : [], label: 'T' })); T.t.submit('g/dreq', { key: 'c:a', act: 'search' }); const real = T.t.submit; T.t.submit = (k, d) => { if (k === 'g/dres') sent.push(d.msg); real(k, d); }; resolveDoors(T.t, T.g(), () => die); return sent.join(); };
  expect(say(true, 0.2)).toBe('a searches and finds nothing.'); expect(say(false, 0.2)).toBe('a searches and finds nothing.'); expect(say(false, 0.95)).toBe('a searches and finds nothing.'); expect(say(true, 0.95)).toBe('a finds a hidden door.');
  const T = table(); T.t.submit('g/ask', { q: 'Rest here?' }); T.t.submit('g/vote', { id: T.g().vote.id, v: 'yes' }); T.t.submit('g/vclose', { id: T.g().vote.id }); expect(T.g().elog.at(-1)).toBe('Vote: “Rest here?” Yes 1, No 0.');
  T.t.submit('g/rest', { kind: 'long' }); T.t.submit('g/restans', { id: T.g().rest.id, cid: 'a', ok: true }); expect(T.g().elog.at(-1)).toBe('a takes a long rest.');
});
