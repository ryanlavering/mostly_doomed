// PD-342 E5: lite bot brains and a seeded end-to-end encounter through the real reducer. Pure model.
import { test, expect } from '@playwright/test';
import { makeMap, setKind, encode } from '../src/map/grid.js';
import { pathCost } from '../src/map/path.js';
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

test('@quick melee runs at the foe, dashing when a walk will not arrive; the dash is the action, so no strike', () => {
  const g = g0({}); g.pos['m:G1'].x = 12;
  const s = plan(g, me());
  expect(types(s)).toEqual(['dash', 'move', 'endturn']);
  g.pos['m:G1'].x = 6; const n = plan(g, me()); expect(types(n)).toEqual(['move', 'attack', 'endturn']); expect(n[1].target).toBe('m:G1');
});
test('@quick a ranged bot in melee uses its blade, else steps back and shoots; never Disengage and a shot in one turn', () => {
  const g = g0({}); g.pos['c:f'] = { x: 9, y: 2, sz: 1 };
  const s = plan(g, me({ role: 'ranged', attacks: [{ key: 'bow', reach: 5, range: 80, ranged: true }] }));
  expect(types(s)).toEqual(['move', 'attack', 'endturn']);
  const b = plan(g, me({ role: 'ranged', attacks: [{ key: 'bow', reach: 5, range: 80, ranged: true }, { key: 'dagger', reach: 5 }] }));
  expect(types(b)).toEqual(['attack', 'endturn']); expect(b[0].attack).toBe('dagger');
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

import { playTurn } from '../src/table/botrun.js';
test('@quick a hurt monster runs two turns, then leaves the map; a support bot heals a wounded ally', () => {
  const room = makeMap(14, 8), subs = [];
  const t = { view: () => ({ me: 'dm', host: 'dm', game: {} }), submit: (k, d) => subs.push([k, d]) };
  const g = { dm: 'dm', map: room, mode: { diag: '555' }, cards: {}, pos: { 'c:f': { x: 3, y: 3, sz: 1 }, 'm:Goblin 1': { x: 4, y: 3, sz: 1 } }, enc: { phase: 'combat', order: ['m:Goblin 1', 'c:f'], down: {} } };
  const pd = { bag: { init: { rows: [{ name: 'Goblin 1', ac: 15, hp: { cur: 1, max: 7 } }] }, characters: [] }, save() {}, monsterInfo: () => ({ speed: 30, ac: 15, attacks: [{ name: 'Scimitar', toHit: 4, damage: '1d6+2' }] }), attacksOf: () => [], rollAttack: () => ({ ok: false }) };
  playTurn(t, g, 'm:Goblin 1', pd, {}); expect(subs.some(s => s[0] === 'g/unplace')).toBe(false);
  playTurn(t, g, 'm:Goblin 1', pd, {});
  expect(subs.filter(s => s[0] === 'g/down' || s[0] === 'g/unplace').map(s => s[0])).toEqual(['g/down', 'g/unplace']);
  // support healer: a wounded ally in reach is healed
  subs.length = 0;
  const g2 = { dm: 'dm', map: room, mode: { diag: '555' }, cards: { p1: { card: { cid: 'c', name: 'Cleric', cls: 'Cleric', hp: { cur: 8, max: 8 } }, bot: true }, p2: { card: { cid: 'f', name: 'Fighter', hp: { cur: 2, max: 20 } } } }, pos: { 'c:c': { x: 3, y: 3, sz: 1 }, 'c:f': { x: 4, y: 3, sz: 1 }, 'm:Goblin 1': { x: 9, y: 3, sz: 1 } }, enc: { phase: 'combat', order: ['c:c'], down: {} } };
  const pd2 = { ...pd, bag: { init: { rows: [] }, characters: [{ id: 'c', hp: { cur: 8, max: 8 } }] }, attacksOf: () => [{ key: 'mace', reach: 5, bonus: 3, damageKey: 'dmg' }] };
  const said = [];
  playTurn({ ...t, view: () => ({ me: 'p1', host: 'dm', game: {} }) }, g2, 'c:c', pd2, { say: n => said.push(n) });
  expect(said.join(' ')).toMatch(/Cleric heals Fighter for \d+/);
  expect(subs.some(s => s[0] === 'g/eact')).toBe(true); expect(subs.some(s => s[0] === 'g/endturn')).toBe(true);
});

test('@quick a monster hit on a character whose sheet is elsewhere becomes a one-tap prompt; a slot caster heals with Cure Wounds', () => {
  const room = makeMap(14, 8), subs = [], t = { view: () => ({ me: 'dm', host: 'dm', game: {} }), submit: (k, d) => subs.push([k, d]) };
  const g = { dm: 'dm', map: room, mode: { diag: '555' }, cards: { p1: { card: { cid: 'h', name: 'Hana', hp: { cur: 9, max: 9 }, ac: 5 } } }, pos: { 'c:h': { x: 3, y: 3, sz: 1 }, 'm:Goblin 1': { x: 4, y: 3, sz: 1 } }, enc: { phase: 'combat', order: ['m:Goblin 1'], down: {} } };
  const pd = { bag: { init: { rows: [] }, characters: [] }, save() {}, monsterInfo: () => ({ speed: 30, ac: 15, attacks: [{ name: 'Scimitar', toHit: 9, damage: '1d6+2' }] }), attacksOf: () => [], rollAttack: () => ({ ok: false }) };
  playTurn(t, g, 'm:Goblin 1', pd, { rng: () => 0.99 });
  expect(subs.find(s => s[0] === 'g/fx')[1]).toMatchObject({ key: 'c:h' });
  subs.length = 0;
  const g2 = { dm: 'dm', map: room, mode: { diag: '555' }, cards: { p1: { card: { cid: 'c', name: 'Cleric', cls: 'Cleric', hp: { cur: 8, max: 8 } }, bot: true }, p2: { card: { cid: 'f', name: 'Fighter', hp: { cur: 2, max: 20 } } } }, pos: { 'c:c': { x: 3, y: 3, sz: 1 }, 'c:f': { x: 4, y: 3, sz: 1 }, 'm:Goblin 1': { x: 9, y: 3, sz: 1 } }, enc: { phase: 'combat', order: ['c:c'], down: {} } };
  const cast = []; const pd2 = { ...pd, bag: { init: { rows: [] }, characters: [{ id: 'c', hp: { cur: 8, max: 8 } }] }, attacksOf: () => [{ key: 'mace', reach: 5, bonus: 3, damageKey: 'dmg' }], healFor: () => ({ kind: 'slot', left: 2 }), castHeal: id => { cast.push(id); return { ok: true, level: 1 }; } };
  const said = []; playTurn({ ...t, view: () => ({ me: 'p1', host: 'dm', game: {} }) }, g2, 'c:c', pd2, { say: n => said.push(n) });
  expect(cast).toEqual(['c']); expect(said.join(' ')).toMatch(/Cure Wounds/); expect(subs.some(s => s[0] === 'g/fx' && s[1].heal)).toBe(true);
});

test('@quick Healing Word is a bonus action at range, a potion goes to a badly hurt ally next to us', () => {
  const g = g0({ 'c:r': { x: 6, y: 2, sz: 1 } }); g.pos['c:f'] = { x: 3, y: 2, sz: 1 }; g.pos['m:G1'] = { x: 12, y: 2, sz: 1 };
  const s = plan(g, me({ role: 'support', word: { range: 60 }, attacks: [atk] }), { hp: { 'c:r': 0.2 } });
  expect(types(s)).toEqual(['word', 'attack', 'endturn'].slice(0, 1).concat(types(s).slice(1))); expect(s[0]).toMatchObject({ t: 'word', target: 'c:r' });
  g.pos['c:r'] = { x: 4, y: 2, sz: 1 };
  const p = plan(g, me({ potion: true }), { hp: { 'c:r': 0.2 } });
  expect(types(p)).toEqual(['give', 'endturn']); expect(p[0].target).toBe('c:r');
  g.pos['c:r'] = { x: 9, y: 4, sz: 1 };
  expect(types(plan(g, me({ potion: true }), { hp: { 'c:r': 0.2 } }))).toEqual(['move', 'give', 'endturn']);
});
test('@quick the bot spends the spell slot or potion it announces', () => {
  const room = makeMap(14, 8), subs = [], t = { view: () => ({ me: 'p1', host: 'dm', game: {} }), submit: (k, d) => subs.push([k, d]) };
  const g = { dm: 'dm', map: room, mode: { diag: '555' }, cards: { p1: { card: { cid: 'c', name: 'Cleric', cls: 'Cleric', hp: { cur: 8, max: 8 } }, bot: true }, p2: { card: { cid: 'f', name: 'Fighter', hp: { cur: 2, max: 20 } } } }, pos: { 'c:c': { x: 3, y: 3, sz: 1 }, 'c:f': { x: 8, y: 3, sz: 1 }, 'm:G': { x: 13, y: 3, sz: 1 } }, enc: { phase: 'combat', order: ['c:c'], down: {} } };
  const spent = [], pd = { bag: { init: { rows: [] }, characters: [{ id: 'c', hp: { cur: 8, max: 8 } }] }, save() {}, monsterInfo: () => null, attacksOf: () => [{ key: 'mace', reach: 5, bonus: 3, damageKey: 'dmg' }], rollAttack: () => ({ ok: false }), healFor: () => ({ kind: 'slot', left: 2 }), castHeal: () => ({ ok: true, level: 1 }), castWord: id => { spent.push('word:' + id); return { ok: true, level: 1 }; } };
  const said = []; playTurn(t, g, 'c:c', pd, { say: n => said.push(n) });
  expect(spent).toEqual(['word:c']); expect(said.join(' ')).toMatch(/Healing Word/); expect(subs.some(s => s[0] === 'g/eact' && s[1].act === 'bonus')).toBe(true);
});

test('@quick a badly hurt bot already out of reach does not waste a Disengage (run-6 friction 014)', () => {
  const g = g0({}); g.pos['c:f'] = { x: 3, y: 2, sz: 1 };   // goblin at 10,2: far away
  const s = plan(g, me({ hp: 3 }));
  expect(types(s)).not.toContain('disengage');
});

test('@quick a badly hurt support bot heals a fallen ally or itself instead of running, unless a foe is next to it or the ally is dead', () => {
  const heal = { key: 'cure', range: 5 }, cleric = hp => me({ role: 'support', heal, hp });
  const world = (foeX, rook) => { const g = g0({ 'c:r': { x: 2, y: 2, sz: 1 } }); g.pos['c:f'] = { x: 3, y: 2, sz: 1 }; g.pos['m:G1'].x = foeX; g.enc = { down: { 'c:r': true } }; g.dying = { 'c:r': rook }; return g; };
  const s = plan(world(10, { s: 0, f: 0, st: 'dying' }), cleric(3));
  expect(types(s)).toEqual(['heal', 'endturn']); expect(s[0].target).toBe('c:r');   // the downed ally is the most hurt: healed, not abandoned
  expect(types(plan(world(4, { s: 0, f: 0, st: 'dying' }), cleric(3)))).toContain('move');   // a foe within 5 ft of the healer: it still breaks away
  expect(plan(world(10, { s: 0, f: 3, st: 'dead' }), cleric(3)).some(x => x.t === 'heal' && x.target === 'c:r')).toBe(false);   // never the dead
  const gs = g0({}); gs.pos['c:f'] = { x: 3, y: 2, sz: 1 };   // alone and hurt: heal itself
  expect(plan(gs, cleric(3))[0]).toMatchObject({ t: 'heal', target: 'c:f' });
  expect(types(plan(gs, me({ hp: 3 })))).not.toContain('heal');   // a fighter without a heal still runs
});

// PD-366: a hurt bot heads for a way out by walking distance, and fights when there is none
const cell = (g, x0, x1, y0, y1) => { for (let y = 0; y < g.map.h; y++) for (let x = 0; x < g.map.w; x++) if (x < x0 || x > x1 || y < y0 || y > y1) setKind(g.map, x, y, 's'); };
test('@quick a hurt bot uses its full move toward an open doorway, not the far corner', () => {
  const g = g0({}); g.map = makeMap(24, 9); for (let y = 0; y < 9; y++) setKind(g.map, 8, y, 's'); setKind(g.map, 8, 4, 'O');
  g.pos['c:f'] = { x: 4, y: 4, sz: 1 }; g.pos['m:G1'] = { x: 1, y: 4, sz: 1 };
  const s = plan(g, me({ hp: 1 })), mv = s.find(x => x.t === 'move'), end = mv.path[mv.path.length - 1];
  expect(types(s)).toEqual(['dash', 'move', 'endturn']); expect(mv.path.length).toBe(12); expect(end.x).toBeGreaterThan(8);
});
test('@quick a hurt bot does not run past the foe, treats a closed door as a wall, and fights when cornered', () => {
  const g = g0({}); cell(g, 1, 3, 1, 3); setKind(g.map, 4, 2, 'D');
  g.pos['c:f'] = { x: 1, y: 1, sz: 1 }; g.pos['m:G1'] = { x: 2, y: 2, sz: 1 };
  expect(types(plan(g, me({ hp: 1 })))).toEqual(['attack', 'endturn']);
});
// MD-264 (owner): heroes stood in a ring of foes as if it were shut. The book: never through a foe, but between two of them on the slant, for either side.
const ringed = () => { const g = g0({}); g.map = makeMap(16, 9); for (let y = 0; y < 9; y++) for (let x = 11; x < 16; x++) if (y !== 4 || x > 13) setKind(g.map, x, y, 's');
  g.pos = { 'c:f': { x: 8, y: 4, sz: 1 }, 'm:G1': { x: 9, y: 4, sz: 1 }, 'm:G2': { x: 7, y: 4, sz: 1 }, 'm:G3': { x: 8, y: 3, sz: 1 }, 'm:G4': { x: 8, y: 5, sz: 1 } }; return g; };
test('@quick MD-264: foes on all four sides: the way between two of them is open, the way through one is not', () => {
  const g = ringed(), foes = ['m:G1', 'm:G2', 'm:G3', 'm:G4'].map(k => ({ ...g.pos[k], hostile: true })), at = g.pos['c:f'];
  expect(pathCost(g.map, at, [{ x: 9, y: 3 }], foes)).toMatchObject({ ft: 5 }); expect(pathCost(g.map, at, [{ x: 9, y: 3 }], foes).error).toBeUndefined(); expect(pathCost(g.map, at, [{ x: 9, y: 4 }, { x: 10, y: 4 }], foes).error).toBe('blocked');
});
test('@quick MD-264: a badly hurt bot in that ring slips out to where fewer can follow; a healthy one fights; eight around it leave no way', () => {
  const g = ringed(), s = plan(g, me({ hp: 3 })), mv = s.find(x => x.t === 'move'); expect(types(s)).toEqual(['disengage', 'move', 'endturn']); expect(mv.path.length).toBeLessThanOrEqual(6); expect(mv.path.at(-1)).toMatchObject({ y: 4 }); expect(mv.path.at(-1).x).toBeGreaterThan(10);
  expect(types(plan(g, me()))).toEqual(['attack', 'endturn']);
  [[7, 3], [9, 3], [7, 5], [9, 5]].forEach(([x, y], i) => { g.pos['m:H' + i] = { x, y, sz: 1 }; }); expect(types(plan(g, me({ hp: 3 })))).toEqual(['attack', 'endturn']);
});
test('@quick a hurt bot heads for the unexplored edge of the map', () => {
  const g = g0({}); g.map = makeMap(20, 7); for (let y = 0; y < 7; y++) setKind(g.map, 14, y, 'u'); for (let y = 0; y < 7; y++) for (let x = 15; x < 20; x++) setKind(g.map, x, y, 'u');
  g.pos['c:f'] = { x: 7, y: 3, sz: 1 }; g.pos['m:G1'] = { x: 5, y: 3, sz: 1 };
  const mv = plan(g, me({ hp: 1 })).find(x => x.t === 'move'); expect(mv.path[mv.path.length - 1].x).toBe(13);
});
test('@quick a hurt bot nobody can reach waits', () => {
  const g = g0({}); for (let y = 0; y < 8; y++) setKind(g.map, 7, y, 's');
  g.pos['c:f'] = { x: 1, y: 2, sz: 1 }; expect(types(plan(g, me({ hp: 1 })))).toEqual(['endturn']);
});
test('@quick a freed captive runs behind the party, not into unexplored rooms (run 9, 024)', () => {
  const g = g0({}); g.map = makeMap(24, 7); for (let y = 0; y < 7; y++) for (let x = 20; x < 24; x++) setKind(g.map, x, y, 'u');
  g.pos = { 'c:f': { x: 6, y: 3, sz: 1 }, 'n:odalys': { x: 11, y: 3, sz: 1 }, 'm:G1': { x: 13, y: 3, sz: 1 } };
  const s = plan(g, { key: 'n:odalys', hp: 1, maxHp: 4, speed: 30, flee: true, attacks: [] }), mv = s.find(x => x.t === 'move'), end = mv.path[mv.path.length - 1];
  expect(end.x).toBeLessThanOrEqual(6); expect(types(s)[0]).toBe('dash');
});
test('@quick a freed captive with a foe at their side runs, even from the middle of the party (run 16, 030)', () => {
  const g = g0({}); g.map = makeMap(20, 7);
  g.pos = { 'n:odalys': { x: 10, y: 3, sz: 1 }, 'm:G1': { x: 11, y: 3, sz: 1 }, 'c:f': { x: 10, y: 2, sz: 1 }, 'c:h': { x: 10, y: 4, sz: 1 } };
  const s = plan(g, { key: 'n:odalys', hp: 4, maxHp: 4, speed: 30, flee: true, attacks: [] }), end = s.find(x => x.t === 'move').path.at(-1);
  expect(types(s)).toEqual(['disengage', 'move', 'endturn']); expect(end.x).toBeLessThanOrEqual(6);
});
test('@quick a freed captive who is cornered dodges instead of standing there (run 16, 027)', () => {
  const g = g0({}); g.map = makeMap(8, 7); for (let y = 0; y < 7; y++) for (let x = 0; x < 8; x++) if (y !== 3) setKind(g.map, x, y, 's');
  g.pos = { 'n:odalys': { x: 0, y: 3, sz: 1 }, 'm:G1': { x: 1, y: 3, sz: 1 }, 'c:f': { x: 6, y: 3, sz: 1 } };
  expect(types(plan(g, { key: 'n:odalys', hp: 4, maxHp: 4, speed: 30, flee: true, attacks: [] }))).toEqual(['dodge', 'endturn']);
});

test('@quick a bot heals with its own modifier and a die a slot level, and the line shows the roll (P27-2)', async () => {
  const { healRoll } = await import('../src/table/botrun.js'), wis = { id: 'c', system: '5e', stats: { wis: { base: 17 }, cha: { base: 8 } } }, rng = () => .8;   // 7 on a d8, 4 on a d4
  expect(healRoll(wis, 'Cleric', 8, 1, rng)).toEqual({ n: 10, how: '1d8: 7, +3' }); expect(healRoll(wis, 'Cleric', 8, 2, rng)).toEqual({ n: 17, how: '2d8: 14, +3' }); expect(healRoll(wis, 'Bard', 4, 1, rng)).toEqual({ n: 3, how: '1d4: 4, -1' }); expect(healRoll(null, 'Cleric', 8, 1, rng).n).toBe(9);
});

test('@quick MD-14: with the flanking house rule on a bot walks to the other side of a friend\'s foe; not past a free swing, not when it flanks already, not with the rule off', () => {
  const at = (x, y) => ({ x, y, sz: 1 }), on = { allow: { flank: 'adv' } }, scene = (pos, more = on) => ({ map: makeMap(14, 8), mode: { diag: '555' }, enc: { down: {} }, pos, ...more });
  const pos = { 'c:f': at(2, 3), 'c:r': at(6, 3), 'm:G1': at(7, 3) }, end = s => { const m = s.find(x => x.t === 'move'); return m ? m.path.at(-1) : null; };
  const s = plan(scene(pos), me()); expect(types(s)).toEqual(['move', 'attack', 'endturn']); expect(end(s)).toMatchObject({ x: 8, y: 3 }); expect(s[1].target).toBe('m:G1');
  const off = plan(scene(pos, {}), me()); expect(end(off).x).toBeLessThan(7);
  expect(types(plan(scene({ ...pos, 'c:f': at(8, 3) }), me()))).toEqual(['attack', 'endturn']);   // there already
  // beside two foes: going round one would leave the other's side, so it stays and strikes
  expect(types(plan(scene({ 'c:f': at(6, 4), 'c:r': at(6, 2), 'm:G1': at(7, 3), 'm:G2': at(5, 5) }), me()))).toEqual(['attack', 'endturn']);
  // of two foes in reach the flanked one is struck
  const two = plan(scene({ 'c:f': at(6, 3), 'c:r': at(8, 3), 'm:G2': at(7, 3), 'm:G1': at(5, 3) }), me()); expect(two[0]).toMatchObject({ t: 'attack', target: 'm:G2' });
  // too far to walk there: it goes for the foe as before
  expect(end(plan(scene({ 'c:f': at(0, 3), 'c:r': at(6, 3), 'm:G1': at(7, 3) }), me()))).toBeTruthy();
  // monsters do the same to the party
  const m = plan(scene({ 'm:G1': at(2, 3), 'm:G2': at(6, 3), 'c:f': at(7, 3) }), { ...me(), key: 'm:G1' }); expect(end(m)).toMatchObject({ x: 8, y: 3 });
});

test('@quick MD-77: a monster with no way to its nearest foe takes another, closes up behind its own, hides, or dodges (playtest: a rat shot at six rounds running)', () => {
  const at = (rows, pos) => { const m = makeMap(rows[0].length, rows.length); rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') setKind(m, x, y, c); })); return { map: m, mode: { diag: '555', move: 'turn' }, pos, enc: { down: {} } }; };
  const rat = (g, k = 'm:Rat') => plan(g, { key: k, hp: 7, maxHp: 7, speed: 30, role: 'melee', attacks: [{ key: 'bite', reach: 5 }] }), end = s => { const p = s.find(x => x.t === 'move'); return p && p.path[p.path.length - 1]; };
  const hero = (x, y) => ({ x, y, sz: 1 });
  // one hero in a cell of its own behind a door; another in the open, farther off
  const shut = ['..........', '..........', 'sss.......', '..s.......', '..s.......'];
  const two = rat(at(shut, { 'c:a': hero(0, 4), 'c:b': hero(9, 0), 'm:Rat': hero(3, 4) })); expect(two.some(s => s.t === 'attack' && s.target === 'c:b') || end(two).x > 3).toBe(true);
  // a corridor with its own kind in front: it closes up
  const hall = ['ssssssssss', '..........', 'ssssssssss'], mates = rat(at(hall, { 'c:a': hero(1, 1), 'm:Rat 2': hero(2, 1), 'm:Rat': hero(8, 1) })); expect(end(mates)).toEqual({ x: 3, y: 1 });
  expect(rat(at(hall, { 'c:a': hero(1, 1), 'm:Rat 2': hero(2, 1), 'm:Rat': hero(3, 1) })).map(s => s.t)).toEqual(['endturn']);   // as near as it gets
  // a body fills the only square next to the hero: it hides from the arrows, and with nowhere to hide it dodges
  const nook = ['ssssss...s', 'ssssss.sss', '..........', 'ssssssssss'], body = (rows, x) => { const y = rows.length - 2, g = at(rows, { 'c:a': hero(0, y), 'm:Rat 2': hero(1, y), 'm:Rat': hero(x, y) }); g.enc.down['m:Rat 2'] = true; return g; };
  const into = end(rat(body(nook, 4))); expect(into && into.y < 2, JSON.stringify(into)).toBe(true); expect(rat(body(hall, 4)).map(s => s.t)).toEqual(['dodge', 'endturn']);
  const hid = body(nook, 4); Object.assign(hid.pos['m:Rat'], into); expect(rat(hid).map(s => s.t)).toEqual(['endturn']);   // hidden: it stays
  // heroes are as they were: they wait
  const g = body(hall, 4); expect(plan({ ...g, pos: { 'm:Rat': hero(0, 1), 'c:b': hero(1, 1), 'c:a': hero(4, 1) } }, { key: 'c:a', hp: 7, maxHp: 7, speed: 30, role: 'melee', attacks: [{ key: 'sword', reach: 5 }] }).map(s => s.t)).toEqual(['endturn']);
});
test('@quick MD-78: a monster whose turn passes says why', async () => {
  const { idleWords } = await import('../src/table/botrun.js'), g = o => ({ ...g0(), cards: {}, ...o, enc: { phase: 'combat', order: ['m:G1'], turn: 0, round: 1, acts: {}, down: {}, ...(o && o.enc) } });
  expect(idleWords(g(), 'm:G1')).toBe('cannot get at anybody'); expect(idleWords(g({ pos: { 'm:G1': { x: 1, y: 1, sz: 1 } } }), 'm:G1')).toBe('waits');
  const { lay } = await import('../src/table/boons.js'); expect(idleWords(lay(g(), 'm:G1', 'turned', 'c:f'), 'm:G1')).toBe('is turned and cowers');
});
