// PD-348: opportunity attacks are only between sides: a character leaving another character's reach (bot-played or not) prompts nothing; leaving a monster's reach does.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true }, op = (k, d, a = 'dm', s = 1) => ({ k, d, a, s }), red = (g, o) => game.reduce(g, o, ctx);
function combat(at) {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }));
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'A', hp: { cur: 9, max: 9 }, conds: [], }, bot: true }, p2: { card: { cid: 'b', name: 'B', hp: { cur: 9, max: 9 }, conds: [] }, bot: true } } };
  g = red(g, op('g/place', { key: 'c:a', x: 1, y: 1 })); g = red(g, op('g/place', { key: 'c:b', x: 2, y: 1 })); g = red(g, op('g/place', { key: 'm:Orc', ...at }));
  return { ...g, enc: { phase: 'combat', order: ['c:a', 'c:b', 'm:Orc'], turn: 0, round: 1, init: { 'c:a': 15, 'c:b': 12, 'm:Orc': 5 }, acts: {}, down: {}, queue: [], tid: 1 } };
}
const away = { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }, { x: 1, y: 3 }] };

test('a character leaving another character\'s reach provokes nothing', () => {
  const g = red(combat({ x: 7, y: 7 }), op('g/move', away, 'p1', 2));
  expect(g.pos['c:a'].y).toBe(3); expect(g.oa).toEqual([]);
});
test('leaving a monster\'s reach still prompts the monster\'s side only', () => {
  const g = red(combat({ x: 0, y: 1 }), op('g/move', away, 'p1', 2));
  expect(g.oa.map(o => o.reactor)).toEqual(['m:Orc']);
});
test('a reaction comes back at the start of the creature\'s own turn, not when the round changes (run 10 friction 012)', () => {
  const order = ['m:Orc', 'c:a', 'c:b'], away2 = (k, x) => ({ key: k, from: { x, y: 1 }, path: [{ x, y: 2 }, { x, y: 3 }] });   // the orc acts first, then reacts on A's turn
  let g = combat({ x: 1, y: 0 }); g = { ...g, enc: { ...g.enc, order, turn: 1 } };
  g = red(g, op('g/move', away2('c:a', 1), 'dm', 2)); expect(g.oa.length).toBe(1); g = red(g, op('g/react', { id: g.oa[0].id, take: true }, 'dm', 3)); expect('m:Orc' in g.reacted).toBe(true);
  g = red(g, op('g/endturn', {}, 'dm', 4)); g = red(g, op('g/move', away2('c:b', 2), 'dm', 5)); expect(g.oa).toEqual([]);   // still spent on the next creature's turn
  g = red(g, op('g/endturn', {}, 'dm', 6)); expect(g.enc.turn).toBe(0); expect('m:Orc' in g.reacted).toBe(false);   // its own turn: back
  // the other way round: the orc is last, reacts on A's turn in round 1, and has had its own turn before round 2
  let h = combat({ x: 1, y: 0 }); h = { ...h, enc: { ...h.enc, order: ['c:a', 'c:b', 'm:Orc'], turn: 1 } }; h = red(h, op('g/move', away2('c:b', 2), 'dm', 7)); h = red(h, op('g/react', { id: h.oa[0].id, take: true }, 'dm', 8));
  h = red(h, op('g/endturn', {}, 'dm', 9)); expect('m:Orc' in h.reacted).toBe(false); h = red(h, op('g/endturn', {}, 'dm', 10)); expect(h.enc.round).toBe(2);
  h = red(h, op('g/move', away2('c:a', 1), 'dm', 11)); expect(h.oa.map(o => o.reactor)).toEqual(['m:Orc']);
  // across the round: it reacted after its own turn, so a new round alone gives nothing back
  let k = combat({ x: 1, y: 0 }); k = { ...k, enc: { ...k.enc, order: ['c:b', 'm:Orc', 'c:a'], turn: 2 } }; k = red(k, op('g/move', away2('c:a', 1), 'dm', 12)); k = red(k, op('g/react', { id: k.oa[0].id, take: true }, 'dm', 13)); k = red(k, op('g/endturn', {}, 'dm', 14));
  expect(k.enc.round).toBe(2); k = red(k, op('g/move', away2('c:b', 2), 'dm', 15)); expect(k.oa).toEqual([]);
});

test('an opportunity attack fells the mover on the square it was leaving, not where it was going (run 12)', () => {
  const ctx = { host: 'dm', isActive: () => true }; let n = 100; const go = (g, k, d) => game.reduce(g, { k, d, a: 'dm', s: ++n }, ctx);
  let g = go({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }) }); g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [key, x] of [['c:a', 2], ['m:Magmin 1', 3], ['m:Orc 1', 10]]) g = go(g, 'g/place', { key, x, y: 2, reach: 5 });
  g = { ...g, enc: { phase: 'combat', order: ['m:Magmin 1', 'c:a', 'm:Orc 1'], turn: 0, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {} } };
  g = go(g, 'g/move', { key: 'm:Magmin 1', from: { x: 3, y: 2 }, path: [{ x: 4, y: 2 }, { x: 5, y: 2 }, { x: 6, y: 2 }] }); expect(g.oa).toMatchObject([{ reactor: 'c:a', at: { x: 3, y: 2 } }]); expect(g.pos['m:Magmin 1'].x).toBe(6);
  const hit = go(g, 'g/down', { key: 'm:Magmin 1', by: 'c:a' }); expect(hit.pos['m:Magmin 1']).toBeUndefined(); expect(hit.bodies).toMatchObject([{ key: 'm:Magmin 1', x: 3, y: 2 }]); expect(hit.enc.burst).toEqual([{ name: 'Magmin 1', x: 3, y: 2, sz: 1, hits: ['c:a'] }]); expect(go(g, 'g/down', { key: 'm:Magmin 1' }).enc.burst[0].hits).toEqual([]);
  expect(go(g, 'g/down', { key: 'm:Magmin 1' }).enc.burst[0].x).toBe(6);   // felled some other way: where it stands
});
