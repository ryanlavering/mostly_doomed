// PD-348 run-3 R3-2: when the last foe goes down the fight ends and the fallen monsters leave the board, so a body in a doorway cannot block the way on.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true }, op = (k, d, a = 'dm', s = 1) => ({ k, d, a, s }), red = (g, o) => game.reduce(g, o, ctx);
test('the last foe down ends the fight and clears the fallen monsters off the board', () => {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }));
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'A', hp: { cur: 9, max: 9 }, conds: [] } } } };
  g = red(g, op('g/place', { key: 'c:a', x: 1, y: 1 })); g = red(g, op('g/place', { key: 'm:Orc 1', x: 6, y: 3 })); g = red(g, op('g/place', { key: 'm:Orc 2', x: 6, y: 5 }));
  g = { ...g, enc: { phase: 'combat', order: ['c:a', 'm:Orc 1', 'm:Orc 2'], turn: 0, round: 1, init: { 'c:a': 15, 'm:Orc 1': 5, 'm:Orc 2': 4 }, acts: {}, down: {}, queue: [], tid: 1 } };
  g = red(g, op('g/down', { key: 'm:Orc 1' }));
  expect(g.enc.phase).toBe('combat'); expect(g.pos['m:Orc 1']).toBeTruthy();   // a fight with a foe left keeps the body on the board
  g = red(g, op('g/down', { key: 'm:Orc 2' }));
  expect(g.enc.phase).toBe('free'); expect(g.enc.report.foes).toEqual(['Orc 1', 'Orc 2']);
  expect(Object.keys(g.pos)).toEqual(['c:a']);
});

test('the event log keeps the DM\'s last lines and ignores anyone else (run-5)', () => {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/elog', { text: 'Rook hits the Magmin for 4' }));
  expect(g.elog).toEqual(['Rook hits the Magmin for 4']);
  expect(red(g, op('g/elog', { text: 'sneaky' }, 'p1', 2))).toBe(g);
  for (let i = 0; i < 12; i++) g = red(g, op('g/elog', { text: 'line ' + i }, 'dm', 3 + i));
  expect(g.elog).toHaveLength(8); expect(g.elog[7]).toBe('line 11');
});

test('End encounter from combat leaves one line saying who ended it, after how many rounds, and who is down; the list is still shown (run 6)', async () => {
  const { renderEnc } = await import('../src/table/encpane.js');
  const $ = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat(9).filter(x => x != null) });
  const text = n => typeof n === 'string' ? n : n.kids.map(text).join(' ');
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }));
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Rook', hp: { cur: 0, max: 9 }, conds: [] } }, p2: { card: { cid: 'b', name: 'Vex', hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [k, x, y] of [['c:a', 1, 1], ['c:b', 1, 2], ['m:Orc 1', 6, 3]]) g = red(g, op('g/place', { key: k, x, y }));
  g = { ...g, enc: { phase: 'combat', order: ['c:a', 'c:b', 'm:Orc 1'], turn: 1, round: 3, init: {}, acts: {}, down: {}, queue: [], tid: 1 } };
  g = red(g, op('g/down', { key: 'c:a' }));
  const e = red(g, op('g/enc', { stop: true }, 'dm', 5));
  expect(e.enc).toBeNull();
  expect(e.elog.slice(-2)).toEqual(['Encounter ended by the DM after 3 rounds; down: Rook.', 'The fight is over: Vex sees to Rook, who is stable.']);
  expect(red(g, op('g/enc', { stop: true }, 'p1', 5))).toBe(g);   // only the DM
  globalThis.window = globalThis.window || {};   // the DM's scene card reads window.__pd
  for (const isDM of [true, false]) expect(text(renderEnc({ table: { submit() {} }, g: e, me: 'p2', isDM, $ }))).toContain('Encounter ended by the DM after 3 rounds');
});
