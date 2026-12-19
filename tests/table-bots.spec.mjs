// PD-342 E5: lite bot brains and a seeded end-to-end encounter through the real reducer. Pure model.
import { test, expect } from '@playwright/test';
import { makeMap, setKind, encode } from '../src/map/grid.js';
import { plan } from '../src/table/bots.js';
import { play } from '../src/table/harness.js';

const room = () => { const m = makeMap(14, 8); for (let y = 0; y < 8; y++) setKind(m, 7, y, 'd'); return m; };
const atk = { key: 'sword', reach: 5, bonus: 5, dmg: 5 };
const party = [
  { cid: 'f', name: 'Fighter', x: 1, y: 2, hp: 30, ac: 16, speed: 30, role: 'melee', attacks: [atk], init: 1 },
  { cid: 'r', name: 'Ranger', x: 1, y: 4, hp: 22, ac: 14, speed: 30, role: 'ranged', attacks: [{ key: 'bow', reach: 5, range: 80, ranged: true, bonus: 5, dmg: 4 }], init: 3 },
  { cid: 'c', name: 'Cleric', x: 1, y: 5, hp: 24, ac: 15, speed: 30, role: 'support', attacks: [{ ...atk, key: 'mace', dmg: 3 }], heal: { key: 'cure', range: 5 }, init: 0 }];
const gob = (n, x, y) => ({ name: n, x, y, hp: 7, ac: 13, speed: 30, attacks: [{ key: 'scim', reach: 5, bonus: 4, dmg: 3 }] });
const g0 = extra => ({ map: room(), mode: { diag: '555', move: 'turn' }, pos: { 'c:f': { x: 1, y: 2, sz: 1 }, 'm:G1': { x: 10, y: 2, sz: 1 }, ...extra }, enc: { down: {} } });
const me = (o) => ({ key: 'c:f', hp: 30, maxHp: 30, speed: 30, role: 'melee', attacks: [atk], ...o });
const types = s => s.map(x => x.t);

test('@quick melee runs at the foe, dashing when a walk will not arrive, then strikes', () => {
  const g = g0({}); g.pos['m:G1'].x = 12;
  const s = plan(g, me());
  expect(types(s)).toEqual(['dash', 'move', 'attack', 'endturn']);
  expect(s[2].target).toBe('m:G1');
});
test('@quick a ranged bot in melee disengages and steps back before shooting', () => {
  const g = g0({}); g.pos['c:f'] = { x: 9, y: 2, sz: 1 };
  const s = plan(g, me({ role: 'ranged', attacks: [{ key: 'bow', reach: 5, range: 80, ranged: true }] }));
  expect(types(s)).toEqual(['disengage', 'move', 'attack', 'endturn']);
});
test('@quick a badly hurt bot breaks away instead of attacking', () => {
  const g = g0({}); g.pos['c:f'] = { x: 9, y: 2, sz: 1 };
  const s = plan(g, me({ hp: 3 }));
  expect(types(s)).toEqual(['disengage', 'move', 'endturn']);
});
test('@quick a support bot heals a wounded ally rather than attacking', () => {
  const g = g0({ 'c:r': { x: 2, y: 2, sz: 1 } }); g.pos['c:f'] = { x: 3, y: 2, sz: 1 }; g.pos['m:G1'].x = 12;
  const s = plan(g, me({ role: 'support', heal: { key: 'cure', range: 5 } }), { hp: { 'c:r': 0.3 } });
  expect(types(s)).toEqual(['heal', 'endturn']); expect(s[0].target).toBe('c:r');
});
test('seeded: three bots beat three goblins end to end, deterministically', () => {
  const setup = { map: encode(room()), party, monsters: [gob('G1', 11, 2), gob('G2', 11, 4), gob('G3', 12, 3)], seed: 7 };
  const a = play(setup), b = play(setup);
  expect(a.ok, a.log.slice(-6).join('\n')).toBe(true);
  expect(a.log).toEqual(b.log);
});
