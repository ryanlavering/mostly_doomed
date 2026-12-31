// PD-420: a monster's reach, extra damage and the rest of its attack (a save, prone) come from the stat block. PD-421: conditions on a sheet or in the tracker count in the fight.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { edges, edgeText, stanceWords } from '../src/table/stance.js';
import { legalActions } from '../src/table/palette.js';
import { playTurn, meOf, baseName, tickBots } from '../src/table/botrun.js';
import { missing, healFirst } from '../src/table/spellpane.js';

const mon = n => P.monsters.find(m => m.name === n), atk = (n, a) => monsterInfo(mon(n)).attacks.find(x => x.name === a);
let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** `foe` (first in the order) next to or `gap` squares from Vex (30 HP). */
function table(foe, { at = 2, conds = [], hp = 30 } = {}) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(14, 6)), label: 'T' }); const key = `m:${foe} 1`;
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: hp, max: 30 }, speed: 30, ac: 10, conds } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key, x: at, y: 1 });
  g = red(red(g, 'g/enc'), 'g/init', { rolls: [{ key, total: 20 }, { key: 'c:a', total: 10 }] });
  const pd = { bag: { characters: [], init: { rows: [{ name: `${foe} 1`, ac: 12, hp: { cur: 11, max: 11 } }] } }, save() {}, attacksOf: () => [], monsterInfo: x => monsterInfo(mon(baseName(x))) }, said = [], T = { g, pd, key, said, t: { view: () => ({ me: 'dm', host: 'dm', game: T.g }), submit: (k, d) => { T.g = red(T.g, k, d); } } };
  T.hit = (die = 0.7) => { playTurn(T.t, T.g, key, pd, { rng: () => die, say: x => said.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); return said.join(' '); }; return T;
}

