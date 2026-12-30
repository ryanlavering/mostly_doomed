// MD-190: a barbarian's Reckless Attack at the table: advantage for the hero this turn, and for everybody who attacks them until their next.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { attacksOf } from '../src/hooks.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { powersOf } from '../src/rulesets/5e/powers.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { edges, mayReckless, stanceWords } from '../src/table/stance.js';
import { tacticsFor } from '../src/table/conds.js';
import { legalActions } from '../src/table/palette.js';
import { plan } from '../src/table/bots.js';
import { meOf, playTurn } from '../src/table/botrun.js';

const K = 'c:h', ORC = 'm:Orc 1', AXE = { key: 'atk:x', label: 'Greataxe attack', reach: 5, str: true, damageKey: 'dmg:x', bonus: 5 };
/** One hero at (8, 4), first up, and orcs; the hero's attack rolls 10. */
function table({ cls = 'Barbarian', level = 2, hp = 20, orcs = [[9, 4]], at = AXE, rage = false, active = {} } = {}) {
  let n = 0; const T = { said: [], rolls: [] }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  const ch = { id: 'h', name: 'Brun', system: '5e', class: cls, level, stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, hp: { cur: hp, max: 20 }, items: [], active: { ...active }, ...(rage ? {} : { pools: { rage: 9 } }) };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(24, 10)), label: 'T' }); red('g/card', { card: { cid: 'h', name: 'Brun', cls, level, hp: ch.hp, ac: 12, speed: 30, conds: [] } }, 'p');
  red('g/place', { key: K, x: 8, y: 4 }); orcs.forEach(([x, y], i) => red('g/place', { key: `m:Orc ${i + 1}`, x, y })); red('g/enc');
  red('g/init', { rolls: [{ key: K, total: 20 }, ...orcs.map((_, i) => ({ key: `m:Orc ${i + 1}`, total: 9 - i }))] });
  T.t = { meta: { roomId: 'reck' + cls + level }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red; T.ch = ch;
  T.pd = { bag: { characters: [ch], init: { rows: orcs.map((_, i) => ({ name: `Orc ${i + 1}`, ac: 13, total: 9, hp: { cur: 50, max: 50 } })) } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [] }), attacksOf: () => [at], powersOf: () => powersOf(ch), usePower: () => ({ ok: true }), endPower: (_, id) => { delete ch.active[id]; },
    rollAttack: (_c, k, o) => { T.rolls.push([k, !!(o && o.adv)]); return { ok: true, total: k.startsWith('dmg') ? 5 : 15 }; } };
  T.me = () => meOf(T.g, K, T.pd); T.steps = () => plan(T.g, T.me(), {}).map(s => s.power || s.t); T.adv = (a = AXE) => tacticsFor(T.g, K, ORC, a, null, null).adv; return T;
}

test('@quick MD-190: a barbarian from level 2 may attack recklessly, before the first blow; nobody else; every rule set answers', () => {
  const can = o => mayReckless(table(o).g, K); expect([can(), can({ level: 1 }), can({ cls: 'Fighter', level: 5 })]).toEqual([true, false, false]);
  for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.turn.reckless('Barbarian', 5)).toBe('boolean'); expect(TABLE_RULES.pf2.turn.reckless('Barbarian', 5)).toBe(false);
  const T = table(); T.red('g/eact', { key: K, act: 'action' }); expect(T.red('g/stance', { key: K, act: 'reckless' })).toBe(false);
});
test('@quick MD-190: advantage with Strength in melee this turn; the orc has it against them until their next turn', () => {
  const T = table(); expect(T.adv()).toEqual([]); expect(edges(T.g, ORC, K).adv).toEqual([]); expect(T.red('g/stance', { key: K, act: 'reckless' }, 'someone')).toBe(false); expect(T.red('g/stance', { key: K, act: 'reckless' }, 'p')).toBe(true);
  expect(T.adv()).toEqual(['reckless']); expect(T.adv({ ...AXE, str: undefined })).toEqual([]); expect(T.adv({ ...AXE, ranged: true })).toEqual([]); expect(stanceWords(T.g, K)).toContain('reckless'); expect((T.g.enc.acts[K] || {}).action).toBeFalsy();
  expect(T.g.events.at(-1)).toMatchObject({ a: K, w: 'throws caution to the wind', x: expect.stringContaining('Strength') });
  T.red('g/endturn'); expect(edges(T.g, ORC, K).adv).toEqual(['Brun fights recklessly']); expect(T.adv()).toEqual([]); T.red('g/endturn'); expect(edges(T.g, ORC, K).adv).toEqual([]);
});
test('@quick MD-190: the real sheet says which attacks are made with Strength', () => {
  const ref = { weapon: n => PACK_SRD51.weapons.find(w => w.name.toLowerCase() === String(n).toLowerCase()) || null, armor: () => null, spell: () => null };
  const str = (name, type) => { const a = attacksOf({ id: 'h', name: 'B', system: '5e', class: 'Barbarian', level: 3, stats: { str: { base: 16 }, dex: { base: 12 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {}, items: [{ id: 'a', name, type, equipped: true }] }, ref).find(x => x.key === 'atk:a'); return a && a.str; };
  expect(str('Greataxe', 'twohand')).toBe(true); expect(str('Shortbow', 'ranged')).toBeUndefined();
});
test('@quick MD-190: the button is there for a player, and says what it costs', () => {
  const has = o => { const T = table(o); return legalActions(T.g, K, T.pd).find(a => a.id === 'reckless'); }; expect(has()).toMatchObject({ ok: true, group: 'free', hint: expect.stringContaining('attacks on you have advantage') }); expect(has({ cls: 'Fighter' })).toBeFalsy();
});
test('@quick MD-190: a bot does it while it can take what comes back, and only with Strength in melee', () => {
  const bold = o => table(o).steps().includes('reckless'), three = [[9, 4], [7, 4], [8, 5]];
  expect(table().steps()).toEqual(['reckless', 'attack', 'endturn']); expect([bold({ hp: 10 }), bold({ hp: 10, rage: true }), bold({ hp: 5, rage: true })]).toEqual([false, true, false]);
  expect([bold({ orcs: three }), bold({ at: { ...AXE, str: undefined } }), bold({ orcs: [[20, 4]] }), bold({ level: 1 })]).toEqual([false, false, false, false]);
});
test('@quick MD-190: the bot rolls with advantage; a switch set on the sheet is taken over by the table, once', async () => {
  const T = table(); await playTurn(T.t, T.g, K, T.pd, { rng: () => .5, say: x => T.said.push(x) }); expect(T.rolls[0]).toEqual(['atk:x', true]); expect(T.said.join()).toMatch(/advantage: reckless/); expect(edges(T.g, ORC, K).adv).toEqual(['Brun fights recklessly']);
  const S = table({ hp: 5, active: { 'reckless-attack': true } }); await playTurn(S.t, S.g, K, S.pd, { rng: () => .5, say: x => S.said.push(x), steps: [{ t: 'attack', target: ORC, attack: 'atk:x' }] }); expect(S.rolls[0]).toEqual(['atk:x', true]); expect(S.ch.active).toEqual({}); expect(S.g.enc.stance[K].reckless).toBe(true);
});
