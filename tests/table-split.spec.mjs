// MD-149: an Ochre Jelly or a Black Pudding hit by lightning or slashing becomes two: smaller, half the hit points each, one more in the fight.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { monsterInfo, damageTaken, resistancesOf } from '../src/hooks.js';
import { playTurn, tickBots, tickHits, baseName } from '../src/table/botrun.js';
import { applyHit } from '../src/table/castrun.js';
import { cuts, splitUp } from '../src/table/split.js';
import { cleanRow } from '../src/dmkit.js';
import { foeXp } from '../src/table/xppane.js';

const mon = n => P.monsters.find(m => m.name === n), J = 'm:Ochre Jelly 1', J2 = 'm:Ochre Jelly 2', J3 = 'm:Ochre Jelly 3';
/** Vex with a sword (`type`), whose turn it is, beside `foe` with `hp` on a map `w` by `h`. */
function table({ foe = 'Ochre Jelly', hp = 45, type = 'slashing', w = 14, h = 8, small = 0, sz = 2 } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { ops: [], key }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(w, h)), label: 'T' });
  red('g/card', { card: { cid: 'a', name: 'Vex', cls: 'Fighter', hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, 'p1'); red('g/place', { key: 'c:a', x: 0, y: 0 }); red('g/place', { key, x: 1, y: 0, sz });
  red('g/enc'); red('g/init', { rolls: [{ key: 'c:a', total: 20 }, { key, total: 9 }] });
  T.rows = () => T.pd.bag.init.rows; T.red = red;
  T.pd = { bag: { characters: [{ id: 'a', name: 'Vex', class: 'Fighter', hp: { cur: 30, max: 30 } }], init: { rows: [{ name: key.slice(2), ac: 8, total: 9, hp: { cur: hp, max: 45 }, ...(small ? { small } : {}) }] } }, save() {}, attacksOf: () => [{ key: 'atk:s', label: 'Sword attack', bonus: 30, reach: 5, type, damageKey: 'dmg:s' }], rollAttack: (c, k) => ({ ok: true, total: k === 'atk:s' ? 25 : 8 }),
    monsterInfo: x => monsterInfo(mon(baseName(x))), damageFor: (who, a, t, how) => damageTaken(a, t, who.monster ? resistancesOf(mon(who.monster)) : null, how || {}) };
  T.t = { meta: { roomId: 'r' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => { T.ops.push(k); return red(k, d); } };
  T.swing = () => playTurn(T.t, T.g, 'c:a', T.pd, { rng: () => .5, say: x => T.t.submit('g/elog', { text: x }), steps: [{ t: 'attack', target: key, attack: 'atk:s' }] }); return T;
}
const told = T => (T.g.events || []).filter(e => /splits/.test(e.w || '')).length;

test('@quick MD-149: a sword splits the jelly though it does no harm: two Medium ones with half the hit points, the second beside the first and in the fight', async () => {
  const T = table(); await T.swing(); expect(T.rows().map(r => [r.name, r.hp, r.small, !!r.part])).toEqual([['Ochre Jelly 1', { cur: 22, max: 22 }, 1, false], ['Ochre Jelly 2', { cur: 22, max: 22 }, 1, true]]);
  expect([T.g.pos[J], T.g.pos[J2]].map(p => p.sz)).toEqual([1, 1]); const a = T.g.pos[J], b = T.g.pos[J2]; expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBe(1); expect(told(T)).toBe(1);
  tickBots(T.t, T.g, T.pd, {}, { delay: 0, rng: () => .5 }); const late = (T.g.enc.join || []).map(j => j.key); expect(late.length ? late : T.g.enc.order, JSON.stringify([T.g.enc.join, T.g.enc.order, T.g.enc.round, T.ops])).toContain(J2);
});
test('@quick MD-149: a club does not; nor with fewer than 10 hit points, nor when Small; a Medium one splits once more', async () => {
  for (const o of [{ type: 'bludgeoning' }, { hp: 9 }, { small: 2, sz: 1 }]) { const T = table(o); await T.swing(); expect(T.rows(), JSON.stringify(o)).toHaveLength(1); expect(told(T)).toBe(0); }
  const T = table({ hp: 22, small: 1, sz: 1 }); await T.swing(); expect(T.rows().map(r => [r.hp.cur, r.small])).toEqual([[11, 2], [11, 2]]);
  expect(splitUp(T.t, J, T.pd)).toBe(false); expect(cuts('m:Gray Ooze 1', ['slashing'])).toBe(false); expect(cuts('m:Black Pudding 2', ['acid', 'lightning'])).toBe(true); expect(cuts('c:a', ['slashing'])).toBe(false);
});
test('@quick MD-149: with no square free it stays whole, at its size', () => {
  const T = table({ hp: 22, small: 1, sz: 1, w: 2, h: 1 }); expect(splitUp(T.t, J, T.pd)).toBe(false); expect(T.rows()).toHaveLength(1); expect(T.rows()[0].hp.cur).toBe(22); expect(T.g.pos[J]).toMatchObject({ x: 1, y: 0, sz: 1 });
});
test('@quick MD-149: lightning from a spell splits it, saved or not; a hit from a player\'s own phone does too', () => {
  const T = table({ foe: 'Black Pudding', hp: 85 }), x = { spell: 'Lightning Bolt', save: 'dex', dmg: '8d6', type: 'lightning', half: true, saves: { [T.key]: true }, auto: true }; applyHit(T.t, T.g, x, T.key, 28, T.pd); expect(T.rows().map(r => r.hp.cur)).toEqual([42, 42]);
  const Q = table(); expect(Q.red('g/hit', { key: 'c:a', target: J, n: 0 }, 'p1')).toBe(false); expect(Q.red('g/hit', { key: 'c:a', target: J, n: 0, cut: true }, 'p1')).toBe(true); tickHits(Q.t, Q.g, true, Q.pd); expect(Q.rows().map(r => r.hp.cur)).toEqual([22, 22]); expect(Q.g.hits).toEqual([]);
});
test('@quick MD-149: the tracker keeps what the pieces are, and a piece brings no XP of its own', () => {
  expect(cleanRow({ name: 'Ochre Jelly 2', total: 9, hp: { cur: 22, max: 22 }, small: 1, part: true })).toMatchObject({ small: 1, part: true }); expect(cleanRow({ name: 'x', total: 1, small: 'a', part: 1 })).toEqual({ name: 'x', total: 1 });
  globalThis.window = { __pd: { bag: { init: { rows: [{ name: 'Ochre Jelly 1' }, { name: 'Ochre Jelly 2', part: true }] } } } }; try { expect(foeXp(['Ochre Jelly 1', 'Ochre Jelly 2'], P.monsters).total).toBe(450); } finally { delete globalThis.window; }
});