test('@quick the pack knows reach, range, extra damage and saves, and keeps them through its own check', () => {
  expect(atk('Giant Poisonous Snake', 'Bite')).toMatchObject({ reach: 10, save: { ability: 'con', dc: 11, damage: '3d6', type: 'poison', half: true } }); expect(atk('Wolf', 'Bite').save).toEqual({ ability: 'str', dc: 11 });
  expect(atk('Goblin', 'Shortbow')).toMatchObject({ range: 80, long: 320, reach: 5 }); expect(atk('Goblin', 'Scimitar').rider).toBeUndefined(); expect(atk('Adult Red Dragon', 'Bite')).toMatchObject({ reach: 10, plus: [{ damage: '2d6', type: 'fire' }] });
  for (const m of P.monsters) for (const a of m.attacks || []) if (a.rider) expect(a.rider, `${m.name}, ${a.name}`).toMatch(/^[A-Z0-9].*[.]$/s);
  { const r = normalizePack({ ...P }); const w = (r.pack || r).monsters.find(m => m.name === 'Giant Poisonous Snake'); expect(w.attacks[0].save.dc).toBe(11); }
});
test('@quick a snake bites from 10 ft; the venom becomes a card on the bitten one, and the list tells it', () => {
  const T = table('Giant Poisonous Snake', { at: 3 }), line = T.hit(); expect(line).toContain('hits Vex with Bite'); expect(line).toContain('Bite on Vex: The target must make a Constitution saving throw');
  expect(T.g.tpl).toHaveLength(1); expect(T.g.tpl[0]).toMatchObject({ spell: 'Bite', save: 'con', dc: 11, on: 'c:a', hits: ['c:a'], dmg: '3d6', type: 'poison', half: true });
  const miss = table('Giant Poisonous Snake', { at: 3 }); miss.hit(0); expect(miss.g.tpl).toHaveLength(0); const far = table('Giant Poisonous Snake', { at: 5 }); expect(far.hit()).not.toContain('hits');
});
test('@quick a wolf knocks prone on a failed save; a corrected save stands them up again', () => {
  const T = table('Wolf'); T.hit(); const id = T.g.tpl[0].id, red1 = (g, ok) => red(g, 'g/tplsave', { id, key: 'c:a', ok }), bad = red1(T.g, false); expect(stanceWords(bad, 'c:a')).toEqual(['prone']); expect(bad.elog.at(-1)).toBe('Vex is knocked prone.');
  expect(stanceWords(red1(bad, true), 'c:a')).toEqual([]); expect(stanceWords(red1(T.g, true), 'c:a')).toEqual([]);
});
test('@quick extra damage of another type is rolled, told and taken', () => {
  const T = table('Ankheg'); T.pd.damageFor = (who, x, type) => ({ applied: type === 'acid' ? 0 : x, why: type === 'acid' ? 'immune' : '' }); const immune = T.hit(0.7); expect(immune).toMatch(/hits Vex with Bite for \d+ plus 0 acid \(immune\), \d+ in all/);
  const U = table('Ankheg'), m = /for (\d+) plus (\d+) acid, (\d+) in all/.exec(U.hit(0.7)); expect(+m[1] + +m[2]).toBe(+m[3]); expect(+m[2]).toBeGreaterThan(0);
});
test('@quick PD-421: conditions on the sheet count for and against attacks; Stand up works for a sheet that says Prone', () => {
  const w = (g, a, b) => edgeText(edges(g, a, b)), T = table('Wolf', { conds: ['Prone'] }); expect(w(T.g, T.key, 'c:a')).toBe('advantage: Vex is prone'); expect(w(T.g, 'c:a', T.key)).toBe('disadvantage: Vex is prone');
  expect(w(table('Wolf', { conds: ['Restrained'] }).g, 'm:Wolf 1', 'c:a')).toBe('advantage: Vex is restrained'); expect(w(table('Wolf', { conds: ['Poisoned'] }).g, 'c:a', 'm:Wolf 1')).toBe('disadvantage: Vex is poisoned'); expect(w(table('Wolf', { conds: ['Charmed'] }).g, 'c:a', 'm:Wolf 1')).toBe('');
  const g = red(T.g, 'g/endturn'), stand = x => legalActions(x, 'c:a', T.pd).some(a => a.id === 'stand'); expect(stand(g)).toBe(true); const up = red(g, 'g/stance', { key: 'c:a', act: 'stand' }, 'p1'); expect(up.use['c:a']).toMatchObject({ ft: 15, stood: true }); expect(stand(up)).toBe(false); expect(red(up, 'g/stance', { key: 'c:a', act: 'stand' }, 'p1')).toBe(up);
});
test('@quick the tracker\'s conditions on a monster count too', () => { const T = table('Wolf'), g = { ...T.g, proj: { rows: [{ name: 'Wolf 1', conds: ['Stunned'] }] } }; expect(edgeText(edges(g, 'c:a', 'm:Wolf 1'))).toBe('advantage: Wolf 1 is stunned'); });
test('@quick PD-421: speed 0 when held, no actions when stunned: the turn passes with a line', () => {
  const T = table('Wolf', { conds: ['Grappled'] }); expect(meOf(T.g, 'c:a', T.pd).speed).toBe(0); expect(meOf(table('Wolf').g, 'c:a', T.pd).speed).toBe(30);
  const S = table('Wolf', { conds: ['Stunned'] }); S.g = red(S.g, 'g/endturn'); expect(legalActions(S.g, 'c:a', S.pd).find(a => a.id === 'dodge')).toMatchObject({ ok: false, why: 'You are stunned: no actions.' });
  playTurn(S.t, S.g, 'c:a', S.pd, { rng: () => 0.5, say: x => S.said.push(x) }); expect(S.said).toEqual(['Vex is stunned and can do nothing this turn.']); expect(S.g.enc.order[S.g.enc.turn]).toBe(S.key);
});
test('@quick run 15: the bots leave time for the save against a bite, but not for ever', async () => {
  const go = async biteWait => { const T = table('Wolf'); T.g = { ...T.g, cards: { p1: { ...T.g.cards.p1, bot: true, seat: true } } }; T.hit(); T.g = red(T.g, 'g/endturn'); const was = T.g; for (let i = 0; i < 4; i++) { tickBots(T.t, T.g, T.pd, T.st || (T.st = {}), { rng: () => 0.5, say() {}, delay: 0, biteWait }); await new Promise(r => setTimeout(r, 15)); } return T.g.enc === was.enc; };
  expect(await go(5000)).toBe(true); expect(await go(0)).toBe(false);
});
test('@quick run 15: healing starts on the fallen, then on whoever lost the most, not on a caster at full HP', () => {
  const c = (cid, cur) => ({ card: { cid, hp: { cur, max: 9 } } }), g = { cards: { a: c('a', 9), b: c('b', 4), d: c('d', 7) }, dying: {} }, l = ['c:a', 'c:b', 'c:d'].map(k => ({ k })); expect(missing(g, 'c:a')).toBe(0); expect(healFirst(g, l)).toBe('c:b');
  expect(healFirst({ ...g, dying: { 'c:d': { st: 'dying' } } }, l)).toBe('c:d'); expect(healFirst(g, [])).toBeUndefined();
});
test('@quick a swarm at half its hit points bites with half the dice, and the rule is not read out in the log', () => {
  const swarms = P.monsters.filter(m => /^Swarm/.test(m.name)); expect(swarms.length).toBeGreaterThan(4);
  for (const m of swarms) { const T = table(m.name), row = T.pd.bag.init.rows[0], a = m.attacks[0], dice = cur => { row.hp = { cur, max: 21 }; const x = meOf(T.g, T.key, T.pd).attacks[0]; expect(x.rider || '', m.name).not.toMatch(/half of its hit points|Variant:/); return x.dmg; };
    expect(dice(21), m.name).toBe(a.damage); expect(dice(11), m.name).toBe(a.damage); expect(dice(10), m.name).toBe(/\((\d+d\d+)\)/.exec(a.rider)[1]); }
  const T = table('Swarm of Rats'); expect(T.hit()).not.toMatch(/half of its/); expect(meOf(T.g, T.key, T.pd).attacks[0].rider).toBeFalsy();
  { const V = table('Swarm of Poisonous Snakes'); expect(meOf(V.g, V.key, V.pd).attacks[0].rider).toMatch(/^The target must make a/); }   // the rest of the rider stays
});
