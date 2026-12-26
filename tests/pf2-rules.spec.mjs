// MD-114: the second edition's rules at the table (src/rulesets/pf2/): three actions, a harder roll for each further Strike, four degrees of success, dying 1 to 4, diagonals by turns.
// The creatures here are made up for the test. Whole seeded fights over the real reducer, played by the table's own bot loop.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { tickBots } from '../src/table/botrun.js';
import { gap, distOf } from '../src/table/range.js';
import { findPath } from '../src/map/path.js';
import { rulesetOfTable, TABLE_RULES } from '../src/rulesets/index.js';

const { check, turn, down, conditions, distance } = TABLE_RULES.pf2;
test('@quick MD-114: four degrees of success; a critical doubles all of the damage', () => {
  expect([28, 27, 18, 17, 9, 8, 7].map(n => check.degree(n, 18))).toEqual([2, 1, 1, 0, 0, -1, -1]);
  expect([check.degree(17, 18, true), check.degree(18, 18, true), check.degree(18, 18, false, true), check.degree(30, 18, false, true), check.degree(5, 18, true)]).toEqual([1, 2, 0, 1, 0]);
  expect([check.hits(17, 18, true, false), check.critHit(17, 18, true), check.critHit(28, 18, false), check.critHit(20, 18, true), check.hits(18, 18, false, true)]).toEqual([true, false, true, true, false]);
  expect(['1d8+4', '2d6', '1d4-1'].map(check.critDice)).toEqual(['2d8+8', '4d6', '2d4-2']); expect([check.edgeBonus(true, false), check.edgeBonus(true, true), check.edgeBonus(false, true)]).toEqual([2, 0, -2]); expect([check.coverAc(0), check.coverAc(2), check.coverAc(5)]).toEqual([0, 2, 4]);
});
test('@quick MD-114: recovery checks: dying 1 to 4, better or worse by one, by two on a critical', () => {
  const at = f => ({ s: 0, f, st: 'dying' }), go = (f, n) => { const x = down.deathSave(at(f), n); return [x.f, x.st]; };
  expect([down.fallen(false).f, down.fallen(true).st]).toEqual([1, 'dead']);
  expect([go(1, 11), go(1, 10), go(2, 12), go(2, 11), go(3, 20), go(2, 1), go(3, 1), go(3, 12)]).toEqual([[0, 'stable'], [2, 'dying'], [1, 'dying'], [3, 'dying'], [1, 'dying'], [4, 'dead'], [4, 'dead'], [4, 'dead']]);
  expect([down.hurtDown(at(1), 2).f, down.hurtDown({ s: 0, f: 0, st: 'stable' }, 1).f, down.hurtDown(at(3), 1).st, down.massive(5, 40, 20), down.massive(5, 39, 20)]).toEqual([3, 1, 'dead', true, false]);
});
test('@quick MD-114: the second diagonal is 10 ft; further Strikes are harder, with an agile weapon less so', () => {
  expect([[1, 1], [2, 2], [3, 3], [4, 1], [0, 3]].map(([x, y]) => distance.feet(x, y))).toEqual([5, 15, 20, 20, 15]); expect(gap({ x: 1, y: 1 }, { x: 3, y: 3 }, distOf({ rules: 'pf2' }))).toBe(15);
  expect(findPath(makeMap(9, 9), { x: 1, y: 1 }, { x: 5, y: 5 }, [], '555', 0, undefined, distance).ft).toBe(30);
  expect([0, 1, 2, 3].map(n => turn.strikePenalty(n))).toEqual([0, -5, -10, -10]); expect([0, 1, 2].map(n => turn.strikePenalty(n, true))).toEqual([0, -4, -8]);
  expect(conditions.edges({ name: 'A', conds: ['frightened'] }, { name: 'B', conds: ['off-guard'] })).toEqual({ adv: ['B is off-guard'], dis: ['A is frightened'] });
});
test('@quick MD-114: its parts import nothing and are its own', () => {
  for (const part of ['check', 'turn', 'down', 'conditions', 'distance']) { expect(rulesetOfTable({ rules: 'pf2' })[part]).not.toBe(TABLE_RULES['5e'][part]); expect(readFileSync(new URL(`../src/rulesets/pf2/${part}.js`, import.meta.url), 'utf8'), part).not.toMatch(/^\s*import\b|^export[^\n]*\bfrom\s*['"]/m); }
});

/* ---------- whole fights ---------- */
const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, tick = () => new Promise(r => setTimeout(r, 1)), ctx = { host: 'dm', isActive: () => true };
function table() {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, log: [], meta: { roomId: 'pf2' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }),
    submit(k, d = {}, a = 'dm') { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a, s: ++t.n }, ctx); t.log.push({ k, d, ok: t.g !== was, g: t.g }); return t.g !== was; } };
  return t;
}
const HERO = { blade: { hp: 22, atk: { key: 'atk:sword', label: 'Sword attack', reach: 5, bonus: 9, damageKey: 'dmg:sword', dice: '1d8+4', type: 'slashing' } }, weak: { hp: 9, atk: { key: 'atk:stick', label: 'Stick attack', reach: 5, bonus: 2, damageKey: 'dmg:stick', dice: '1d4', type: 'bludgeoning' } } };
const FOE = { Snapper: { hp: 14, ac: 15, speed: 25, mods: {}, attacks: [{ name: 'Jaws', toHit: 6, damage: '1d6+1', reach: 5 }] }, Brute: { hp: 90, ac: 22, speed: 25, mods: {}, attacks: [{ name: 'Fist', toHit: 14, damage: '1d10+7', reach: 5 }] } };
async function fight({ party, foes, seed }) {
  const t = table(), R = seeded(seed), real = Math.random, wall = Date.now, d = n => 1 + Math.floor(R() * n); let clock = 1e6; Math.random = seeded(seed * 7 + 1); Date.now = () => clock;
  const roll = e => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(e); let s = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) s += d(+m[2]); return s; }, chars = party.map(([id, kind]) => ({ id, name: id, system: 'pf2', level: 1, hp: { cur: HERO[kind].hp, max: HERO[kind].hp }, stats: {}, kind })), of = id => chars.find(c => c.id === id), asked = [];
  const pd = { bag: { characters: chars, init: { rows: foes.map(([name, base]) => ({ name, ac: FOE[base].ac, hp: { cur: FOE[base].hp, max: FOE[base].hp } })) } }, save() {}, monsterInfo: n => FOE[n] && structuredClone(FOE[n]), attacksOf: id => { const { dice: _, ...a } = HERO[of(id).kind].atk; return [a]; },
    rollAttack(id, key, o = {}) { asked.push(o); const a = HERO[of(id).kind].atk; if (key === a.key) { const n = d(20); return { ok: true, total: n + a.bonus, nat20: n === 20, nat1: n === 1 }; } return { ok: true, total: roll(o.crit ? check.critDice(a.dice) : a.dice) }; }, healFor: () => ({ kind: 'none' }), healChar: () => true };
  try {
    const state = {}, said = []; expect(t.submit('g/rules', { id: 'pf2' })).toBe(true); const m = makeMap(14, 8); setKind(m, 6, 1, 's'); t.submit('g/map', { enc: encode(m), label: 'P' }); t.g = { ...t.g, allow: { ...t.g.allow, flee: 'off' } };
    for (const c of chars) expect(t.submit('g/seat', { card: { cid: c.id, name: c.name, rules: 'pf2', level: 1, hp: { ...c.hp }, ac: 17, speed: 25, conds: [] } })).toBe(true);
    chars.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.id, x: 2, y: 2 + i })); foes.forEach(([n], i) => t.submit('g/place', { key: 'm:' + n, x: 10, y: 2 + i })); t.submit('g/enc', {});
    for (let i = 0; i < 500 && !(t.g.enc && (t.g.enc.report || t.g.enc.defeat)); i++) { clock += 1000; if (t.g.enc.phase === 'rolling') t.submit('g/init', { rolls: Object.keys(t.g.pos).map(k => ({ key: k, total: d(20) })) }); else { tickBots(t, t.g, pd, state, { autoMonsters: true, delay: 0, biteWait: 0, say: (x, own, ev) => { said.push(x); if (t.g.enc && !own) t.submit('g/elog', { text: x, ...(ev !== undefined ? { ev } : {}) }); }, rng: R }); await tick(); await tick(); } }
    tickBots(t, { ...t.g, enc: null }, pd, {}, { delay: 0, rng: () => 0 });
    const events = new Map(); for (const x of t.log) for (const e of x.g.events || []) events.set(e.id, e); return { t, said, asked, events: [...events.values()], trace: t.log.map(x => `${x.k} ${JSON.stringify(x.d)} ${x.ok}`).join('\n') };
  } finally { Math.random = real; Date.now = wall; }
}
const turnsOf = t => { const m = new Map(); for (const x of t.log) for (const [k, u] of Object.entries((x.g.enc && x.g.enc.phase === 'combat' && x.g.enc.acts) || {})) m.set(`${x.g.enc.round}|${x.g.enc.turn}|${k}`, u); return [...m.values()]; };
const WON = { party: [['ada', 'blade'], ['bo', 'blade'], ['cy', 'blade']], foes: [['Snapper 1', 'Snapper'], ['Snapper 2', 'Snapper'], ['Snapper 3', 'Snapper']], seed: 7 }, LOST = { party: [['ada', 'weak'], ['bo', 'weak']], foes: [['Brute 1', 'Brute'], ['Brute 2', 'Brute']], seed: 9 };
test('@quick MD-114: a whole fight is won: three actions each, up to three Strikes, criticals by ten over', async () => {
  const a = await fight(WON), { t, events, asked } = a, turns = turnsOf(t); expect([t.g.enc.phase, t.g.enc.report && t.g.enc.report.foes.length]).toEqual(['free', 3]);
  expect(turns.every(u => u.used <= 3 && u.action === (u.used >= 3) && u.strikes <= u.used)).toBe(true); expect(turns.some(u => u.strikes === 3), 'somebody next to a foe strikes three times').toBe(true); expect(turns.some(u => u.used === 3 && u.strikes === 1), 'two Strides, or one and a draw, and a Strike').toBe(true); expect(turns.some(u => u.used === 3 && u.strikes === 2), 'a Stride and two Strikes').toBe(true);
  expect(events.some(e => e.k === 'crit')).toBe(true); expect(events.some(e => e.k === 'miss')).toBe(true); expect(asked.some(o => o.adv || o.dis), 'never a second die').toBe(false); expect(t.log.some(x => x.k === 'g/react')).toBe(false);
  expect((await fight(WON)).trace).toBe(a.trace);
});
test('@quick MD-114: a whole fight is lost: they are dying, by the second edition\'s count', async () => {
  const { t, events, said } = await fight(LOST); expect([t.g.enc.phase, !!t.g.enc.defeat]).toEqual(['combat', true]); expect(Object.keys(t.g.dying).length).toBe(2);
  for (const x of t.log) for (const v of Object.values(x.g.dying || {})) expect([v.s, v.f >= 0 && v.f <= 4, v.st === 'dead' ? v.f === 4 : v.f < 4]).toEqual([0, true, true]);
  expect([...said, ...events.map(e => e.w || '')].join(' ')).not.toMatch(/death sav| of 3/);
});
