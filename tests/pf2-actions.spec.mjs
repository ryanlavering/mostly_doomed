// MD-76, step 5: what a fight of the second edition has besides Strides and Strikes: falling deeper after a critical hit and when wounded, standing up, Step, a raised shield, Reactive Strike for those who have it.
import { test, expect } from '@playwright/test';
import { game, reactorsFor, warnedOf } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { legalActions } from '../src/table/palette.js';
import { acOfKey, playTurn } from '../src/table/botrun.js';
import { stanceOf, stanceWords, woundsOf } from '../src/table/stance.js';
import { TABLE_RULES } from '../src/rulesets/index.js';
import { BESTIARY } from '../src/rulesets/pf2/bestiary.js';

const T = TABLE_RULES.pf2, ctx = { host: 'dm', isActive: () => true };
/** Ada (a fighter) and Bo (a cleric) at (2,2) and (2,4), a foe at (3,2); it is Ada's turn. */
function fight(foe = 'Zombie Brute 1', rules = 'pf2', order = ['c:a', 'c:b']) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}, a = 'dm') { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a, s: ++t.n }, ctx); return t.g !== was; } };
  t.submit('g/rules', { id: rules }); t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' });
  for (const [cid, name, cls] of [['a', 'Ada', 'Fighter'], ['b', 'Bo', 'Cleric']]) t.submit('g/seat', { card: { cid, name, rules, cls, level: 1, hp: { cur: 20, max: 20 }, ac: 17, speed: 25, conds: [] } });
  t.submit('g/place', { key: 'c:a', x: 2, y: 2 }); t.submit('g/place', { key: 'c:b', x: 2, y: 4 }); t.submit('g/place', { key: 'm:' + foe, x: 3, y: 2 }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...order, 'm:' + foe].map((key, i) => ({ key, total: 20 - i })) }); return t;
}
const pdOf = (hands = []) => ({ attacksOf: () => [], bag: { characters: [], init: { rows: [] } }, monsterInfo: () => null, handsOf: () => hands }), SHIELD = [{ id: 's', kind: 'shield', state: 'held', name: 'Steel shield' }];
const used = (t, k = 'c:a') => ((t.g.enc.acts || {})[k] || {}).used || 0, move = (t, key, ...path) => t.submit('g/move', { key, from: { x: t.g.pos[key].x, y: t.g.pos[key].y }, path: path.map(([x, y]) => ({ x, y })) }), next = t => t.submit('g/endturn', {});

