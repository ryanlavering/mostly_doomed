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
