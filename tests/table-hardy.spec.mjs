// MD-155: what monsters do when they are hurt: a zombie that will not lie down, a boar that fights on once, a troll whose wounds close, a body that burns whoever strikes it.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { monsterInfo, damageTaken, resistancesOf } from '../src/hooks.js';
import { playTurn, tickHits, baseName, meOf } from '../src/table/botrun.js';
import { applyHit } from '../src/table/castrun.js';
import { changeHp } from '../src/table/hppane.js';
import { marks, tickHardy, headsOf } from '../src/table/hardy.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { hardy as hardy5e } from '../src/rulesets/5e/threat.js';
import { hardy as hardyPf } from '../src/rulesets/pf2/threat.js';
import { cleanRow } from '../src/dmkit.js';

const mon = n => P.monsters.find(m => m.name === n);
/** Vex with a sword beside `foe` with `hp`; a blow does `dmg`; the foe's saves come out as `saves` says. */
function table({ foe = 'Zombie', hp = 5, max = 22, dmg = 8, type = 'slashing', saves = true, foot = 20, crit = false, ranged = false, at = 1, first = 'a', whose = 'p1' } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { asked: [], key }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(14, 8)), label: 'T' });
  red('g/card', { card: { cid: 'a', name: 'Vex', cls: 'Fighter', hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, whose); red('g/place', { key: 'c:a', x: 0, y: 0 }); red('g/place', { key, x: at, y: 0 });
  red('g/enc'); red('g/init', { rolls: [{ key: 'c:a', total: first === 'a' ? 20 : 1 }, { key, total: 9 }] }); T.red = red;
  const vex = { id: 'a', name: 'Vex', class: 'Fighter', hp: { cur: 30, max: 30 } };
  T.pd = { bag: { characters: [vex], init: { rows: [{ name: key.slice(2), ac: 8, total: 9, hp: { cur: hp, max } }] } }, save() {}, charOps: { find: () => vex, edit: (c, o) => Object.assign(vex, o), hp: (c, kind, x) => { vex.hp = { ...vex.hp, cur: Math.max(0, vex.hp.cur - x) }; return { ok: true }; } },
    attacksOf: () => [{ key: 'atk:s', label: 'Sword attack', bonus: 30, reach: 5, type, damageKey: 'dmg:s', ...(ranged ? { ranged: true, range: [80, 320] } : {}) }], rollAttack: (c, k) => ({ ok: true, total: k === 'atk:s' ? 25 : dmg, nat20: crit && k === 'atk:s' }),
    rollSave: (who, ab, o) => { T.asked.push([who, ab, o.dc]); return { ok: true, pass: saves, total: 1 }; }, monsterInfo: x => monsterInfo(mon(baseName(x))), damageFor: (who, a, t, how) => damageTaken(a, t, who.monster ? resistancesOf(mon(who.monster)) : null, how || {}) };
  T.t = { meta: { roomId: 'r' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) };
  T.row = () => T.pd.bag.init.rows[0]; T.told = re => (T.g.events || []).filter(e => re.test((e.w || '') + (e.x || ''))).length;
  T.swing = () => playTurn(T.t, T.g, 'c:a', T.pd, { rng: () => .5, say: x => T.t.submit('g/elog', { text: x }), steps: [{ t: 'attack', target: key, attack: 'atk:s' }] }); return T;
}

test('@quick MD-155: a zombie that saves stays up at 1 hit point, DC 5 and the damage, and it is told; one that does not falls', async () => {
  const T = table(); await T.swing(); expect(T.row().hp.cur).toBe(1); expect(T.row().dead).toBeFalsy(); expect(T.g.enc.down[T.key]).toBeFalsy(); expect(T.asked).toEqual([['Zombie 1', 'con', 13]]); expect(T.told(/should be down, and is not/)).toBe(1);
  const Q = table({ saves: false }); await Q.swing(); expect(Q.row().hp.cur).toBe(0); expect(Q.g.enc.down[Q.key]).toBeTruthy(); expect(Q.told(/should be down/)).toBe(0);
  const R = table({ hp: 20 }); await R.swing(); expect(R.row().hp.cur).toBe(12); expect(R.asked).toEqual([]);   // not about to fall: no save
});
test('@quick MD-155: no save against a critical hit or radiant damage, nor against the number the DM sets by hand', async () => {
  for (const o of [{ crit: true }, { type: 'radiant' }]) { const T = table(o); await T.swing(); expect(T.asked, JSON.stringify(o)).toEqual([]); expect(T.row().hp.cur).toBe(0); }
  const T = table(); changeHp(T.t, T.g, T.key, 'damage', 9, T.pd, true); expect(T.asked).toEqual([]); expect(T.row().hp.cur).toBe(0);
});
test('@quick MD-155: a boar fights on once, after a blow of 7 or less', async () => {
  const T = table({ foe: 'Boar', dmg: 7 }); await T.swing(); expect(T.row()).toMatchObject({ hp: { cur: 1 }, grit: { spent: true } }); expect(T.asked).toEqual([]); changeHp(T.t, T.g, T.key, 'damage', 3, T.pd, true, null, true, false); expect(T.row().hp.cur).toBe(0);
  const Q = table({ foe: 'Boar', dmg: 8 }); await Q.swing(); expect(Q.row().hp.cur).toBe(0);
});
test('@quick MD-155: a troll heals 10 as its turn begins, once, never over its maximum, and not after fire; at 0 it stays down', () => {
  const T = table({ foe: 'Troll', hp: 40, max: 84, first: 'm' }), tick = X => tickHardy(X.t, X.g, X.pd); expect(T.g.enc.order[T.g.enc.turn]).toBe(T.key);
  tick(T); tick(T); expect(T.row().hp.cur).toBe(50); expect(cleanRow(T.row()).grit).toEqual(T.row().grit);   // kept through a reload: not twice in a turn
  const Q = table({ foe: 'Troll', hp: 80, max: 84, first: 'm' }); tick(Q); expect(Q.row().hp.cur).toBe(84);
  const F = table({ foe: 'Troll', hp: 40, max: 84, first: 'm' }); applyHit(F.t, F.g, { spell: 'Fire Bolt', save: 'dex', dmg: '1d10', type: 'fire', saves: { [F.key]: false }, auto: true }, F.key, 6, F.pd); expect(F.row().hp.cur).toBe(34); tick(F); tick(F); expect(F.row().hp.cur).toBe(34); expect(F.row().grit.quelled).toBeFalsy();   // one turn only
  const D = table({ foe: 'Troll', hp: 0, max: 84, first: 'm' }); tick(D); expect(D.row().hp.cur).toBe(0);
});
test('@quick MD-155: players are not told how much a troll heals, unless the house rule says so', () => {
  const T = table({ foe: 'Troll', hp: 40, max: 84, first: 'm' }); tickHardy(T.t, T.g, T.pd); const e = (T.g.events || []).filter(x => x.k === 'heal'); expect(e).toHaveLength(1); expect(JSON.stringify(e)).not.toMatch(/"n":|\b10\b/);
});
test('@quick MD-155: whoever strikes a salamander from close by takes fire; from afar nobody does', async () => {
  const T = table({ foe: 'Salamander', hp: 90, max: 90 }); await T.swing(); expect(T.told(/fire from touching Salamander 1/)).toBe(1); expect(Object.values(T.g.fx || {}).flat().some(f => f.key === 'c:a' && f.kind === 'damage' && f.n > 0), JSON.stringify(T.g.fx)).toBe(true);   // another player's: their phone takes it off
  const M = table({ foe: 'Salamander', hp: 90, max: 90, whose: 'dm' }); await M.swing(); expect(M.pd.bag.characters[0].hp.cur).toBeLessThan(30);
  const Q = table({ foe: 'Salamander', hp: 90, max: 90, ranged: true, at: 5 }); await Q.swing(); expect(Q.told(/touching/)).toBe(0); expect(Q.pd.bag.characters[0].hp.cur).toBe(30);
});
test('@quick MD-155: a hit from a player\'s own phone carries what the DM\'s device needs, and only for a creature with such a trait', () => {
  const T = table({ hp: 5 }); expect(marks(T.g, 'm:Zombie 1', ['radiant'])).toEqual({ bane: true }); expect(marks(T.g, 'm:Goblin 1', ['fire'], { crit: true, close: true })).toEqual({}); expect(marks(T.g, 'm:Azer 1', ['cold'], { close: true })).toEqual({ sear: true });
  expect(T.red('g/hit', { key: 'c:a', target: T.key, n: 8, bane: true }, 'p1')).toBe(true); tickHits(T.t, T.g, true, T.pd); expect(T.asked).toEqual([]); expect(T.row().hp.cur).toBe(0);
  const Q = table({ hp: 5 }); Q.red('g/hit', { key: 'c:a', target: Q.key, n: 8 }, 'p1'); tickHits(Q.t, Q.g, true, Q.pd); expect(Q.row().hp.cur).toBe(1);
});
test('@quick MD-155: every name in the list is a monster of the book, each rule set answers, and the tracker keeps the marks', () => {
  for (const n of ['Zombie', 'Ogre Zombie', 'Boar', 'Giant Boar', 'Wereboar', 'Oni', 'Shield Guardian', 'Troll', 'Vampire', 'Vampire Spawn', 'Azer', 'Salamander', 'Remorhaz', 'Fire Elemental', 'Black Pudding']) { expect(hardy5e(n), n).toBeTruthy(); expect(P.monsters.some(m => m.name === n || m.name.startsWith(n + ',')), n).toBe(true); }
  expect([hardy5e('Goblin'), hardy5e('constructor'), hardyPf('Zombie')]).toEqual([null, null, null]); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.threat.hardy).toBe('function');
  expect(cleanRow({ name: 'Troll 1', total: 9, grit: { spent: true, quelled: true, at: '1|2' } }).grit).toEqual({ spent: true, quelled: true, at: '1|2' });
});
const hurtIt = (T, n, bane = false) => changeHp(T.t, T.g, T.key, 'damage', n, T.pd, true, null, true, bane), tickIt = T => tickHardy(T.t, T.g, T.pd, () => .5), heads = T => headsOf(T.g, T.key, T.row());
test('@quick MD-192: a hydra loses a head with 25 damage in one turn, once a turn, and bites with what it has left', () => {
  const T = table({ foe: 'Hydra', hp: 172, max: 172 }), bites = () => meOf(T.g, T.key, T.pd).multi[0].length; expect([heads(T), bites()]).toEqual([5, 5]);
  hurtIt(T, 24); expect(heads(T)).toBe(5); hurtIt(T, 1); expect([heads(T), bites()]).toEqual([4, 4]); hurtIt(T, 30); expect(heads(T), 'one a turn').toBe(4); expect(T.told(/loses a head: 4 left/)).toBe(1); expect(cleanRow(T.row()).grit).toEqual(T.row().grit);
  T.red('g/endturn'); hurtIt(T, 24); expect(heads(T), 'a new turn counts anew').toBe(4);
});
test('@quick MD-192: at the end of its turn two heads grow for each one lost, with 10 HP each; not after fire', () => {
  for (const [bane, want, hp] of [[false, 6, 172 - 30 + 20], [true, 4, 172 - 30]]) {
    const T = table({ foe: 'Hydra', hp: 172, max: 172 }); hurtIt(T, 30, bane); tickIt(T); T.red('g/endturn'); tickIt(T); tickIt(T); expect(heads(T), 'not before its turn is over').toBe(4); T.red('g/endturn'); tickIt(T); tickIt(T); expect([heads(T), T.row().hp.cur]).toEqual([want, hp]); expect(T.told(/grows 2 new heads: 6 now/)).toBe(bane ? 0 : 1);
    if (bane) { hurtIt(T, 5); T.red('g/endturn'); tickIt(T); T.red('g/endturn'); tickIt(T); expect(heads(T), 'a head burned off stays off').toBe(4); }
  }
  expect(marks(table({ foe: 'Hydra' }).g, 'm:Hydra 1', ['fire'])).toEqual({ bane: true });
});
test('@quick MD-192: with its last head the hydra dies, whatever it had left', () => {
  const T = table({ foe: 'Hydra', hp: 100, max: 172 }); T.row().grit = { heads: 1 }; hurtIt(T, 25); expect(T.row()).toMatchObject({ dead: true, hp: { cur: 0 } }); expect(T.g.enc.down[T.key]).toBeTruthy();
});
test('@quick MD-192: a balor burns whoever is within 5 feet as its turn begins, once; not from farther off', () => {
  const T = table({ foe: 'Balor', hp: 262, max: 262, first: 'm', whose: 'dm' }), hp = X => X.pd.bag.characters[0].hp.cur; tickIt(T); tickIt(T); expect(T.told(/from the Fire Aura of Balor 1/)).toBe(1); expect(hp(T)).toBeLessThan(30);
  const F = table({ foe: 'Balor', hp: 262, max: 262, first: 'm', whose: 'dm', at: 6 }); tickIt(F); expect(hp(F)).toBe(30);
  const O = table({ foe: 'Balor', hp: 262, max: 262, whose: 'dm' }); tickIt(O); expect(hp(O), 'not in the turn of another').toBe(30);
});
test('@quick MD-192: the lost head is told after the blow that took it', async () => {
  const T = table({ foe: 'Hydra', hp: 172, max: 172, dmg: 30 }); await T.swing(); const e = T.g.events, hit = e.findIndex(x => /hits Hydra 1/.test(JSON.stringify(x))), off = e.findIndex(x => /loses a head/.test(x.w || '')); expect(hit).toBeGreaterThanOrEqual(0); expect(off).toBeGreaterThan(hit);
});
