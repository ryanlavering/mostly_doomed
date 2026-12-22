// PD-372: cover from creatures and cover squares in the line of an attack. Pure model.
import { test, expect } from '@playwright/test';
import { makeMap, setKind } from '../src/map/grid.js';
import { coverOf } from '../src/table/range.js';
import { pickAttack } from '../src/table/attack.js';
import { playTurn } from '../src/table/botrun.js';

const at = (x, y = 2, sz = 1) => ({ x, y, sz }), map = (...sq) => { const m = makeMap(20, 5); for (const [x, y, k] of sq) setKind(m, x, y, k); return m; };
const bow = { key: 'atk:b', label: 'Shortbow attack', ranged: true, reach: 5, range: 80, bonus: 5, damageKey: 'dmg:b' };
const world = (m = map()) => ({ dm: 'dm', map: m, mode: { diag: '555' }, cards: { s: { seat: true, card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 } } }, u: { seat: true, card: { cid: 'b', name: 'Rook', hp: { cur: 9, max: 9 } } } },
  pos: { 'c:a': at(1), 'c:b': at(4), 'm:Goblin 1': at(8) }, enc: { phase: 'combat', order: ['c:a', 'm:Goblin 1'], turn: 0, round: 1, acts: {}, down: {} } });
const host = total => ({ bag: { characters: [{ id: 'a', name: 'Vex', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'Goblin 1', ac: 15, hp: { cur: 30, max: 30 } }] } }, save() {}, attacksOf: () => [bow], handsOf: () => [], monsterInfo: () => null, rollAttack: (c, k) => ({ ok: true, total: k === 'atk:b' ? total : 4 }) });

test('@quick a creature in the line gives half cover, a cover square its own kind, the best one counts and not the sum', () => {
  const ally = { ...at(4), name: 'Rook' };
  expect(coverOf(map(), at(1), at(8))).toEqual({ ac: 0, by: '' });
  expect(coverOf(map(), at(1), at(8), [ally])).toEqual({ ac: 2, by: 'half cover from Rook' });
  expect(coverOf(map(), at(1), at(8), [at(4, 0)]).ac).toBe(0);
  expect(coverOf(map([6, 2, 'h']), at(1), at(8), [ally]).ac).toBe(2);
  expect(coverOf(map([6, 2, 't']), at(1), at(8), [ally])).toEqual({ ac: 5, by: 'three-quarters cover' });
});
test('@quick standing in a cover square helps against a shot, not against someone next to you; a big target seen past the ally has none', () => {
  expect(coverOf(map([8, 2, 'h']), at(1), at(8)).ac).toBe(2); expect(coverOf(map([8, 2, 'h']), at(7), at(8)).ac).toBe(0);
  expect(coverOf(map(), at(1), at(8, 1, 3), [{ ...at(6), name: 'Rook' }]).ac).toBe(0);
});
test('@quick the attack row names the cover, and never the AC it adds up to', () => {
  expect(pickAttack(world(), 'c:a', host(16)).cover).toEqual({ ac: 2, by: 'half cover from Rook' });
  const g = world(); g.enc.down['c:b'] = true; expect(pickAttack(g, 'c:a', host(16)).cover.ac).toBe(0);   // someone lying on the floor hides nobody
});
test('@quick cover turns a hit into a miss, and the line says why', () => {
  const run = (g, total) => { const said = []; playTurn({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit() {} }, g, 'c:a', host(total), { say: n => said.push(n), steps: [{ t: 'attack', target: 'm:Goblin 1', attack: 'atk:b' }] }); return said.join(' '); };
  expect(run(world(), 16)).toMatch(/Goblin 1 with Shortbow, which has half cover from Rook: 16 misses/); expect(run(world(), 17)).toMatch(/hits Goblin 1/);
  const g = world(); g.pos['c:b'] = at(4, 0); expect(run(g, 16)).toMatch(/hits Goblin 1/);
});
