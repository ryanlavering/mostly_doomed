// MD-181, MD-182: what monsters do when it is not their turn: Parry, and the attacks among the legendary actions.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { TEXT } from '../src/monster-text.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { offturn } from '../src/rulesets/5e/threat.js';
import { playTurn, tickBots, meOf, baseName } from '../src/table/botrun.js';
import { parryOf, legendLeft } from '../src/table/offturn.js';
import { monsterInfo } from '../src/hooks.js';

const mon = n => P.monsters.find(m => m.name === n);
/** `foe` at (8, 4); heroes at `at`, each on a phone of their own; the order is the heroes', then the foe. */
function table(foe, at, { ac = 15 } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { key, said: [] }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(24, 10)), label: 'T' });
  at.forEach(([x, y], i) => { red('g/card', { card: { cid: 'h' + i, name: 'Hero' + i, cls: 'Fighter', hp: { cur: 90, max: 90 }, speed: 30, ac: 10, conds: [] } }, 'p' + i); red('g/place', { key: 'c:h' + i, x, y }); });
  red('g/place', { key, x: 8, y: 4 }); red('g/enc'); red('g/init', { rolls: [...at.map((_, i) => ({ key: 'c:h' + i, total: 20 - i })), { key, total: 2 }] });
  T.row = { name: key.slice(2), ac, total: 9, hp: { cur: 200, max: 200 } };
  T.pd = { bag: { characters: [], init: { rows: [T.row] } }, save() {}, monsterInfo: x => monsterInfo(mon(baseName(x))), attacksOf: () => [] };
  T.t = { meta: { roomId: 'o' + foe }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red;
  /** Hero 0 swings: the die shows `d`, `bonus` on top. */
  T.swing = async (d, bonus, more = {}) => { T.said.length = 0; const was = T.row.hp.cur, a = { key: 'x', label: 'Longsword', type: 'slashing', how: {}, reach: 5, bonus, dmg: '1d8', ...more }; await playTurn(T.t, T.g, 'c:h0', T.pd, { rng: () => (d - .5) / 20, say: x => T.said.push(x), steps: [{ t: 'attack', target: key, attack: 'x', at: a }], reaction: true }); return was - T.row.hp.cur > 0; };
  const state = {}; T.tick = (o = {}) => tickBots(T.t, T.g, T.pd, state, { autoMonsters: true, delay: 0, rng: () => .9, say: x => T.said.push(x), ...o }); return T;
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('@quick MD-181, MD-182: the list says what the stat blocks say; every attack in it is one the monster has; every rule set answers', () => {
  const names = f => Object.keys(TEXT).filter(n => f(offturn(n) || {})).sort();
  for (const [n, t] of Object.entries(TEXT)) { const p = (t.reactions || []).find(x => x[0] === 'Parry'); expect((offturn(n) || {}).parry, n).toBe(p ? +/adds (\d+) to its AC/.exec(p[1])[1] : undefined); }
  expect(names(x => x.legend)).toEqual(Object.keys(TEXT).filter(n => TEXT[n].legendary && n !== 'Solar').sort());   // the solar has no attack among them
  for (const n of names(x => x.legend)) { expect(TEXT[n].legendaryIntro).toContain(`take ${offturn(n).legend.n} legendary actions`); for (const [a, cost] of offturn(n).legend.at) { expect(mon(n).attacks.some(x => x.name.startsWith(a) && x.damage), n + ' ' + a).toBe(true); expect([1, 2]).toContain(cost); } }
  expect(offturn('constructor')).toBeNull(); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(R.threat.offturn('Goblin')).toBeNull();
});
test('@quick MD-181: a knight parries a hit that only just lands, once a round; not a clear hit, a natural 20, an arrow or what it cannot see', async () => {
  const T = table('Knight', [[7, 4]]); expect(await T.swing(10, 7)).toBe(true); expect(T.g.reacted).toEqual({});   // 17 beats 15 + 2
  expect(await T.swing(10, 6)).toBe(false); expect(T.said.join(' ')).toContain('(parried)'); expect(T.g.reacted).toEqual({ [T.key]: 1 }); expect(await T.swing(10, 6)).toBe(true);   // its reaction is spent
  const N = table('Knight', [[7, 4]]); expect(await N.swing(20, -4)).toBe(true); expect(await N.swing(10, 6, { ranged: true, range: 60 })).toBe(true); expect(N.g.reacted).toEqual({});
  N.red('g/cond', { key: N.key, name: 'blinded', on: true }); expect(parryOf(N.g, N.key, 'c:h0')).toBe(0); expect(parryOf(table('Goblin', [[7, 4]]).g, 'm:Goblin 1', 'c:h0')).toBe(0);
  const Q = table('Knight', [[7, 4]]); expect(Q.red('g/parry', { key: Q.key, by: 'c:h0' }, 'stranger')).toBe(false); expect(Q.red('g/parry', { key: Q.key, by: 'c:h0' }, 'p0')).toBe(true); expect(Q.red('g/parry', { key: Q.key, by: 'c:h0' }, 'p0')).toBe(false);
});
test('@quick MD-182: a dragon strikes with its tail at the end of the turns of others, three times until its own turn, once after each', async () => {
  const T = table('Adult Red Dragon', [[7, 4], [7, 5], [7, 3], [8, 3]]), strikes = () => T.said.filter(x => /legendary action/.test(x)).length; T.tick(); await wait(5); expect(strikes()).toBe(0);   // nobody has had a turn yet
  for (const [i, n] of [[0, 1], [1, 2], [2, 3], [3, 3]]) { T.red('g/endturn', {}); T.tick({ autoMonsters: true, delay: i === 3 ? 1e6 : 0 }); await wait(5); expect(strikes(), 'after hero ' + i).toBe(n); if (i < 3) { T.tick(); await wait(5); expect(strikes()).toBe(n); } }
  expect(T.said[0]).toMatch(/Hero0.*Tail.*legendary action/); expect(T.g.reacted).toEqual({}); expect(T.g.enc.acts).toEqual({});   // neither its reaction nor its action
  expect(legendLeft(T.g, T.key)).toBe(0); T.red('g/endturn', {}); expect(legendLeft(T.g, T.key)).toBe(3);   // its own turn is over: all three are back
});
test('@quick MD-182: nobody in reach, a stunned dragon or monsters played by hand: no strike; only the DM\'s device says so', async () => {
  for (const [what, at, prep, opts] of [['far', [[20, 4], [20, 5]], () => {}, {}], ['stunned', [[7, 4], [7, 5]], T => T.red('g/cond', { key: T.key, name: 'stunned', on: true }), {}], ['by hand', [[7, 4], [7, 5]], () => {}, { autoMonsters: false }]]) {
    const T = table('Adult Red Dragon', at); prep(T); T.tick(opts); T.red('g/endturn', {}); T.tick(opts); await wait(5); expect(T.said, what).toEqual([]); expect(T.g.enc.leg, what).toBeUndefined(); }
  const T = table('Adult Red Dragon', [[7, 4]]); expect(T.red('g/legend', { key: T.key, cost: 1 }, 'p0')).toBe(false); expect(T.red('g/legend', { key: T.key, cost: 4 })).toBe(false); expect(table('Ogre', [[7, 4]]).red('g/legend', { key: 'm:Ogre 1', cost: 1 })).toBe(false);
});
