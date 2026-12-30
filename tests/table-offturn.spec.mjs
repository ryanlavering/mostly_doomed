// MD-181, MD-182: what monsters do when it is not their turn: Parry, and legendary actions (MD-184: the areas among them).
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { TEXT } from '../src/monster-text.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { offturn, spells } from '../src/rulesets/5e/threat.js';
import { playTurn, tickBots, meOf, baseName } from '../src/table/botrun.js';
import { parryOf, legendLeft, legendChoices } from '../src/table/offturn.js';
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
  T.t = { meta: { roomId: 'o' + foe }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red; T.state = {};
  /** Hero 0 swings: the die shows `d`, `bonus` on top. */
  T.swing = async (d, bonus, more = {}) => { T.said.length = 0; const was = T.row.hp.cur, a = { key: 'x', label: 'Longsword', type: 'slashing', how: {}, reach: 5, bonus, dmg: '1d8', ...more }; await playTurn(T.t, T.g, 'c:h0', T.pd, { rng: () => (d - .5) / 20, say: x => T.said.push(x), steps: [{ t: 'attack', target: key, attack: 'x', at: a }], reaction: true }); return was - T.row.hp.cur > 0; };
  const state = T.state; T.tick = (o = {}) => tickBots(T.t, T.g, T.pd, state, { autoMonsters: true, delay: 0, rng: () => .9, say: x => T.said.push(x), ...o }); return T;
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('@quick MD-181, MD-182: the list says what the stat blocks say; every attack in it is one the monster has; every rule set answers', () => {
  const names = f => Object.keys(TEXT).filter(n => f(offturn(n) || {})).sort();
  for (const [n, t] of Object.entries(TEXT)) { const p = (t.reactions || []).find(x => x[0] === 'Parry'); expect((offturn(n) || {}).parry, n).toBe(p ? +/adds (\d+) to its AC/.exec(p[1])[1] : undefined); }
  expect(names(x => x.legend)).toEqual(Object.keys(TEXT).filter(n => TEXT[n].legendary).sort());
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
  const T = table('Adult Red Dragon', [[5, 4], [5, 5], [5, 3], [11, 4]]), strikes = () => T.said.filter(x => /legendary action/.test(x)).length; T.tick(); await wait(5); expect(strikes()).toBe(0);   // nobody has had a turn yet
  for (const [i, n] of [[0, 1], [1, 2], [2, 3], [3, 3]]) { T.red('g/endturn', {}); T.tick({ autoMonsters: true, delay: i === 3 ? 1e6 : 0 }); await wait(5); expect(strikes(), 'after hero ' + i).toBe(n); if (i < 3) { T.tick(); await wait(5); expect(strikes()).toBe(n); } }
  expect(T.said[0]).toMatch(/Hero0.*Tail.*legendary action/); expect(T.g.reacted).toEqual({}); expect(T.g.enc.acts).toEqual({});   // neither its reaction nor its action
  expect(legendLeft(T.g, T.key)).toBe(0); T.red('g/endturn', {}); expect(legendLeft(T.g, T.key)).toBe(3);   // its own turn is over: all three are back
});
test('@quick MD-182: nobody in reach, a stunned dragon or monsters played by hand: no strike; only the DM\'s device says so', async () => {
  for (const [what, at, prep, opts] of [['far', [[20, 4], [20, 5]], () => {}, {}], ['stunned', [[7, 4], [7, 5]], T => T.red('g/cond', { key: T.key, name: 'stunned', on: true }), {}], ['by hand', [[7, 4], [7, 5]], () => {}, { autoMonsters: false }]]) {
    const T = table('Adult Red Dragon', at); prep(T); T.tick(opts); T.red('g/endturn', {}); T.tick(opts); await wait(5); expect(T.said, what).toEqual([]); expect(T.g.enc.leg, what).toBeUndefined(); }
  const T = table('Adult Red Dragon', [[7, 4]]); expect(T.red('g/legend', { key: T.key, cost: 1 }, 'p0')).toBe(false); expect(T.red('g/legend', { key: T.key, cost: 4 })).toBe(false); expect(table('Ogre', [[7, 4]]).red('g/legend', { key: 'm:Ogre 1', cost: 1 })).toBe(false);
});
const legends = Object.keys(TEXT).filter(n => TEXT[n].legendary), uses = (T, name) => T.g.elog.filter(x => x.includes(`uses ${name} (legendary action)`)).length;
/** The turn of hero 0 is over; what follows from that. */
async function after(foe, at, prep = () => {}) { const T = table(foe, at); prep(T); T.tick(); T.red('g/endturn', {}); T.tick(); await wait(5); return T; }
test('@quick MD-184: every legendary area says what the stat block says', () => {
  const seen = []; for (const n of legends) for (const A of offturn(n).legend.areas || []) {
    const row = TEXT[n].legendary.find(x => x[0].startsWith(A.name)), text = A.name === 'Lightning Storm' ? TEXT[n].actions.find(x => x[0] === A.name)[1] : row[1], tag = n + ': ' + A.name; seen.push(tag);
    expect(row[0].includes('Costs') ? +/Costs (\d)/.exec(row[0])[1] : 1, tag).toBe(A.cost); expect(text, tag).toContain(`DC ${A.dc} ${{ dex: 'Dexterity', con: 'Constitution', wis: 'Wisdom' }[A.save]} saving throw`); expect(text, tag).toMatch(new RegExp(`\\b${A.r}[- ]f(ee|oo)t`));
    if (A.dmg && n !== 'Solar') { expect(text, tag).toContain(`(${A.dmg.replace('+', ' + ')}) ${A.type} damage`); expect(/half as much/.test(text), tag).toBe(!!A.half); }
    if (A.cond) expect(text, tag).toContain(A.cond); expect(/knocked prone/.test(text), tag).toBe(!!A.prone); expect(/non-undead/.test(text), tag).toBe(!!A.living);
  }
  expect(seen.filter(x => /Dragon: Wing Attack/.test(x)).length).toBe(20); expect(seen.length).toBe(27);
});
test('@quick MD-184: a dragon beats its wings when two are near: two points, damage and prone for whoever fails, and it is told once', async () => {
  const T = await after('Adult Red Dragon', [[7, 4], [10, 4], [20, 4]]), x = T.g.tpl[0]; expect(uses(T, 'Wing Attack')).toBe(1); expect(T.said).toEqual([]);
  expect(x).toMatchObject({ by: T.key, spell: 'Wing Attack', save: 'dex', dc: 22, dmg: '2d6+8', half: false, prone: true, auto: true, hits: ['c:h0', 'c:h1'] }); expect(legendLeft(T.g, T.key)).toBe(0);   // one after each turn
  expect(T.g.enc.leg[T.key].used).toBe(2); expect(T.g.enc.acts).toEqual({}); expect(T.red('g/tplsave', { id: x.id, key: 'c:h0', ok: false, n: 5 })).toBe(true); T.red('g/tplsave', { id: x.id, key: 'c:h1', ok: true, n: 25 });
  expect([T.g.enc.stance['c:h0'].prone, (T.g.enc.stance['c:h1'] || {}).prone]).toEqual([true, undefined]);
  T.red('g/endturn', {}); T.tick(); await wait(5); expect(uses(T, 'Wing Attack')).toBe(1); expect(T.said[0]).toMatch(/Tail.*legendary action/);   // one point is left: the tail, at 15 ft
});
test('@quick MD-184: no wings for one alone, over a friend or over one who is down', async () => {
  for (const [what, at, prep] of [['alone', [[7, 4], [20, 4]], () => {}], ['a friend', [[7, 4], [7, 5]], T => T.red('g/place', { key: 'm:Kobold 1', x: 9, y: 4 })], ['one down', [[7, 4], [7, 5], [9, 5]], T => { T.red('g/card', { card: { cid: 'h2', name: 'Hero2', cls: 'Fighter', hp: { cur: 0, max: 90 }, speed: 30, ac: 10, conds: [] } }, 'p2'); T.red('g/down', { key: 'c:h2', down: true }); }]]) {
    const T = await after('Adult Red Dragon', at, prep); if (what === 'one down') expect(T.g.dying, JSON.stringify(T.g.elog)).toHaveProperty(['c:h2']); expect(uses(T, 'Wing Attack'), what).toBe(0); expect(T.said[0], what).toMatch(/Tail/); }
});
test('@quick MD-184: lich, solar, kraken: the area for several, the gaze only at the last', async () => {
  const L = await after('Lich', [[7, 4], [12, 4]], T => T.red('g/place', { key: 'm:Zombie 1', x: 9, y: 4 })); expect(L.g.tpl[0]).toMatchObject({ spell: 'Disrupt Life', half: true, hits: ['c:h0', 'c:h1'] });   // the undead do not mind
  const G = await after('Lich', [[6, 4], [20, 4]]); expect(G.g.tpl[0]).toMatchObject({ spell: 'Frightening Gaze', on: 'c:h0', cond: 'frightened', again: true });
  G.red('g/tplsave', { id: G.g.tpl[0].id, key: 'c:h0', ok: true, n: 20 }); for (let i = 0; i < 3; i++) G.red('g/endturn', {}); G.tick(); await wait(5); expect(uses(G, 'Frightening Gaze')).toBe(1);   // it has seen that gaze
  expect((await after('Solar', [[6, 4]])).g.tpl[0]).toMatchObject({ spell: 'Searing Burst', hits: ['c:h0'] }); expect((await after('Solar', [[3, 4]])).g.tpl[0]).toMatchObject({ spell: 'Blinding Gaze', on: 'c:h0' });
  const K = await after('Kraken', [[7, 4], [12, 4], [14, 4], [22, 4]]); expect(K.g.tpl.map(x => x.on)).toEqual(['c:h0', 'c:h1', 'c:h2']); expect(new Set(K.g.tpl.map(x => x.n)).size).toBe(1);
});
test('@quick MD-184: a mummy lord\'s word stuns until the end of its next turn, its dust blinds until the end of one\'s own', async () => {
  const T = await after('Mummy Lord', [[7, 4], [7, 5]]), has = (k, c) => !!(((T.g.enc.stance[k] || {}).conds || {})[c]), fail = () => { for (const k of T.g.tpl[0].hits) T.red('g/tplsave', { id: T.g.tpl[0].id, key: k, ok: false, n: 3 }); T.red('g/tplclose', { id: T.g.tpl[0].id }); };
  expect(T.g.tpl[0].spell).toBe('Blasphemous Word'); fail(); expect(has('c:h0', 'stunned')).toBe(true); T.red('g/endturn', {}); expect(has('c:h0', 'stunned')).toBe(true); T.red('g/endturn', {}); expect(has('c:h0', 'stunned')).toBe(false); expect(has('c:h1', 'stunned')).toBe(false);
  T.red('g/legend', { key: T.key, cost: 2, name: 'Blasphemous Word' }); const D = await after('Mummy Lord', [[7, 4], [7, 5]], X => X.red('g/legend', { key: X.key, cost: 2 })); expect(D.g.tpl[0].spell).toBe('Blinding Dust');   // one point is left
  T.red('g/tpl', { shape: 'cube', x: 7, y: 4, dir: 0, size: 15, by: T.key, spell: 'Blinding Dust', save: 'con', dc: 16, cond: 'blinded', lasts: 'own', among: ['c:h1'] }); expect(T.g.tpl[0].hits).toEqual(['c:h1']); fail();
  expect(has('c:h1', 'blinded')).toBe(true); T.red('g/endturn', {}); expect(has('c:h1', 'blinded')).toBe(true); T.red('g/endturn', {}); expect(has('c:h1', 'blinded')).toBe(false);
  expect(T.red('g/legend', { key: T.key, cost: 1, name: 'Wing Attack' })).toBe(false);
});
test('@quick MD-185: monsters by hand: the bots wait while the DM is asked, once after each turn, with all that is in reach', async () => {
  const T = table('Adult Red Dragon', [[7, 4], [7, 5], [20, 4]]), by = { autoMonsters: false }, ask = () => legendChoices(T.g, T.state.legAsk.ended, () => [{ key: 't', label: 'Tail', reach: 15 }], () => ['c:h0', 'c:h1', 'c:h2']); T.red('g/place', { key: 'm:Kobold 1', x: 9, y: 4 });
  for (const i of [0, 1, 2]) T.red('g/autoplay', { cid: 'h' + i, on: true }, 'p' + i);
  T.tick(by); expect(T.state.legAsk).toBeFalsy(); T.red('g/endturn', {}); T.tick(by); expect(T.state.legAsk.ended).toBe('c:h0');
  expect(ask()).toMatchObject([{ key: T.key, left: 3, list: [{ on: ['c:h0', 'c:h1'], cost: 1 }, { area: { name: 'Wing Attack' }, on: ['c:h0', 'c:h1', 'm:Kobold 1'], cost: 2 }] }]);   // the DM may, over a friend too
  expect(T.said).toEqual([]); expect(T.red('g/legend', { key: T.key, cost: 1 })).toBe(true); T.tick(by); expect(T.state.legAsk).toBeNull(); T.tick(by); expect(T.state.legAsk).toBeNull();   // answered
  T.red('g/endturn', {}); T.tick(by); expect(T.state.legAsk.ended).toBe('c:h1'); T.tick(); expect(T.state.legAsk).toBeNull();   // on autopilot again: nobody is asked
  const Z = table('Lich', [[7, 4]]); Z.red('g/place', { key: 'm:Zombie 1', x: 9, y: 4 }); Z.red('g/endturn', {}); expect(legendChoices(Z.g, 'c:h0', () => [], () => ['c:h0'], () => 'undead')[0].list.map(c => [c.area.name, c.on])).toEqual([['Disrupt Life', ['c:h0']], ['Frightening Gaze', ['c:h0']]]);
});

test('@quick MD-217: a mage throws up a Shield against a hit it turns into a miss, for a slot and its reaction; it holds until its next turn, and against arrows too', async () => {
  const names = Object.keys(TEXT).filter(n => (spells(n) || {}).shield).sort(); expect(names).toEqual(['Couatl', 'Gynosphinx', 'Lich', 'Mage']); for (const n of names) expect(TEXT[n].traits.map(x => x[1]).join(' ').toLowerCase(), n).toMatch(/\bshield\b/);
  const T = table('Mage', [[7, 4]]), up = () => !!((T.g.boons[T.key] || {}).spells || {}).shield; expect(await T.swing(10, 10), '20 beats 15 + 5').toBe(true); expect(up()).toBe(false); expect(T.row.cast).toBeUndefined();
  expect(await T.swing(10, 6)).toBe(false); expect(T.said.join(' ')).toContain('(Shield)'); expect(up()).toBe(true); expect(T.row.cast).toEqual({ 1: 1 }); expect(T.g.reacted).toEqual({ [T.key]: 1 }); expect(T.g.events.some(e => e.w === 'throws up a Shield')).toBe(true); expect(JSON.stringify(T.g)).not.toContain('"cast"');
  expect(await T.swing(10, 9), 'it still stands').toBe(false); expect(T.row.cast).toEqual({ 1: 1 }); expect(await T.swing(20, 6), 'a natural 20').toBe(true);
  T.red('g/endturn'); expect(T.g.enc.order[T.g.enc.turn]).toBe(T.key); expect(up()).toBe(false); T.red('g/endturn'); expect(await T.swing(10, 6, { ranged: true, range: 80, reach: 0 })).toBe(false); expect(up()).toBe(true); expect(T.row.cast).toEqual({ 1: 2 });
  const none = table('Mage', [[7, 4]]); none.row.cast = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }; expect(await none.swing(10, 6)).toBe(true); const C = table('Couatl', [[7, 4]]); C.row.cast = { Shield: 2 }; expect(await C.swing(10, 6)).toBe(false); expect(C.row.cast).toEqual({ Shield: 3 }); C.red('g/endturn'); C.red('g/endturn'); expect(await C.swing(10, 6)).toBe(true);
  const S = table('Mage', [[7, 4]]); S.red('g/cond', { key: S.key, name: 'stunned', on: true }); expect(await S.swing(10, 6), 'stunned').toBe(true); expect(S.red('g/boon', { key: S.key, name: 'shield', on: [S.key] }, 'p0')).toBe(false); expect(S.red('g/boon', { key: 'c:h0', name: 'shield', on: ['c:h0'] }), 'monsters only').toBe(false);
});
