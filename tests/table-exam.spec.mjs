// PD-348 F11: looking over a captive: examine, the DM's check call, the roll, pass or fail, and what the table learns.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true };
const op = (k, d, a = 'dm', s = 1) => ({ k, d, a, s });
const red = (g, o) => game.reduce(g, o, ctx);
function table() {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 6, h: 6, cells: Array.from({ length: 36 }, () => 'o') }), label: 'Cellar' }));
  g = { ...g, cards: { p1: { card: { cid: 'thorn', name: 'Thorn', hp: { cur: 12, max: 12 }, conds: [] } } } };
  g = red(g, op('g/place', { key: 'c:thorn', x: 1, y: 1 }));
  g = red(g, op('g/loot', { id: 'cap', x: 2, y: 1, kind: 'npc', label: 'Odalys' }));
  return g;
}

test('@quick the DM can take a check back before the roll (run 16, 031)', () => {
  let g = red(table(), op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 2)); const id = g.exams[0].id, back = (g, a = 'dm') => red(g, op('g/check', { id, back: true }, a, 4)); expect(back(g)).toBe(g);
  g = red(g, op('g/check', { id, skill: 'perception', dc: 12 }, 'dm', 3)); expect(back(g, 'p1')).toBe(g); g = back(g); expect(g.exams[0]).toEqual({ id, item: 'cap', key: 'c:thorn', st: 'ask' });
  g = red(g, op('g/check', { id, skill: 'medicine', dc: 10 }, 'dm', 5)); expect(g.exams[0]).toMatchObject({ st: 'roll', skill: 'medicine', dc: 10 });
});

test('a pass makes the captive known and the DM tells what it shows; a fail leaves it unknown', () => {
  let g = table();
  g = red(g, op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 2));
  expect(g.exams).toHaveLength(1); expect(g.exams[0].st).toBe('ask');
  const id = g.exams[0].id;
  expect(red(g, op('g/check', { id, skill: 'perception', dc: 12 }, 'p1', 3))).toBe(g);   // only the DM calls for a check
  g = red(g, op('g/check', { id, skill: 'perception', dc: 12 }, 'dm', 3));
  expect(g.exams[0]).toMatchObject({ st: 'roll', skill: 'perception', dc: 12 });
  const fail = red(g, op('g/checkres', { id, total: 7 }, 'p1', 4));
  expect(fail.exams[0]).toMatchObject({ st: 'fail', total: 7 }); expect(fail.loot[0].known).toBeFalsy();
  const pass = red(g, op('g/checkres', { id, total: 15 }, 'p1', 4));
  expect(pass.exams[0].st).toBe('pass'); expect(pass.loot[0].known).toBe(true);
  const told = red(pass, op('g/know', { id: 'cap', text: 'Wounded but alive' }, 'dm', 5));
  expect(told.loot[0].fact).toBe('Wounded but alive');
  expect(red(told, op('g/exdone', { id }, 'dm', 6)).exams).toHaveLength(0);
});

test('a look needs reach, one open look per item, and a roll only from the character\'s player', () => {
  let g = table();
  g = red(g, op('g/place', { key: 'c:thorn', x: 5, y: 5 }));
  expect(red(g, op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 2)).exams).toHaveLength(0);   // too far
  g = red(g, op('g/place', { key: 'c:thorn', x: 1, y: 1 }));
  g = red(g, op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 2));
  expect(red(g, op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 3)).exams).toHaveLength(1);
  const id = g.exams[0].id;
  g = red(g, op('g/check', { id, skill: 'medicine', dc: 10 }, 'dm', 3));
  expect(red(g, op('g/checkres', { id, total: 20 }, 'other', 4))).toBe(g);
  expect(red(g, op('g/check', { id, skill: 'stealth', dc: 10 }, 'dm', 4))).toBe(g);
});

test('freeing the captive or restoring drops its open look', () => {
  let g = table();
  g = red(g, op('g/exam', { id: 'cap', key: 'c:thorn' }, 'p1', 2));
  const freed = red(g, op('g/take', { id: 'cap', key: 'c:thorn' }, 'p1', 3));
  expect(freed.exams).toHaveLength(0);
});

test('a check shows in the Rolls list with its die and modifier, and never gives the DC away (run 7)', () => {
  let g = { ...game.init(), dm: 'dm', cards: { p1: { card: { cid: 'v', name: 'Vex' } } }, exams: [{ id: 'e1', item: 'cap', key: 'c:v', st: 'roll', skill: 'medicine', dc: 13 }] };
  const send = d => game.reduce(g, { k: 'g/checkres', d: { id: 'e1', ...d }, a: 'p1', s: 9 }, { host: 'dm', isActive: () => true });
  expect(send({ total: 10, d20: 8, bonus: 2 }).feed).toEqual([{ id: 'p1:9', a: 'p1', label: 'Vex · Medicine', notation: '1d20+2', faces: [8], total: 10, detail: '1d20: 8  ·  +2', notes: [], at: 0 }]);
  expect(send({ total: 10, d20: 20, bonus: 2 }).feed[0]).toMatchObject({ faces: [], total: 10, detail: '' });   // a die that does not add up is not shown
  expect(JSON.stringify(send({ total: 10, d20: 8, bonus: 2 }).feed)).not.toContain('13');
});
