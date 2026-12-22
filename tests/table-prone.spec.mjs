// PD-416: a character back up from 0 HP in a fight is prone: standing costs half the speed, and attacks on and by it feel it.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { edges, edgeText, stanceWords, standCost } from '../src/table/stance.js';
import { legalActions } from '../src/table/palette.js';
import { playTurn } from '../src/table/botrun.js';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Vex (p1, 1,1), Pia (p2, 1,3), Orc 1 (2,1), Orc 2 (9,1). Vex has fallen and is up again; it is Vex's turn. */
function fight({ how = 'g/revive', orcX = 2 } = {}) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(14, 6)), label: 'T' });
  for (const [cid, name, a, y] of [['a', 'Vex', 'p1', 1], ['b', 'Pia', 'p2', 3]]) { g = red(g, 'g/card', { card: { cid, name, hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, a); g = red(g, 'g/place', { key: 'c:' + cid, x: 1, y }); }
  for (const [key, x] of [['m:Orc 1', orcX], ['m:Orc 2', 9]]) g = red(g, 'g/place', { key, x, y: 1 });
  g = red(red(g, 'g/enc'), 'g/init', { rolls: ['c:a', 'c:b', 'm:Orc 1', 'm:Orc 2'].map((key, i) => ({ key, total: 20 - i })) }); g = red(g, 'g/down', { key: 'c:a' });
  while (!(g.enc.order[g.enc.turn] === 'c:a' && g.dying['c:a'].due)) g = red(g, 'g/endturn');
  return how === 'g/dsave' ? red(g, 'g/dsave', { key: 'c:a', n: 20 }) : red(g, 'g/revive', { key: 'c:a' });
}
const words = (g, a, b) => edgeText(edges(g, a, b));
const pd = { bag: { characters: [{ id: 'a', name: 'Vex', class: 'Fighter', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'Orc 1', ac: 10, hp: { cur: 40, max: 40 } }] } }, save() {}, attacksOf: () => [{ key: 'atk:s', label: 'Longsword attack', reach: 5, bonus: 5, damageKey: 'dmg:s' }], monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }) };

test('@quick awake again after 0 HP is lying down, by a healing or a natural 20, and the list says so', () => {
  for (const how of ['g/revive', 'g/dsave']) { const g = fight({ how }); expect(stanceWords(g, 'c:a')).toEqual(['prone']); expect(standCost(g, 'c:a')).toBe(15); expect(g.elog.at(-1)).toContain('lying on the ground'); }
  let free = red({ ...fight(), enc: null }, 'g/down', { key: 'c:b' }); free = red(free, 'g/revive', { key: 'c:b' }); expect(standCost(free, 'c:b')).toBe(0); expect(free.elog.at(-1)).toContain('back on their feet');   // no fight, no matter
});
test('@quick attacks on and by the prone: advantage from next to them, disadvantage from afar and for their own', () => {
  const g = fight(); expect(words(g, 'm:Orc 1', 'c:a')).toBe('advantage: Vex is prone'); expect(words(g, 'm:Orc 2', 'c:a')).toBe('disadvantage: Vex is prone, and not next to you'); expect(words(g, 'c:a', 'm:Orc 1')).toBe('disadvantage: Vex is prone');
  let on = red(g, 'g/endturn'); while (on.enc.order[on.enc.turn] !== 'c:a') on = red(on, 'g/endturn'); expect(stanceWords(on, 'c:a')).toEqual(['prone']);   // it stays until they stand
  expect(standCost(red(on, 'g/down', { key: 'c:a' }), 'c:a')).toBe(0);
});
test('@quick Stand up costs half the speed and no action; a move stands up by itself; not out of turn, not twice', () => {
  const g = fight(), up = red(g, 'g/stance', { key: 'c:a', act: 'stand' }, 'p1'); expect(up.use['c:a'].ft).toBe(15); expect((up.enc.acts['c:a'] || {}).action).toBeFalsy(); expect(stanceWords(up, 'c:a')).toEqual([]); expect(up.elog.at(-1)).toBe('Vex stands up (15 ft).');
  expect(red(up, 'g/stance', { key: 'c:a', act: 'stand' }, 'p1')).toBe(up); expect(red(g, 'g/stance', { key: 'c:a', act: 'stand' }, 'p2')).toBe(g); const later = red(g, 'g/endturn'); expect(red(later, 'g/stance', { key: 'c:a', act: 'stand' }, 'p1')).toBe(later);
  const moved = red(g, 'g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }], tell: true }, 'p1'); expect(moved.use['c:a'].ft).toBe(20); expect(moved.elog.at(-1)).toBe('Vex moves 20 ft, standing up first.'); expect(standCost(moved, 'c:a')).toBe(0);
  const forced = red(g, 'g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }], forced: true }); expect(standCost(forced, 'c:a')).toBe(15);   // pushed or carried: still down
  expect(legalActions(g, 'c:a', pd).find(a => a.id === 'stand')).toMatchObject({ group: 'free', ok: true }); expect(legalActions(up, 'c:a', pd).some(a => a.id === 'stand')).toBe(false);
});
test('@quick a bot stands up before anything else and has half its speed left', () => {
  let g = fight({ orcX: 12 }); const sent = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = red(g, k, d); } };
  playTurn(t, g, 'c:a', pd, { rng: () => 0.5 }); expect(sent[0]).toBe('g/stance'); const use = g.use['c:a']; expect(use.ft).toBeLessThanOrEqual(use.dash ? 45 : 30); expect(use.ft).toBeGreaterThan(15);
});
