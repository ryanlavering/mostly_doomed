// MD-163: what monsters do besides their attacks: Nimble Escape, Aggressive, Cunning Action, Sneak Attack, Blood Frenzy, Flyby.
import { test, expect } from '@playwright/test';
import { game, reactorsFor } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { TEXT } from '../src/monster-text.js';
import { monsterInfo } from '../src/hooks.js';
import { playTurn, rampageOf, meOf, baseName } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { tacticsFor } from '../src/table/conds.js';
import { edges, stanceWords } from '../src/table/stance.js';
import { legalActions } from '../src/table/palette.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { knacks } from '../src/rulesets/5e/threat.js';
import { evades } from '../src/rulesets/5e/check.js';
import { evasive, takes } from '../src/table/burst.js';
import { applyHit } from '../src/table/castrun.js';
import { knacks as knacksPf } from '../src/rulesets/pf2/threat.js';

const mon = n => P.monsters.find(m => m.name === n);
/** `foe` at (8, 4), its turn; heroes at `at`. */
function table(foe, at, { hp = 40, max = 40, heroHp = 30, foes = 1 } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { key }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(24, 10)), label: 'T' });
  at.forEach(([x, y], i) => { red('g/card', { card: { cid: 'h' + i, name: 'Hero' + i, cls: 'Fighter', hp: { cur: heroHp, max: 30 }, speed: 30, ac: 10, conds: [] } }, 'p' + i); red('g/place', { key: 'c:h' + i, x, y }); });
  const names = Array.from({ length: foes }, (_, i) => `${foe} ${i + 1}`); names.forEach((nm, i) => red('g/place', { key: 'm:' + nm, x: 8, y: 4 + i })); red('g/enc');
  red('g/init', { rolls: [...names.map((nm, i) => ({ key: 'm:' + nm, total: 20 - i })), ...at.map((_, i) => ({ key: 'c:h' + i, total: 5 }))] });
  T.pd = { bag: { characters: [], init: { rows: names.map(name => ({ name, ac: 12, total: 9, hp: { cur: hp, max } })) } }, save() {}, monsterInfo: x => monsterInfo(mon(baseName(x))) };
  T.t = { meta: { roomId: 'r' + foe }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red; T.me = () => meOf(T.g, key, T.pd); T.plan = o => plan(T.g, T.me(), o || {}); T.said = [];
  T.play = rng => playTurn(T.t, T.g, key, T.pd, { rng: rng || (() => .7), say: x => T.said.push(x) }); return T;
}
const types = s => s.map(x => x.t + (x.bonus ? '+' : ''));

