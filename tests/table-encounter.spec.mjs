// PD-342 E3: encounter state machine in the game reducer. Pure model, no browser.
import { test, expect } from '@playwright/test';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { makeMap, setKind, encode } from '../src/map/grid.js';

let L = 0; const ops = [], seqs = {};
const op = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
const G = () => reduce(ops, game).game;
const fresh = () => { ops.length = 0; L = 0; for (const k in seqs) delete seqs[k];
  op('dm', 'create', { title: 'T', name: 'DM' }); op('p1', 'join', { name: 'Thorn' }); op('p2', 'join', { name: 'Wren' });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('p2', 'g/card', { card: { cid: 'c2', name: 'Wren' } });
  const m = makeMap(12, 6); for (let y = 0; y < 6; y++) for (let x = 8; x < 12; x++) setKind(m, x, y, 'u');   // east part is fog
  op('dm', 'g/map', { enc: encode(m) });
  op('dm', 'g/place', { key: 'c:c1', x: 1, y: 1 }); op('dm', 'g/place', { key: 'c:c2', x: 1, y: 3 });
  op('dm', 'g/place', { key: 'm:Goblin', x: 10, y: 1 });   // in fog: hidden
  op('dm', 'g/enc', {}); };
const path = (x, y) => [{ x, y }];

test('@quick free phase: queue, retract, DM releases one move at a time', () => {
  fresh();
  expect(G().enc.phase).toBe('free');
  op('p2', 'g/queue', { key: 'c:c1', path: path(2, 1) });   // not theirs
  expect(G().enc.queue.length).toBe(0);
  const q1 = op('p1', 'g/queue', { key: 'c:c1', path: path(2, 1) }), q2 = op('p1', 'g/queue', { key: 'c:c1', path: path(3, 1) });
  expect(G().enc.queue.length).toBe(2);
  op('p2', 'g/unqueue', { id: 'p1:' + q2.s });   // another player cannot retract
  expect(G().enc.queue.length).toBe(2);
  op('p1', 'g/unqueue', { id: 'p1:' + q2.s });
  expect(G().enc.queue.length).toBe(1);
  op('p1', 'g/qgo', {});   // players cannot release
  expect(G().pos['c:c1'].x).toBe(1);
  op('dm', 'g/qgo', {});
  expect(G().pos['c:c1'].x).toBe(2); expect(G().enc.queue.length).toBe(0); expect(G().enc.phase).toBe('free');
});

test('@quick a visible monster asks for initiative; the DM rolls; turns, actions, end', () => {
  fresh();
  op('dm', 'g/place', { key: 'm:Goblin', x: 6, y: 1 });   // out of fog -> seen
  expect(G().enc.phase).toBe('rolling');
  op('p1', 'g/init', { rolls: [{ key: 'c:c1', total: 20 }] });   // not the DM
  expect(G().enc.phase).toBe('rolling');
  op('dm', 'g/init', { rolls: [{ key: 'c:c1', total: 12 }, { key: 'm:Goblin', total: 15 }, { key: 'c:c2', total: 8 }, { key: 'm:Nope', total: 30 }] });
  let e = G().enc; expect(e.phase).toBe('combat'); expect(e.order).toEqual(['m:Goblin', 'c:c1', 'c:c2']); expect(e.round).toBe(1);
  op('p1', 'g/move', { key: 'c:c1', from: { x: 1, y: 1 }, path: path(2, 1) });   // goblin's turn: refused
  expect(G().pos['c:c1'].x).toBe(1);
  op('dm', 'g/endturn', {});
  op('p2', 'g/eact', { key: 'c:c1', act: 'action' });   // not theirs
  op('p1', 'g/eact', { key: 'c:c1', act: 'action' }); op('p1', 'g/eact', { key: 'c:c1', act: 'action' }); op('p1', 'g/eact', { key: 'c:c1', act: 'bonus' });
  expect(G().enc.acts['c:c1']).toEqual({ action: true, bonus: true });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }] });
  expect(G().pos['c:c1'].x).toBe(2);
  op('p1', 'g/endturn', {}); op('p2', 'g/endturn', {});
  e = G().enc; expect(e.turn).toBe(0); expect(e.round).toBe(2); expect(e.acts).toEqual({});
  op('dm', 'g/down', { key: 'm:Goblin' });   // active goblin falls: last foe, fight over
  e = G().enc; expect(e.phase).toBe('free'); expect(e.order).toEqual([]);
});

