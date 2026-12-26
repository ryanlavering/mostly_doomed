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

/* MD-112 (owner, 2026-12-26): "I don't see bots preferring cover as often as I'd expect." */
import { plan } from '../src/table/bots.js';
const bowman = { key: 'c:a', hp: 20, maxHp: 20, speed: 30, role: 'ranged', attacks: [{ key: 'bow', reach: 5, range: 80, ranged: true }] };
const field = (sq, foes, h = 9) => { const m = makeMap(24, h); for (const [x, y, k] of sq) setKind(m, x, y, k); return { map: m, mode: { diag: '555' }, cards: {}, pos: { 'c:a': at(2, 4), ...Object.fromEntries(foes.map(([x, y], i) => [`m:G${i + 1}`, at(x, y)])) }, enc: { phase: 'combat', down: {}, round: 1 } }; };
const end = (g, me = bowman, opts) => { const s = plan(g, me, opts), m = s.find(x => x.t === 'move'); return { at: m ? [m.path.at(-1).x, m.path.at(-1).y] : null, kinds: s.map(x => x.t).join(' '), hit: (s.find(x => x.t === 'attack') || {}).target }; };
test('@quick MD-112: an archer steps into cover before it shoots, the better cover first, and stays where it is well off', () => {
  expect(end(field([[3, 6, 'h']], [[14, 4]]))).toEqual({ at: [3, 6], kinds: 'move attack endturn', hit: 'm:G1' });
  expect(end(field([[3, 6, 'h'], [2, 1, 't']], [[14, 4]])).at).toEqual([2, 1]);
  expect(end(field([[2, 4, 't'], [3, 6, 't']], [[14, 4]]))).toEqual({ at: null, kinds: 'attack endturn', hit: 'm:G1' }); expect(end(field([], [[14, 4]])).kinds, 'no cover: it stands and shoots').toBe('attack endturn');
  const m = { ...bowman, key: 'm:G9' }, g = field([[14, 6, 't']], []); g.pos = { 'c:a': at(2, 4), 'm:G9': at(14, 4) }; expect(end(g, m).at, 'monsters that shoot know it too').toEqual([14, 6]);
});
test('@quick MD-112: not for cover that is too far, out of sight of every foe, next to a foe or nearer to them; and swords go in as before', () => {
  expect(end(field([[2, 4, 'o'], [12, 0, 't']], [[14, 4]])).at).toBe(null);
  const wall = Array.from({ length: 9 }, (_, y) => [5, y, 's']).filter(([, y]) => y !== 4); expect(end(field([...wall, [4, 1, 't']], [[14, 4]])).at, 'no shot from there').toBe(null);
  expect(end(field([[7, 4, 't']], [[8, 4]])).at).toBe(null); expect(end(field([[5, 4, 't']], [[8, 4]])).at).toBe(null);
  expect(end(field([[2, 2, 't']], [[3, 5]])).at, 'a foe at its side: it steps back as before').not.toEqual([2, 2]);
  const sword = { ...bowman, role: 'melee', attacks: [{ key: 'sword', reach: 5 }] }; expect(end(field([[3, 6, 't']], [[6, 4]]), sword)).toMatchObject({ at: [5, expect.any(Number)], kinds: 'move attack endturn' });
});
test('@quick MD-112: too far off to shoot, it walks to where it can, into cover when there is some; the foe it was told to go for stays the target', () => {
  const short = { ...bowman, attacks: [{ key: 'bow', reach: 5, range: 40, ranged: true }] }; expect(end(field([[7, 2, 't']], [[14, 4]]), short)).toEqual({ at: [7, 2], kinds: 'move attack endturn', hit: 'm:G1' }); expect(end(field([], [[14, 4]]), short)).toMatchObject({ kinds: 'move attack endturn', hit: 'm:G1' });
  expect(end(field([[3, 6, 'h']], [[10, 4], [14, 4]]), bowman, { focus: 'm:G2' })).toMatchObject({ at: [3, 6], hit: 'm:G2' });
});
test('@quick MD-112: finding the spot is quick, in a crowd too', () => {
  const g = field(Array.from({ length: 40 }, (_, i) => [(i * 7) % 24, (i * 5) % 20, i % 2 ? 'h' : 't']).filter(([x, y]) => x !== 2 || y !== 4), Array.from({ length: 10 }, (_, i) => [14 + i % 5 * 2, 2 + i % 4 * 2]), 20); const from = performance.now(); for (let i = 0; i < 5; i++) plan(g, bowman); const ms = (performance.now() - from) / 5; console.log(`post: ${ms.toFixed(1)} ms a turn`); expect(ms).toBeLessThan(250);
});

/* MD-113: cover helps on Dexterity saves as well (SRD) */
import { saveCover } from '../src/table/stance.js';
import { rollSaveFor, coverWords } from '../src/table/castrun.js';
test('@quick MD-113: cover adds to a Dexterity save against an area, counted from where the area starts', async () => {
  const g = field([[10, 4, 'h'], [6, 2, 't']], [[10, 4], [6, 2], [12, 6]]); g.tpl = []; const ball = { id: 'b', shape: 'sphere', x: 8, y: 6, dir: 0, size: 20, save: 'dex', dc: 15, spell: 'Fireball', by: 'c:a' }, of = x => ['m:G1', 'm:G2', 'm:G3'].map(k => saveCover(g, x, k));
  expect(of(ball)).toEqual([2, 5, 0]); expect(of({ ...ball, save: 'con' })).toEqual([0, 0, 0]); expect(of({ ...ball, on: 'm:G1' }), 'aimed at one').toEqual([0, 0, 0]); expect(coverWords(g, ball, 'm:G1')).toBe(', +2 for cover'); expect(coverWords(g, ball, 'm:G3')).toBe('');
  expect(saveCover(g, { ...ball, x: 10, y: 4 }, 'm:G1'), 'it goes off next to them').toBe(0); expect(saveCover(g, { ...ball, shape: 'cone', x: 3, y: 4, size: 60 }, 'm:G1'), 'a cone, from who breathes it').toBe(2);
  expect(saveCover({ ...g, map: null }, ball, 'm:G1')).toBe(0); expect(saveCover(g, { ...ball, x: 0, y: 0 }, 'm:G3'), 'from the corner of the map').toBe(0);
  const pd = { rollSave: async () => ({ ok: true, total: 13, pass: false }) }, roll = (x, k) => rollSaveFor(g, pd, x, k).then(r => [r.total, r.pass]);
  expect(await roll(ball, 'm:G1')).toEqual([15, true]); expect(await roll(ball, 'm:G3')).toEqual([13, false]); expect(await roll({ ...ball, save: 'con' }, 'm:G2')).toEqual([13, false]);
});
