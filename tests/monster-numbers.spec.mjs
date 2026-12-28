// MD-148: what the sweep of the stat blocks found wrong: trained saves, conditions a monster ignores, the speed of fliers, Multiattacks, monsters without an attack.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { BESTIARY } from '../src/rulesets/pf2/bestiary.js';
import { TEXT } from '../src/monster-text.js';
import { normalizePack } from '../src/packs.js';
import { monsterInfo, saveModOf } from '../src/hooks.js';
import { savedAs, areaFor } from '../src/table/burst.js';
import { playTurn, meOf, baseName } from '../src/table/botrun.js';
import { bestCast } from '../src/table/castplan.js';

const mon = n => P.monsters.find(m => m.name === n), info = n => monsterInfo(mon(n)), two = n => monsterInfo(BESTIARY.find(m => m.name === n));
let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** `foe`, whose turn it is, and Vex, `gap` squares away on a map 30 long. */
function table(foe, gap = 1, rules = '') {
  let g = { ...game.init(), dm: 'dm' }; if (rules) g = red(g, 'g/rules', { id: rules }); g = red(g, 'g/map', { enc: encode(makeMap(30, 8)), label: 'T' }); const key = `m:${foe} 1`;
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', ...(rules ? { rules } : {}), hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, 'p1'); g = red(g, 'g/place', { key, x: 1, y: 1 }); g = red(g, 'g/place', { key: 'c:a', x: 1 + gap, y: 1 });
  g = red(red(g, 'g/enc'), 'g/init', { rolls: [{ key, total: 20 }, { key: 'c:a', total: 10 }] }); const T = { g, key };
  T.pd = { bag: { characters: [], init: { rows: [{ name: `${foe} 1`, ac: 12, hp: { cur: 30, max: 30 } }] } }, save() {}, attacksOf: () => [], monsterInfo: x => rules ? two(baseName(x)) : info(baseName(x)) };
  T.t = { view: () => ({ me: 'dm', host: 'dm', game: T.g }), emit() {}, submit: (k, d) => { const was = T.g; T.g = red(T.g, k, d); return T.g !== was; } }; return T;
}

test('@quick MD-148: every trained save of the book is the one that is rolled, an untrained one is the ability', () => {
  let seen = 0; for (const m of P.monsters) for (const [, a, v] of (TEXT[m.name].saves || '').matchAll(/(\w{3}) \+(\d+)/g)) { expect(saveModOf(m, a.toLowerCase()), `${m.name} ${a}`).toBe(+v); seen++; }
  expect(seen).toBeGreaterThan(300); expect(saveModOf(info('Lich'), 'con')).toBe(10); expect(saveModOf(info('Lich'), 'str')).toBe(0);
  const r = normalizePack({ ...P, monsters: [{ ...mon('Lich'), saves: { con: 10, luck: 3, wis: 'x' }, ignores: ['Charmed', 5] }] }).pack.monsters[0]; expect(r.saves).toEqual({ con: 10 }); expect(r.ignores).toContain('charmed');
});
test('@quick MD-148: fliers fly, what has no legs swims, a Shrieker stays; a bot crosses the map on its wings', () => {
  expect(['Bat', 'Giant Eagle', 'Ghost', 'Wolf', 'Sea Horse', 'Shrieker', 'Goblin'].map(x => info(x).pace)).toEqual([30, 80, 40, 40, 20, 0, 30]); expect(two('Eagle').pace).toBe(60);
  const T = table('Bat', 7); expect(meOf(T.g, T.key, T.pd).speed).toBe(30); playTurn(T.t, T.g, T.key, T.pd, { rng: () => .5, say() {} }); expect(T.g.pos[T.key].x).toBeGreaterThanOrEqual(6);
});
test('@quick MD-148: a Shrieker beside a hero neither strikes nor moves, and its turn ends', () => {
  const T = table('Shrieker'); expect(meOf(T.g, T.key, T.pd).attacks).toEqual([]); playTurn(T.t, T.g, T.key, T.pd, { rng: () => .99, say() {} });
  expect(T.g.pos[T.key]).toMatchObject({ x: 1, y: 1 }); expect((T.g.events || []).some(e => ['hit', 'miss', 'crit'].includes(e.k))).toBe(false); expect(T.g.enc.turn).toBe(1);
});
test('@quick MD-148: the lycanthropes and the vampire strike twice, with names of their own attacks; the rug has its Smother', () => {
  for (const x of ['Vampire', 'Wereboar', 'Wererat', 'Weretiger', 'Werewolf']) { const m = info(x), names = m.attacks.map(a => a.name); for (const w of m.multi) { expect(w).toHaveLength(2); for (const s of w.flatMap(y => y.split('|'))) expect(names).toContain(s); } }
  expect(info('Rug of Smothering').attacks[0]).toMatchObject({ name: 'Smother', toHit: 5, damage: '2d6+3' });
});
test('@quick MD-148: a condition the monster ignores does not take after a failed save, others do; the harm is the same', () => {
  const lay = (foe, extra) => { const T = table(foe); T.t.submit('g/tpl', { ...areaFor(T.g.pos[T.key], { r: 0 }), by: 'c:a', spell: 'Venom', save: 'con', dc: 15, on: T.key, ...extra }); const x = T.g.tpl.at(-1), m = info(foe);
    T.t.submit('g/tplsave', { id: x.id, key: T.key, ...savedAs(T.g, { ok: true, total: 3, die: 3, pass: false, ...(m.ignores ? { ignores: m.ignores } : {}) }, 15, x) }); return T; };
  const conds = T => Object.keys(((T.g.enc.stance || {})[T.key] || {}).conds || {}), told = T => T.g.events.map(e => e.w || '').join('|');
  { const T = lay('Goblin', { cond: 'poisoned' }); expect(conds(T)).toEqual(['poisoned']); } { const T = lay('Skeleton', { cond: 'poisoned' }); expect(conds(T)).toEqual([]); expect(told(T)).toContain('cannot be poisoned'); expect(T.g.tpl.at(-1).saves[T.key]).toBe(false); }
  expect(savedAs(table('Goblin').g, { total: 3, die: 3, ignores: ['poisoned'] }, 15, { cond: 'blinded' }).spared).toBeUndefined();
});
test('@quick MD-148: second edition, what has no mind feels no fear and takes no mental harm; a bot does not waste Fear on it twice', () => {
  for (const x of ['Zombie Brute', 'Skeleton Guard', 'Animated Armor']) { const m = BESTIARY.find(y => y.name === x); expect(m.immune).toContain('mental'); expect(m.ignores).toContain('frightened'); } expect(BESTIARY.find(y => y.name === 'Wight').ignores || []).not.toContain('frightened');
  const T = table('Orc Scrapper', 3, 'pf2'), fear = [{ id: 'f', name: 'Fear', kind: 'save', leaves: 'frightened', save: 'wis', dc: 17, level: 1, acts: 2, range: 30, slots: [1], many: 1 }], look = immune => bestCast(T.g, 'c:a', fear, { acts: 3, hp: { [T.key]: 1 }, tough: () => true, immune });
  for (const [i, c] of ['d', 'e'].entries()) { T.t.submit('g/seat', { bot: true, card: { cid: c, name: c, rules: 'pf2', cls: 'Fighter', level: 1, hp: { cur: 9, max: 9 }, ac: 15, speed: 25, conds: [] } }); T.t.submit('g/place', { key: 'c:' + c, x: 6, y: 1 + i }); }
  const first = look(() => false); expect(first && first.on).toEqual([T.key]); expect(look((k, t) => t === 'frightened')).toBeFalsy();
});