test('@quick MD-163: every name in the list has the trait in the book, and the other way round; every rule set answers', () => {
  const say = (n, f) => expect(P.monsters.map(m => m.name).filter(x => f(knacks(x) || {})).sort(), n).toEqual(Object.entries(TEXT).filter(([, t]) => (t.traits || []).some(x => x[0].replace(/\s*\(.*/, '') === n)).map(x => x[0]).sort());
  say('Nimble Escape', k => (k.quick || []).join() === 'disengage'); say('Aggressive', k => (k.quick || []).join() === 'dash'); say('Cunning Action', k => (k.quick || []).length === 2); say('Sneak Attack', k => k.sneak); say('Blood Frenzy', k => k.frenzy); say('Flyby', k => k.flyby); say('Reckless', k => k.reckless); say('Rampage', k => k.rampage); say('Assassinate', k => k.first);
  expect([knacks('Zombie'), knacks('constructor'), knacksPf('Goblin')]).toEqual([null, null, null]); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.threat.knacks).toBe('function');
});
test('@quick MD-163: an orc far off runs with its bonus action and still strikes; a zombie only runs', async () => {
  expect(types(table('Orc', [[18, 4]]).plan())).toEqual(['dash+', 'move', 'attack', 'endturn']); expect(types(table('Zombie', [[15, 4]]).plan())).toEqual(['dash', 'move', 'endturn']);
  const T = table('Orc', [[18, 4]]); await T.play(); expect(T.said.join(' ')).toMatch(/Greataxe|greataxe/); const p = T.g.pos[T.key], q = T.g.pos['c:h0']; expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBe(1);
});
test('@quick MD-163: a goblin between two heroes strikes, then slips away unharmed; with one beside it, it stays; that is not running from the fight', async () => {
  const T = table('Goblin', [[7, 4], [9, 4]]), s = T.plan(); expect(types(s)).toEqual(['attack', 'disengage+', 'move', 'endturn']); expect(s[2].flee).toBeFalsy(); expect(types(table('Goblin', [[7, 4]]).plan())).toEqual(['attack', 'endturn']);
  await T.play(); const p = T.g.pos[T.key]; for (const k of ['c:h0', 'c:h1']) expect(Math.max(Math.abs(p.x - T.g.pos[k].x), Math.abs(p.y - T.g.pos[k].y))).toBeGreaterThan(1); expect(T.g.oa).toEqual([]);
});
test('@quick MD-163: a goblin badly hurt slips away and runs; a bandit only slips away', () => {
  const g = table('Goblin', [[7, 4]], { hp: 1, max: 7, foes: 2 }).plan(), b = table('Bandit', [[7, 4]], { hp: 1, max: 11, foes: 2 }).plan(); expect(types(g).slice(0, 1)).toEqual(['disengage+']); expect(types(b).slice(0, 1)).toEqual(['disengage']);
  expect(g.some(x => x.flee) && b.some(x => x.flee)).toBe(true); expect(g.find(x => x.t === 'move').path.length).toBeGreaterThanOrEqual(b.find(x => x.t === 'move').path.length);
});
test('@quick MD-163: a spy with a friend beside its mark deals its Sneak Attack once; alone it does not', async () => {
  const sneaks = T => T.said.concat((T.g.events || []).map(e => e.x || '')).filter(x => /Sneak Attack/.test(x)).length;
  const T = table('Spy', [[7, 4]], { foes: 2 }); T.red('g/place', { key: 'm:Spy 2', x: 7, y: 5 }); expect(T.me().attacks.every(a => a.sneak === '2d6')).toBe(true); await T.play(() => .8); expect(sneaks(T)).toBeGreaterThan(0);
  const A = table('Spy', [[7, 4]]); await A.play(() => .8); expect(sneaks(A)).toBe(0);
});
test('@quick MD-163: sharks smell blood: advantage in melee against the wounded, not against the unhurt or from afar', () => {
  const adv = (heroHp, o = {}) => { const T = table('Sahuagin', [[7, 4]], { heroHp }); return tacticsFor(T.g, T.key, 'c:h0', { reach: 5, label: 'Bite', ...o }, T.me().tactics, null).adv; };
  expect([adv(29), adv(30), adv(29, { ranged: true })]).toEqual([['Blood Frenzy'], [], []]);
});
test('@quick MD-163: nobody strikes at an owl that flies off, but at a goblin that walks off they may', () => {
  for (const [foe, n] of [['Giant Owl', 0], ['Goblin', 1]]) { const T = table(foe, [[7, 4]]); expect(reactorsFor(T.g, T.key).length > 0).toBe(!!n); T.red('g/move', { key: T.key, from: { x: 8, y: 4 }, path: [{ x: 9, y: 4 }, { x: 10, y: 4 }] }); expect(T.g.oa, foe).toHaveLength(n); }
});
const far = (T, a, b) => Math.max(Math.abs(T.g.pos[a].x - T.g.pos[b].x), Math.abs(T.g.pos[a].y - T.g.pos[b].y));
test('@quick MD-189: a berserker about to strike fights recklessly: advantage for it this turn, and against it until its next', async () => {
  expect(types(table('Berserker', [[10, 4]]).plan())).toEqual(['reckless', 'move', 'attack', 'endturn']); expect(types(table('Berserker', [[22, 4]]).plan()), 'nobody in reach').not.toContain('reckless'); expect(types(table('Bandit', [[7, 4]]).plan())).toEqual(['attack', 'endturn']);
  const T = table('Berserker', [[7, 4]]), k = T.key, adv = (at = { reach: 5, label: 'Greataxe' }) => tacticsFor(T.g, k, 'c:h0', at, null, null).adv; expect(adv()).toEqual([]); expect(T.red('g/stance', { key: k, act: 'reckless' }, 'p0'), 'not a player').toBe(false); expect(T.red('g/stance', { key: 'c:h0', act: 'reckless' })).toBe(false);
  expect(T.red('g/stance', { key: k, act: 'reckless' })).toBe(true); expect(T.red('g/stance', { key: k, act: 'reckless' }), 'once').toBe(false); expect(adv()).toEqual(['reckless']); expect(adv({ ranged: true, label: 'Bow', range: 60 })).toEqual([]); expect(stanceWords(T.g, k)).toEqual(['reckless']); expect((T.g.enc.acts[k] || {}).action, 'costs nothing').toBeFalsy();
  T.red('g/endturn'); expect(edges(T.g, 'c:h0', k).adv).toEqual(['Berserker 1 fights recklessly']); expect(adv(), 'not off its turn').toEqual([]); T.red('g/endturn'); expect(edges(T.g, 'c:h0', k).adv).toEqual([]);
  const B = table('Berserker', [[7, 4]]); await B.play(); expect(B.g.events.some(e => /caution to the wind/.test(e.w || ''))).toBe(true); expect(B.g.enc.stance[k].reckless).toBe(true);
  const U = table('Berserker', [[7, 4]]); U.red('g/eact', { key: k, act: 'action' }); expect(U.red('g/stance', { key: k, act: 'reckless' }), 'too late').toBe(false);
});
test('@quick MD-189: a DM who plays by hand has the button; other monsters have none', () => {
  const has = T => legalActions(T.g, T.key, T.pd).some(x => x.id === 'reckless' && x.ok); expect(has(table('Berserker', [[7, 4]]))).toBe(true); expect(has(table('Minotaur', [[12, 4]]))).toBe(true); expect(has(table('Orc', [[7, 4]]))).toBe(false);
});
test('@quick MD-189: a gnoll that drops somebody runs half its speed and bites the next one, once; nobody down, no rampage', async () => {
  const go = async falls => {
    const T = table('Gnoll', [[7, 4], [11, 4]]), sub = T.t.submit, say = T.said.push.bind(T.said); T.acts = []; let struck = false;
    T.t.submit = (k, d = {}) => { if (k === 'g/eact') T.acts.push(d.act); return sub(k, d); };
    T.said.push = x => { const n = say(x); if (falls && !struck && /hits/.test(x)) { struck = true; sub('g/down', { key: 'c:h0' }); } return n; };   // the first blow fells the first hero
    await T.play(() => .8); return T;
  };
  const N = await go(false); expect(N.said.join(' ')).not.toMatch(/rampage/); expect(N.acts).toEqual(['action']);
  const D = await go(true); expect(D.said.filter(x => /goes on a rampage/.test(x))).toHaveLength(1); expect(D.acts).toEqual(['action', 'bonus']); expect(far(D, D.key, 'c:h1')).toBe(1); expect(D.said.some(x => /bite/i.test(x) && /Hero1/.test(x))).toBe(true); expect(D.said.join(' ')).not.toMatch(/off hand/);
});
test('@quick MD-202: a DM who plays a gnoll by hand is offered the rampage after a blow that dropped somebody, once', async () => {
  const T = table('Gnoll', [[7, 4], [11, 4]]), blow = steps => new Promise(f => { playTurn(T.t, T.g, T.key, T.pd, { rng: () => .8, say: x => T.said.push(x), own: true, steps }); setTimeout(f, 50); });
  expect(rampageOf(T.t, T.key, T.pd), 'before any blow').toBe(null); const at = meOf(T.g, T.key, T.pd).attacks.find(a => !a.ranged && a.reach <= 5); await blow([{ t: 'attack', target: 'c:h0', attack: at.key }]);
  await expect.poll(() => T.said.length).toBeGreaterThan(0); expect(rampageOf(T.t, T.key, T.pd), 'nobody fell').toBe(null); T.t.submit('g/down', { key: 'c:h0' }); const go = rampageOf(T.t, T.key, T.pd); expect(go.at(-1)).toMatchObject({ t: 'attack', target: 'c:h1', off: true });
  await blow([{ t: 'rampage' }]); await expect.poll(() => T.said.join(' ')).toMatch(/goes on a rampage[\s\S]*bite/i); await expect.poll(() => rampageOf(T.t, T.key, T.pd)).toBe(null);
});
test('@quick MD-191: Evasion: a Dexterity save for half is for nothing, a failed one for half; who has it is in the book; every rule set answers', () => {
  expect(P.monsters.map(m => m.name).filter(name => evades({ name })).sort()).toEqual(Object.entries(TEXT).filter(([, t]) => (t.traits || []).some(x => x[0] === 'Evasion')).map(x => x[0]).sort());
  expect([['Rogue', 7], ['Monk', 9], ['Rogue', 6], ['Fighter', 20], [undefined, undefined]].map(([cls, level]) => evades({ cls, level }))).toEqual([true, true, false, false, false]); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.check.evades({ name: 'Zombie' })).toBe('boolean');
  const T = table('Assassin', [[7, 4]]), k = T.key, all = (e, who) => [true, false].map(ok => takes(e, 21, ok, T.g, undefined, who)), dex = { save: 'dex', half: true }; expect(evasive(T.g, 'c:h0')).toBe(false);
  expect(all(dex, k)).toEqual([0, 10]); expect(all(dex, 'c:h0')).toEqual([10, 21]); expect(all({ save: 'con', half: true }, k)).toEqual([10, 21]); expect(all({ save: 'dex' }, k)).toEqual([0, 21]);
  T.red('g/card', { card: { cid: 'h0', name: 'Hero0', cls: 'Rogue', level: 7, hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, 'p0'); expect(all(dex, 'c:h0')).toEqual([0, 10]);
  const hit = ok => { applyHit(T.t, T.g, { spell: 'Fireball', dmg: '8d6', type: 'fire', ...dex, saves: { [k]: ok }, auto: true }, k, 21, T.pd); return T.pd.bag.init.rows[0].hp.cur; }; expect([hit(true), hit(false)]).toEqual([40, 30]); expect(T.g.elog.slice(-3).join()).toMatch(/Assassin 1 fails, 10 \(Evasion\)/);
});
test('@quick MD-191: an assassin has advantage in its first turn on whoever has not had one, and so its Sneak Attack', async () => {
  const T = table('Assassin', [[7, 4]]), adv = () => tacticsFor(T.g, T.key, 'c:h0', { reach: 5, label: 'Shortsword' }, T.me().tactics, null).adv; expect(adv()).toEqual(['Assassinate']);
  T.red('g/endturn'); expect(adv(), 'not off its turn').toEqual([]); T.red('g/endturn'); expect(adv(), 'not in round 2').toEqual([]);
  const B = table('Assassin', [[7, 4]]); await B.play(() => .8); expect(B.said.join()).toMatch(/advantage: Assassinate/); expect(B.said.concat(B.g.events.map(e => e.x || '')).join()).toMatch(/Sneak Attack/);
  const L = table('Assassin', [[7, 4]]); L.g = { ...L.g, enc: { ...L.g.enc, order: ['c:h0', L.key], turn: 1 } }; expect(tacticsFor(L.g, L.key, 'c:h0', { reach: 5, label: 'Shortsword' }, L.me().tactics, null).adv, 'the hero went first').toEqual([]);
});