test('@quick MD-76: a critical hit brings to dying 2; whoever stops dying is wounded and falls deeper the next time', () => {
  const t = fight(); t.submit('g/down', { key: 'c:b', crit: true }); expect(t.g.dying['c:b']).toMatchObject({ f: 2, st: 'dying' });
  t.submit('g/revive', { key: 'c:b' }); expect([woundsOf(t.g, 'c:b'), stanceOf(t.g, 'c:b').prone]).toEqual([1, true]); expect(stanceWords(t.g, 'c:b')).toContain('wounded 1');
  t.submit('g/down', { key: 'c:b' }); expect(t.g.dying['c:b'].f).toBe(2); t.submit('g/stabilize', { key: 'c:b' }); expect(woundsOf(t.g, 'c:b')).toBe(2);
  t.submit('g/revive', { key: 'c:b' }); expect(woundsOf(t.g, 'c:b'), 'stable already: not wounded twice for one fall').toBe(2);
  t.submit('g/down', { key: 'c:b', crit: true }); expect(t.g.dying['c:b']).toMatchObject({ f: 4, st: 'dead' });
  const five = fight('Zombie 1', '5e'); five.submit('g/down', { key: 'c:b', crit: true }); expect(five.g.dying['c:b']).toEqual({ s: 0, f: 0, st: 'dying', due: false }); five.submit('g/revive', { key: 'c:b' }); expect(five.g.enc.stance['c:b']).toEqual({ prone: true });
});
test('@quick MD-76: standing up is an action, and a walk gets up first', () => {
  const t = fight(), lay = () => t.submit('g/cond', { key: 'c:a', name: 'prone', on: true }); lay();
  expect(legalActions(t.g, 'c:a', pdOf()).find(a => a.id === 'stand')).toMatchObject({ group: 'action', ok: true });
  t.submit('g/stance', { key: 'c:a', act: 'stand' }); expect([used(t), !!stanceOf(t.g, 'c:a').prone, t.g.use['c:a'].ft]).toEqual([1, false, 0]);
  lay(); expect(move(t, 'c:a', [1, 2])).toBe(true); expect([used(t), !!stanceOf(t.g, 'c:a').prone, t.g.use['c:a'].ft]).toEqual([3, false, 5]);
  lay(); expect(move(t, 'c:a', [1, 1]), 'no action left to get up with').toBe(false); expect(t.submit('g/stance', { key: 'c:a', act: 'stand' })).toBe(false);
});
test('@quick MD-76: a Step is one square, an action of its own, and nobody strikes at it', () => {
  const t = fight('Orc Veteran 1'); expect(t.submit('g/act', { key: 'c:a', act: 'step' })).toBe(true); expect(t.submit('g/act', { key: 'c:a', act: 'step' }), 'one at a time').toBe(false);
  expect(move(t, 'c:a', [1, 2], [0, 2]), 'only one square').toBe(false); expect(move(t, 'c:a', [1, 2])).toBe(true); expect([used(t), t.g.oa.length, t.g.use['c:a'].ft]).toEqual([1, 0, 0]);
  expect(move(t, 'c:a', [1, 3], [1, 4], [1, 5], [1, 6], [2, 6])).toBe(true); expect([used(t), t.g.use['c:a'].ft]).toEqual([2, 25]);
});
test('@quick MD-76: only some strike at whoever walks out of a square in their reach, and the table does not warn of it', () => {
  const at = foe => { const t = fight(foe); move(t, 'c:a', [2, 1]); return t; };
  const vet = at('Orc Veteran 2'); expect(vet.g.oa.map(o => [o.reactor, o.at])).toEqual([['m:Orc Veteran 2', { x: 2, y: 2 }]]); expect(warnedOf(vet.g, 'c:a').filter(r => r.hostile)).toEqual([]);
  expect(at('Zombie Brute 1').g.oa).toEqual([]); vet.submit('g/react', { id: vet.g.oa[0].id, take: true }); expect(reactorsFor(vet.g, 'c:a').find(r => r.key[0] === 'm').reacted).toBe(true);
  next(vet); next(vet); expect(reactorsFor(vet.g, 'c:a').find(r => r.key[0] === 'm').reacted, 'back with its own turn').toBe(false);
  const mine = (key, x, y) => { const t = fight('Zombie Brute 1'); next(t); next(t); if (key) t.submit('g/place', { key, x, y }); move(t, 'm:Zombie Brute 1', [4, 2]); return t.g.oa.map(o => o.reactor); };
  expect(mine(), 'a fighter does').toEqual(['c:a']); expect(mine('c:b', 3, 3), 'a cleric does not').toEqual(['c:a']);
  const five = fight('Zombie 1', '5e'); move(five, 'c:a', [2, 1]); expect(five.g.oa, '5e: a step inside the reach is free').toEqual([]); expect(warnedOf(five.g, 'c:a').filter(r => r.hostile).length).toBe(1);
  const names = BESTIARY.map(b => b.name); for (const n of ['Ghoul Soldier', 'Hobgoblin Soldier', 'Lizardfolk Defender', 'Orc Commander', 'Orc Veteran', 'Skeletal Champion', 'Werewolf']) { expect(names).toContain(n); expect(T.turn.reacts({ foe: true, name: n + ' 3' }), n).toBe(true); }
});
test('@quick MD-76: a raised shield adds to the AC until the bearer\'s next turn, for an action', () => {
  const t = fight(), pd = pdOf(SHIELD); expect(legalActions(t.g, 'c:a', pdOf()).some(a => a.id === 'raise')).toBe(false); expect(legalActions(t.g, 'c:a', pd).find(a => a.id === 'raise')).toMatchObject({ ok: true, n: 2 });
  expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 9 })).toBe(false); expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(true); expect([used(t), acOfKey(t.g, 'c:a', pd)]).toEqual([1, 19]); expect(stanceWords(t.g, 'c:a')).toContain('shield raised (+2 AC)');
  expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(false); next(t); next(t); expect(acOfKey(t.g, 'c:a', pd)).toBe(19); next(t); expect(acOfKey(t.g, 'c:a', pd)).toBe(17);
  expect(fight('Zombie 1', '5e').submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(false);
});
test('@quick MD-76: a bot with a shield strikes twice and raises it; without one it strikes three times', async () => {
  const turn = async hands => { const t = fight(), pd = { ...pdOf(hands), save() {}, attacksOf: () => [{ key: 'atk:m', label: 'Mace attack', reach: 5, bonus: 5, damageKey: 'dmg:m', type: 'bludgeoning' }], rollAttack: (id, k) => ({ ok: true, total: k === 'atk:m' ? 1 : 3 }), healFor: () => ({ kind: 'none' }) };
    pd.bag.init.rows = [{ name: 'Zombie Brute 1', ac: 15, hp: { cur: 50, max: 50 } }]; let seen = null; const sub = t.submit; t.submit = (k, d, a) => { if (k === 'g/endturn') seen = { ...t.g.enc.acts['c:a'], raise: stanceOf(t.g, 'c:a').raise || 0 }; return sub(k, d, a); }; await playTurn(t, t.g, 'c:a', pd, { rng: () => .1, say() {} }); return seen; };
  expect(await turn([])).toMatchObject({ used: 3, strikes: 3, raise: 0 }); expect(await turn(SHIELD)).toMatchObject({ used: 3, strikes: 2, raise: 2 });
});
