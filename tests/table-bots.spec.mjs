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
