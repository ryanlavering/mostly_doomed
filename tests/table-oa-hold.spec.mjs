// Run 7 friction 014: a bot ran out of a monster's reach and ended its turn before anyone could take the opportunity attack; autopilot never took one at all.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { playTurn, tickBots, oaAttack, takeOA } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { nowState } from '../src/table/now.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
/** A one-device table through the real reducer: a bot cleric (active) next to an orc, and a bystander. */
function table({ hp = 9 } = {}) {
  let n = 0; const sent = [], say = [];
  const pd = { bag: { characters: [{ id: 'a', name: 'Thessaly', class: 'Cleric', hp: { cur: hp, max: 9 } }, { id: 'b', name: 'Vex', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'Orc 1', hp: { cur: 15, max: 15 } }] } }, save() {}, attacksOf: () => [], monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }) };
  let g = { ...game.init(), dm: 'dm' };
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); } };
  t.submit('g/map', { enc: encode({ w: 10, h: 8, cells: Array.from({ length: 80 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { s1: { seat: true, bot: true, card: { cid: 'a', name: 'Thessaly', ac: 10, hp: { cur: hp, max: 9 }, conds: [] } }, s2: { seat: true, card: { cid: 'b', name: 'Vex', ac: 10, hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [key, x, y] of [['c:a', 3, 3], ['c:b', 3, 6], ['m:Orc 1', 4, 3]]) t.submit('g/place', { key, x, y });
  g = { ...g, enc: { phase: 'combat', order: ['c:a', 'c:b', 'm:Orc 1'], turn: 0, round: 1, init: {}, acts: {}, down: {}, queue: [], tid: 1 } };
  const opts = { rng: () => 0.99, say: x => say.push(x), delay: 0 }, state = { done: '1:0:c:a' };
  return { t, pd, sent, say, opts, state, g: () => g, tick: async (o = {}) => { tickBots(t, g, pd, state, { ...opts, ...o }); await wait(15); } };
}
const flee = [{ t: 'move', path: [{ x: 2, y: 3 }, { x: 1, y: 3 }] }, { t: 'endturn' }];

test('the bot\'s turn waits, the autopilot monster takes its attack, then the turn ends', async () => {
  const T = table(); playTurn(T.t, T.g(), 'c:a', T.pd, { ...T.opts, steps: flee });
  expect(T.g().oa).toHaveLength(1); expect(T.g().enc.turn).toBe(0);   // it used to be over already
  await T.tick({ autoMonsters: true });
  expect(T.say.join()).toMatch(/Orc 1 hits Thessaly/); expect(T.sent).toContain('g/react');
  expect(T.pd.bag.characters[0].hp.cur).toBeLessThan(9); expect(T.g().reacted['m:Orc 1']).toBe(1);
  await T.tick({ autoMonsters: true }); await T.tick({ autoMonsters: true });
  expect(T.sent.filter(k => k === 'g/endturn')).toHaveLength(1); expect(T.g().enc.turn).toBe(1);
});

test('with autopilot off the turn holds until the DM answers', async () => {
  const T = table(); playTurn(T.t, T.g(), 'c:a', T.pd, { ...T.opts, steps: flee });
  for (let i = 0; i < 4; i++) await T.tick({ autoMonsters: false });
  expect(T.g().enc.turn).toBe(0); expect(T.g().oa).toHaveLength(1);
  const now = nowState(T.g(), 'dm', { isDM: true });
  if (now.actions.some(a => a.id === 'end-turn')) expect(now.actions.find(a => a.id === 'end-turn').disabled).toBe(true);
  T.t.submit('g/react', { id: T.g().oa[0].id, take: false });
  await T.tick(); await T.tick();
  expect(T.g().enc.turn).toBe(1); expect(T.pd.bag.characters[0].hp.cur).toBe(9);
});

test('a mover dropped by the attack does nothing more, and Disengage never waits', async () => {
  const T = table({ hp: 1 }); playTurn(T.t, T.g(), 'c:a', T.pd, { ...T.opts, steps: flee });
  await T.tick({ autoMonsters: true }); await T.tick({ autoMonsters: true }); await T.tick({ autoMonsters: true });
  expect(T.g().enc.down['c:a']).toBe(true); expect(T.sent).not.toContain('g/endturn'); expect(T.g().enc.turn).toBe(1);
  const D = table(); playTurn(D.t, D.g(), 'c:a', D.pd, { ...D.opts, steps: [{ t: 'disengage' }, ...flee] });
  expect(D.g().oa).toEqual([]); expect(D.g().enc.turn).toBe(1);
});

test('no Cure Wounds in the turn of a Healing Word', () => {
  const T = table(), g = T.g();
  const me = { key: 'c:a', hp: 9, maxHp: 9, speed: 30, role: 'support', attacks: [{ key: 'mace', reach: 5 }], heal: { key: 'cure', range: 5, kind: 'slot' }, word: { range: 60 } };
  const types = plan(g, me, { hp: { 'c:b': 0.1 } }).map(s => s.t);
  expect(types).toContain('word'); expect(types).not.toContain('heal'); expect(types).toContain('attack');
});

test('an opportunity attack is melee: a bow in hand means an unarmed strike (run 8 friction 016)', () => {
  const T = table(), bow = { key: 'atk:b', label: 'Shortbow', ranged: true, range: 80, bonus: 5, damageKey: 'dmg:b' }; T.pd.attacksOf = () => [bow];
  T.pd.bag.characters[0].stats = { str: { base: 14 } };
  expect(oaAttack(T.g(), 'c:a', T.pd)).toMatchObject({ key: 'unarmed', label: 'Unarmed strike', bonus: 4, dmg: 3 });
  T.pd.attacksOf = () => [bow, { key: 'atk:d', label: 'Dagger', reach: 5, bonus: 4, damageKey: 'dmg:d' }]; expect(oaAttack(T.g(), 'c:a', T.pd).label).toBe('Dagger');
  T.pd.attacksOf = () => [bow]; const rolled = []; T.pd.rollAttack = (id, k) => { rolled.push(k); return { ok: true, total: 30 }; };
  takeOA(T.t, T.g(), { id: 'x', reactor: 'c:a', mover: 'm:Orc 1' }, T.pd, T.opts); expect(rolled).toEqual([]); expect(T.say.join()).toContain('Thessaly hits Orc 1 with Unarmed strike');
});

test('an opportunity attack counts cover at the square being left, not where the mover stopped (run 13)', () => {
  const T = table(), hit = o => { T.say.length = 0; T.t.submit('g/enc', {}); takeOA(T.t, T.g(), { id: 'x', reactor: 'c:a', mover: 'm:Orc 1', ...o }, T.pd, T.opts); return T.say.join(); };
  T.t.submit('g/place', { key: 'c:b', x: 5, y: 3 }); T.t.submit('g/place', { key: 'm:Orc 1', x: 7, y: 3 });   // Vex now stands between them
  T.opts.rng = () => 0.36;   // 8 + 4 against AC 12: a hit in the open, a miss behind half cover
  expect(hit({})).toMatch(/misses/); expect(hit({ at: { x: 4, y: 3 } })).toMatch(/ hits /); expect(T.g().pos['m:Orc 1']).toMatchObject({ x: 7, y: 3 });
});

test('an unarmed strike on a turn deals 1 + Strength and rolls no damage dice (run 16 friction 027)', () => {
  const T = table(), fist = { key: 'atk:unarmed', label: 'Unarmed strike attack', reach: 5, bonus: 4, type: 'bludgeoning', how: { weapon: true }, flat: 3, damageKey: 'dmg:unarmed' }, rolled = []; T.pd.attacksOf = () => [fist]; T.pd.rollAttack = (id, k) => { rolled.push(k); return k.startsWith('atk') ? { ok: true, total: 30 } : { ok: false }; };
  playTurn(T.t, T.g(), 'c:a', T.pd, { ...T.opts, steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:unarmed' }] });
  expect(rolled).toEqual(['atk:unarmed']); expect(T.say.join()).toMatch(/hits Orc 1 with Unarmed strike for 3/);
});