test('@quick a down token is skipped; leaving the map clears tokens', () => {
  fresh();
  op('dm', 'g/place', { key: 'm:Goblin', x: 6, y: 1 }); op('dm', 'g/place', { key: 'm:Orc', x: 7, y: 2 });
  op('dm', 'g/init', { rolls: [{ key: 'c:c1', total: 10 }, { key: 'm:Goblin', total: 9 }, { key: 'm:Orc', total: 8 }, { key: 'c:c2', total: 7 }] });
  op('dm', 'g/down', { key: 'm:Goblin' });
  expect(G().enc.phase).toBe('combat');
  op('dm', 'g/endturn', {}); expect(G().enc.order[G().enc.turn]).toBe('m:Orc');
  op('dm', 'g/leave', {});
  expect(G().map).toBeNull(); expect(G().enc).toBeNull(); expect(Object.keys(G().pos).length).toBe(0);
});

test('@quick a foe that falls leaves the map at once, not when the fight ends; its square is free and its body is there; a character stays', () => {
  fresh();
  op('dm', 'g/place', { key: 'm:Goblin', x: 6, y: 1 }); op('dm', 'g/place', { key: 'm:Orc', x: 7, y: 2 });
  op('dm', 'g/init', { rolls: [{ key: 'm:Goblin', total: 12 }, { key: 'c:c1', total: 10 }, { key: 'm:Orc', total: 8 }, { key: 'c:c2', total: 7 }] });
  op('dm', 'g/down', { key: 'm:Goblin' });
  expect(G().pos['m:Goblin']).toBeUndefined(); expect(G().enc.phase).toBe('combat'); expect(G().enc.down['m:Goblin']).toBe(true); expect(G().bodies.map(b => [b.key, b.x, b.y])).toEqual([['m:Goblin', 6, 1]]);
  expect(G().enc.order[G().enc.turn], 'it fell on its own turn: the next one is up').toBe('c:c1');
  op('dm', 'g/place', { key: 'c:c2', x: 6, y: 1 }); expect(G().pos['c:c2']).toMatchObject({ x: 6, y: 1 });
  op('dm', 'g/down', { key: 'c:c2' }); expect(G().pos['c:c2']).toBeTruthy();
  op('dm', 'g/down', { key: 'm:Orc' }); expect(G().enc.phase).toBe('free'); expect(G().award.foes).toEqual(['Goblin', 'Orc']);
});

test('@quick the fight report (the aftermath) ends when the party moves again: queue, release or a free move', () => {
  for (const how of ['queue', 'qgo', 'move']) {
    fresh();
    const g = G(); expect(g.enc.phase).toBe('free');
    // fake an ended fight: report set, free phase
    ops.push(op('dm', 'g/enc', { stop: true })); op('dm', 'g/enc', {});
    const with_report = { ...G(), enc: { ...G().enc, report: { rounds: 2, foes: ['Goblin'], party: 0 } } };
    expect(with_report.enc.report).toBeTruthy();
    const step = (gg, o) => game.reduce(gg, o, { host: 'dm' });
    const q = o => ({ ...o, l: ++L });
    let out;
    if (how === 'queue') out = step(with_report, q({ a: 'p1', s: 90, k: 'g/queue', d: { key: 'c:c1', path: path(2, 1) } }));
    if (how === 'qgo') { const withQ = step(with_report, q({ a: 'p1', s: 91, k: 'g/queue', d: { key: 'c:c1', path: path(2, 1) } })); expect(withQ.enc.report, 'queue clears it already').toBe(null); const again = { ...withQ, enc: { ...withQ.enc, report: { rounds: 1, foes: [], party: 0 } } }; out = step(again, q({ a: 'dm', s: 92, k: 'g/qgo', d: {} })); }
    if (how === 'move') out = step({ ...with_report, mode: { ...with_report.mode, move: 'any' } }, q({ a: 'p1', s: 93, k: 'g/move', d: { key: 'c:c1', from: { x: 1, y: 1 }, path: path(2, 1) } }));
    expect(out.enc.report, how).toBe(null);
  }
});

test('@quick reactions reset by the encounter round in combat, by the tracker round otherwise (W2)', async () => {
  const { roundOf, tidOf } = await import('../src/table/encounter.js');
  expect(roundOf({ enc: { phase: 'combat', round: 3, turn: 1 }, proj: { round: 1, rows: [] } })).toBe(3);
  expect(roundOf({ enc: { phase: 'free' }, proj: { round: 4, rows: [] } })).toBe(4);
  expect(roundOf({ enc: null, proj: null })).toBe(0);
  expect(tidOf({ enc: { phase: 'combat', round: 3, turn: 1 }, proj: { round: 1, rows: [{ active: true }] } })).toBe(301);
});
