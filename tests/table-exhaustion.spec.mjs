// MD-29: exhaustion counts at the table: speed, attack rolls, checks (2014 rules).
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { slowed, halfSpeed, edges, tired } from '../src/table/stance.js';
import { rollCheck } from '../src/table/exam.js';
import { publicCard, cleanCard } from '../src/table/project.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const at = (exh, conds = ['Exhausted']) => { let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 8)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30, conds, exh } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); return red(g, 'g/place', { key: 'm:Orc 1', x: 2, y: 1 }); };

test('@quick speed is halved from level 2 and gone at 5, attacks have disadvantage from 3', () => {
  expect([1, 2, 3, 4, 5, 6].map(l => slowed(at(l), 'c:a'))).toEqual([0, 15, 15, 15, 1000, 1000]); expect(halfSpeed(at(1), 'c:a')).toBe(15); expect(halfSpeed(at(2), 'c:a'), 'half of what is left').toBe(7);
  expect(edges(at(2), 'c:a', 'm:Orc 1').dis).toEqual([]); expect(edges(at(3), 'c:a', 'm:Orc 1').dis).toEqual(['Vex is exhausted']); expect(edges(at(3), 'm:Orc 1', 'c:a').dis).toEqual([]);
});
test('@quick the level goes with the public card only while the condition is there, and only 1 to 6', () => {
  expect(tired(at(3, []), 'c:a')).toBe(0); expect(tired(at(9), 'c:a')).toBeLessThanOrEqual(6); expect('exh' in publicCard({ id: 'a' }, { conds: [] })).toBe(false); expect(cleanCard({ cid: 'a', conds: ['Exhausted'], exh: 4 }).exh).toBe(4);
});
test('@quick a poisoned or exhausted character makes checks with the lower of two dice; others throw one', () => {
  const bag = conditions => ({ characters: [{ id: 'a', name: 'Vex', level: 1, conditions }] }), dice = () => { const l = [.9, .1, .5]; return () => l.shift(); }, roll = c => rollCheck(bag(c), 'c:a', 'perception', dice()).d20;
  expect(roll([])).toBe(19); expect(roll(['Poisoned'])).toBe(3); expect(roll(['Exhausted'])).toBe(3); expect(roll(['Prone'])).toBe(19);
});
