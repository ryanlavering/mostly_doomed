// MD-166: what comes from being near a creature: Stench, a petrifying gaze, a fear aura, a dragon's Frightful Presence.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { TEXT } from '../src/monster-text.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { auras as auras5e } from '../src/rulesets/5e/threat.js';
import { auras as aurasPf } from '../src/rulesets/pf2/threat.js';
import { aurasDue } from '../src/table/aura.js';
import { tickBots } from '../src/table/botrun.js';
import { tickCast } from '../src/table/castrun.js';
import { condsIn } from '../src/table/stance.js';

/** Vex and Mira, both played by hand, and `foe` at `x`; Vex's turn comes first, then Mira's, then the foe's. `rolls`: what the saves come to. */
function table(foe, { x = 1, wall = false } = {}) {
  let n = 0; const m = `m:${foe} 1`, T = { m, asked: [], total: 1 }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  const map = makeMap(30, 8); if (wall) for (let y = 0; y < 8; y++) map.cells[y * 30 + 1] = 's';
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(map), label: 'T' });
  for (const [cid, name, y] of [['a', 'Vex', 0], ['b', 'Mira', 7]]) { red('g/card', { card: { cid, name, cls: 'Fighter', hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, 'p' + cid); red('g/place', { key: 'c:' + cid, x: 0, y }); }
  red('g/place', { key: m, x, y: 0 }); red('g/enc'); red('g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'c:b', total: 15 }, { key: m, total: 9 }] });
  T.pd = { bag: { characters: [], init: { rows: [{ name: m.slice(2), ac: 12, total: 9, hp: { cur: 50, max: 50 } }] } }, save() {}, charOps: { find: () => null }, attacksOf: () => [], monsterInfo: () => ({}) };
  T.t = { meta: { roomId: 'r' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red; const state = {};
  T.due = () => aurasDue(T.g).map(d => d.key); T.tick = () => { tickBots(T.t, T.g, T.pd, state, { delay: 1e6 }); tickCast(T.t, T.g, 'dm', true, T.pd); };
  /** The aura's saves are laid, and come out as `total`. Whom it asked. */
  T.ask = total => { T.tick(); const open = T.g.tpl.filter(e => e.saves[e.on] === undefined); for (const e of open) red('g/tplsave', { id: e.id, key: e.on, ok: total >= e.dc, n: total }); T.tick(); return open.map(e => e.on); };
  T.next = () => red('g/endturn', { key: T.g.enc.order[T.g.enc.turn], tid: T.g.enc.round * 100 + T.g.enc.turn }); T.has = k => condsIn(T.g, k); return T;
}
const round = T => { for (let i = 0; i < 3; i++) T.next(); };

test('@quick MD-166: the list says what the stat blocks say; every rule set answers', () => {
  for (const [n, t] of Object.entries(TEXT)) for (const [what, says] of [...(t.traits || []), ...(t.actions || [])]) {
    const A = auras5e(n), meant = /^(Stench|Fear Aura|Horrific Appearance|Petrifying Gaze|Frightful Presence)/.test(what); if (!meant) continue;
    if (!A) { expect(/start/.test(says) && /feet/.test(says) && /saving throw/.test(says), `${n}: ${what}`).toBe(false); continue; }
    expect([what.startsWith(A.name), says.includes(`within ${A.r} feet`), +/DC (\d+)/.exec(says)[1], says.toLowerCase().includes({ con: 'constitution', wis: 'wisdom' }[A.save]), says.includes(A.cond), !!A.brief, !!A.spares], n).toEqual([true, true, A.dc, true, true, /until the start of its next turn/.test(says) && !A.sight, /is immune to/.test(says)]);
  }
  for (const n of ['Ghast', 'Hezrou', 'Sea Hag', 'Basilisk', 'Medusa', 'Pit Fiend', 'Tarrasque', 'Adult Red Dragon', 'Ancient Gold Dragon']) expect(auras5e(n), n).toBeTruthy();
  expect([auras5e('Goblin'), auras5e('constructor'), aurasPf('Ghast')]).toEqual([null, null, null]); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.threat.auras).toBe('function');
});
test('@quick MD-166: a ghast stinks at the start of a turn beside it: poisoned until the next one, and then a new save', () => {
  const T = table('Ghast'); expect(T.ask(3)).toEqual(['c:a']); expect(T.has('c:a')).toContain('poisoned'); expect(T.ask(3)).toEqual([]);   // once a turn
  T.next(); expect(T.ask(3)).toEqual([]); expect(T.has('c:a')).toContain('poisoned');   // Mira is far away
  T.next(); T.next(); expect(T.has('c:a')).not.toContain('poisoned'); expect(T.ask(18)).toEqual(['c:a']); expect(T.has('c:a')).not.toContain('poisoned');
  round(T); expect(T.ask(3)).toEqual([]);   // who has withstood it is spared
  const G = table('Goblin'); expect(G.ask(3)).toEqual([]);
});
test('@quick MD-166: a basilisk turns to stone in two steps, a medusa at once when the save is bad enough', () => {
  const B = table('Basilisk', { x: 5 }); expect(B.ask(1)).toEqual(['c:a']); expect(B.has('c:a')).toEqual(['restrained']);
  B.next(); expect(B.ask(1)).toEqual([]); B.next(); B.next(); expect(B.ask(1)).toEqual([]); B.next(); expect(B.ask(1)).toEqual(['c:a']); expect(B.has('c:a')).toEqual(['petrified']);   // at the end of the next turn
  B.next(); B.next(); expect(B.ask(1)).toEqual([]);   // stone is not asked again
  const M = table('Medusa', { x: 5 }); M.ask(9); expect(M.has('c:a')).toEqual(['petrified']); const N = table('Medusa', { x: 5 }); N.ask(10); expect(N.has('c:a')).toEqual(['restrained']);
  round(N); N.next(); expect(N.ask(20)).toEqual(['c:a']); expect(N.has('c:a')).toEqual([]);
  const H = table('Sea Hag', { x: 5 }); expect(H.ask(1)).toEqual(['c:a']); H.next(); expect(H.ask(20)).toEqual(['c:a']); expect(H.has('c:a')).toEqual([]); H.next(); H.next(); expect(H.due()).toEqual([]);   // over at the end of the same turn, and then for good
});
test('@quick MD-166: a gaze needs a clear line and open eyes, and a creature that is itself', () => {
  expect(table('Medusa', { x: 5, wall: true }).due()).toEqual([]); expect(table('Medusa', { x: 12 }).due()).toEqual([]); expect(table('Medusa', { x: 5 }).due()).toEqual(['c:a']);
  for (const [key, name] of [['c:a', 'blinded'], [null, 'blinded'], [null, 'stunned']]) { const T = table('Medusa', { x: 5 }); T.red('g/cond', { key: key || T.m, name, on: true }); expect(T.due(), name).toEqual([]); }
  const D = table('Ghast'); D.red('g/cond', { key: D.m, name: 'stunned', on: true }); expect(D.due()).toEqual(['c:a']);   // it stinks all the same
});
test('@quick MD-166: a dragon frightens everybody as its turn begins, each of them once in a fight', () => {
  const T = table('Adult Red Dragon', { x: 9 }); expect(T.ask(1)).toEqual([]); T.next(); T.next(); expect(T.ask(1).sort()).toEqual(['c:a', 'c:b']); expect(T.has('c:a')).toEqual(['frightened']); expect(T.has('c:b')).toEqual(['frightened']);
  T.next(); T.next(); expect(T.ask(25)).toEqual(['c:a']); expect(T.has('c:a')).toEqual([]); T.next(); T.ask(1); T.next(); T.next(); T.next(); expect(T.due()).toEqual([]);
});
test('@quick MD-166: a player cannot lay one, and an undo asks again', () => {
  const T = table('Ghast'), was = T.g; T.red('g/tpl', { shape: 'cube', x: 0, y: 0, dir: 0, size: 5, by: 'c:a', spell: 'Stench', save: 'con', dc: 10, on: 'c:a', cond: 'poisoned', brief: true, aura: 'Stench|m:Ghast 1', spares: true }, 'pa');
  expect(T.g.enc.auras).toBeUndefined(); T.g = was; T.ask(18); expect(T.due()).toEqual([]); T.g = was; expect(T.due()).toEqual(['c:a']);
});
