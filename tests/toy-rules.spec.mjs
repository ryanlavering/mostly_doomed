// MD-15, step 3 of docs/design/rule-sets.md: the ?debug `toy` rule set plays with table parts of its own (src/rulesets/toy/): three actions a turn (moving costs one), no armor class
// (an attack hits on 10 or more), no death saves (at 0 HP a creature is out), three conditions of its own and a grid that counts a diagonal as two squares.
// Whole seeded fights over the real reducer (src/table/pd-game.js), played by the table's own bot loop on the DM's device.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { tickBots } from '../src/table/botrun.js';
import { tickCast } from '../src/table/castrun.js';
import { gap, distOf } from '../src/table/range.js';
import { findPath } from '../src/map/path.js';
import { rulesetOfTable, TABLE_RULES } from '../src/rulesets/index.js';

const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const tick = () => new Promise(r => setTimeout(r, 1));
const ctx = { host: 'dm', isActive: () => true };
const room = () => { const m = makeMap(12, 8); for (let y = 0; y < 8; y++) if (y !== 3 && y !== 4) setKind(m, 6, y, 'w'); setKind(m, 3, 2, 'h'); return encode(m); };

/** A table of one device (the DM's); `log` keeps every op with whether it was taken. */
function table() {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, log: [], meta: { roomId: 'toy' }, emit() {},
    view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }),
    submit(k, d = {}, a = 'dm') { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a, s: ++t.n }, ctx); t.log.push({ k, d, ok: t.g !== was, g: t.g }); return t.g !== was; } };
  return t;
}

/* ---------- a whole fight ---------- */
// Everybody has an armor class of 30: no d20 of 5e would reach it, so any hit under it shows that nobody asks.
const HERO = {
  brawler: { hp: 30, atk: [{ key: 'atk:club', label: 'Club attack', reach: 5, bonus: 2, damageKey: 'dmg:club', dice: '1d8+4', type: 'bludgeoning' }] },
  runt: { hp: 4, atk: [{ key: 'atk:stick', label: 'Stick attack', reach: 5, bonus: 1, damageKey: 'dmg:stick', dice: '1d4', type: 'bludgeoning' }] },
};
const FOE = {
  Rat: { hp: 8, ac: 30, speed: 30, mods: { dex: 2 }, attacks: [{ name: 'Bite', toHit: 2, damage: '1d4+1', reach: 5 }] },
  Troll: { hp: 90, ac: 30, speed: 30, mods: { dex: 0 }, attacks: [{ name: 'Fist', toHit: 6, damage: '2d8+6', reach: 5 }] },
};

function device(party, foes, R) {
  const d = n => 1 + Math.floor(R() * n), roll = expr => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); let s = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) s += d(+m[2]); return s; };
  const chars = party.map(([id, kind]) => ({ id, name: id, system: 'toy', level: 1, hp: { cur: HERO[kind].hp, max: HERO[kind].hp }, stats: {}, kind }));
  const of = id => chars.find(c => c.id === id);
  return { bag: { characters: chars, init: { rows: foes.map(([name, base]) => ({ name, ac: FOE[base].ac, hp: { cur: FOE[base].hp, max: FOE[base].hp } })) } }, save() {},
    monsterInfo: n => FOE[n] && structuredClone(FOE[n]),
    attacksOf: id => HERO[of(id).kind].atk.map(({ dice, ...a }) => ({ ...a })),
    rollAttack(id, key, o = {}) {
      const at = HERO[of(id).kind].atk.find(a => a.key === key);
      if (at) { const r1 = d(20), r2 = !!o.adv === !!o.dis ? r1 : d(20), n = o.adv && !o.dis ? Math.max(r1, r2) : Math.min(r1, r2); return { ok: true, total: n + at.bonus, nat20: n === 20, nat1: n === 1 }; }
      const a = HERO[of(id).kind].atk.find(x => x.damageKey === key); return a ? { ok: true, total: roll(a.dice) } : { ok: false };
    },
    healFor: () => ({ kind: 'none' }),
    healChar(id, n) { const c = of(id); c.hp.cur = Math.min(c.hp.max, Math.max(0, c.hp.cur) + n); return true; },
  };
}

/** `daze`: the DM dazes that creature once the fight runs. */
async function fight({ party, foes, seed, daze = '' }) {
  const t = table(), R = seeded(seed), real = Math.random, wall = Date.now;
  let clock = 1e6;
  Math.random = seeded(seed * 7 + 1); Date.now = () => clock;
  try {
    const pd = device(party, foes, R), state = {}, said = [];
    expect(t.submit('g/rules', { id: 'toy' })).toBe(true);
    t.submit('g/map', { enc: room(), label: 'Toy' });
    t.g = { ...t.g, allow: { ...t.g.allow, flee: 'off' } };   // the vote to flee (MD-53) is the game's, not the rules', and its way out is found by a pane
    for (const c of pd.bag.characters) expect(t.submit('g/seat', { card: { cid: c.id, name: c.name, rules: 'toy', level: 1, hp: { ...c.hp }, ac: 30, speed: 30, conds: [] } }), c.id).toBe(true);
    pd.bag.characters.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.id, x: 4, y: 2 + i }));
    foes.forEach(([name], i) => t.submit('g/place', { key: 'm:' + name, x: 8 + (i % 2), y: 1 + i }));
    t.submit('g/enc', {});
    let dazed = false;
    for (let i = 0; i < 300 && !(t.g.enc && (t.g.enc.report || t.g.enc.defeat)); i++) {
      const g = t.g; clock += 1000;
      if (g.enc.phase === 'rolling') t.submit('g/init', { rolls: Object.keys(g.pos).map(k => ({ key: k, total: 1 + Math.floor(R() * 20) })) });
      else {
        if (daze && !dazed && g.pos[daze]) dazed = t.submit('g/cond', { key: daze, name: 'dazed', on: true });
        tickBots(t, t.g, pd, state, { autoMonsters: true, delay: 0, biteWait: 0, say: (x, own, ev) => { said.push(x); if (t.g.enc && !own) t.submit('g/elog', { text: x, ...(ev !== undefined ? { ev } : {}) }); }, rng: R }); await tick(); await tick(); tickCast(t, t.g, 'dm', true, pd); await tick();
      }
    }
    tickBots(t, { ...t.g, enc: null }, pd, {}, { delay: 0, rng: () => 0 });   // the loop's counts for this fight go with it
    const events = new Map(); for (const x of t.log) for (const e of x.g.events || []) events.set(e.id, e);
    return { t, pd, said, events: [...events.values()], trace: t.log.map(x => `${x.k} ${JSON.stringify(x.d)} ${x.ok}`).join('\n') };
  } finally { Math.random = real; Date.now = wall; }
}

/** What holds in every toy fight. */
function toyThroughout({ t, events }) {
  expect(t.g.rules).toBe('toy');
  for (const x of t.log) {
    for (const [k, v] of Object.entries(x.g.dying || {})) expect([v.st, v.s, v.f, v.due], `${k} rolls no death saves`).toEqual(['stable', 0, 0, false]);
    for (const [k, u] of Object.entries((x.g.enc || {}).acts || {})) expect([u.used <= 3, u.action === (u.used >= 3)], `${k}: three actions`).toEqual([true, true]);
  }
  expect(t.log.filter(x => ['g/dsave', 'g/dfail', 'g/react'].includes(x.k))).toEqual([]);
  expect(events.filter(e => ['dsave', 'crit'].includes(e.k))).toEqual([]);
  // the die badge of a blow is the total: 10 or more hits, whatever the armor
  for (const e of events) if (['hit', 'shot'].includes(e.k)) expect(e.d).toBeGreaterThanOrEqual(10); else if (e.k === 'miss') expect(e.d).toBeLessThan(10);
}

const WON = { party: [['ada', 'brawler'], ['bo', 'brawler'], ['cy', 'brawler']], foes: [['Rat 1', 'Rat'], ['Rat 2', 'Rat'], ['Rat 3', 'Rat']], seed: 5, daze: 'm:Rat 1' };
const LOST = { party: [['ada', 'runt'], ['bo', 'runt']], foes: [['Troll 1', 'Troll'], ['Troll 2', 'Troll']], seed: 9 };

test('@quick toy: a whole fight from start to victory', async () => {
  const a = await fight(WON), { t, events, said } = a;
  expect([t.g.enc.phase, t.g.enc.report && t.g.enc.report.foes.length, !!t.g.enc.defeat]).toEqual(['free', 3, false]);
  toyThroughout(a);
  expect(events.filter(e => e.k === 'hit').length).toBeGreaterThan(0);
  expect(events.filter(e => e.k === 'miss').length).toBeGreaterThan(0);
  expect(said.filter(x => /dashes|disengages/.test(x)), 'its own word for a second move').toEqual([]);
  expect(said.some(x => /Rat 1 is dazed and can do nothing/.test(x)), 'its own condition').toBe(true);
  const moved = t.log.filter(x => x.k === 'g/move' && x.ok && x.g.enc && x.g.enc.phase === 'combat');
  expect(moved.length).toBeGreaterThan(0);
  expect(moved.every(x => x.g.enc.acts[x.d.key].used >= 1), 'moving costs an action').toBe(true);
  expect((await fight(WON)).trace, 'the same seed plays the same fight').toBe(a.trace);
});

test('@quick toy: a whole fight that is lost: at 0 HP they are simply out', async () => {
  const a = await fight(LOST), { t, events } = a;
  expect([t.g.enc.phase, !!t.g.enc.defeat]).toEqual(['combat', true]);
  expect(Object.keys(t.g.dying).sort()).toEqual(['c:ada', 'c:bo']);
  expect(events.filter(e => e.k === 'down' && e.w === 'is out of the fight').length).toBe(2);
  toyThroughout(a);
  expect(t.submit('g/enc', { stop: true })).toBe(true);
  expect([t.g.enc, Object.values(t.g.dying).map(x => x.st)]).toEqual([null, ['stable', 'stable']]);
});

/* ---------- the turn, one op at a time ---------- */
function ready(rules = 'toy') {
  const t = table();
  t.submit('g/rules', { id: rules });
  t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'T' });
  t.submit('g/seat', { card: { cid: 'a', name: 'Ada', rules, level: 1, hp: { cur: 9, max: 9 }, speed: 30, conds: [] } });
  t.submit('g/place', { key: 'c:a', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Rat', x: 8, y: 5 });
  t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:a', total: 15 }, { key: 'm:Rat', total: 5 }] });
  return t;
}
const step = (t, x) => t.submit('g/move', { key: 'c:a', from: { x: t.g.pos['c:a'].x, y: 1 }, path: [{ x, y: 1 }] });
const acts = t => t.g.enc.acts['c:a'];

test('@quick toy: three actions a turn; the first move costs one, Hurry another; no reaction, no dodge', () => {
  const t = ready();
  expect([step(t, 2), acts(t).used]).toEqual([true, 1]);
  expect([step(t, 3), acts(t).used], 'the steps after it are part of the same move').toEqual([true, 1]);
  expect([t.submit('g/act', { key: 'c:a', act: 'disengage' }), t.submit('g/stance', { key: 'c:a', act: 'dodge' })]).toEqual([false, false]);
  expect([t.submit('g/act', { key: 'c:a', act: 'dash' }), acts(t).used, t.g.use['c:a'].dash]).toEqual([true, 2, true]);
  expect([t.submit('g/eact', { key: 'c:a', act: 'action', hand: true }), acts(t).used, acts(t).action]).toEqual([true, 3, true]);
  expect([t.submit('g/eact', { key: 'c:a', act: 'action' }), t.submit('g/eact', { key: 'c:a', act: 'bonus' })]).toEqual([false, false]);
  expect([t.submit('g/eact', { key: 'c:a', act: 'action', undo: true }), acts(t).used, acts(t).action]).toEqual([true, 2, false]);
});

test('@quick toy: with its actions used nobody moves; drawing a weapon takes one', () => {
  const t = ready();
  for (const item of ['axe', 'bow', 'net']) expect(t.submit('g/hand', { key: 'c:a', act: 'draw', item })).toBe(true);
  expect(acts(t).used).toBe(3);
  expect([t.submit('g/hand', { key: 'c:a', act: 'draw', item: 'cup' }), step(t, 2), t.g.pos['c:a'].x]).toEqual([false, false, 1]);
  expect(t.submit('g/hand', { key: 'c:a', act: 'drop', item: 'axe' }), 'dropping is free').toBe(true);
});

test('@quick toy: its conditions, and no others', () => {
  const t = ready();
  expect(t.submit('g/cond', { key: 'c:a', name: 'prone', on: true })).toBe(false);
  expect(t.submit('g/cond', { key: 'c:a', name: 'dazed', on: true })).toBe(true);
  expect([step(t, 2), t.submit('g/eact', { key: 'c:a', act: 'action' })]).toEqual([false, false]);
  expect(t.submit('g/cond', { key: 'c:a', name: 'dazed', on: false })).toBe(true);
  expect(step(t, 2)).toBe(true);
});

test('@quick toy: a diagonal is two squares, for the gap and for the way there, because both ask the table\'s rules', () => {
  const g = ready().g, a = { x: 1, y: 1 }, b = { x: 3, y: 3 };
  expect([gap(a, b, distOf(g)), gap(a, b)]).toEqual([20, 10]);
  expect(distOf({ rules: 'pf9' }), 'rules not known here: the map is still measured').toBe(distOf(null));
  const way = D => findPath(makeMap(8, 8), a, b, [], '555', 0, undefined, D).ft;
  expect([way(distOf(g)), way(distOf(null))]).toEqual([20, 10]);
});

test('@quick toy: its table parts are its own and pure; 5e moves as before', () => {
  for (const part of ['check', 'turn', 'down', 'conditions', 'distance']) {
    expect(rulesetOfTable({ rules: 'toy' })[part], part).not.toBe(TABLE_RULES['5e'][part]);
    expect(readFileSync(new URL(`../src/rulesets/toy/${part}.js`, import.meta.url), 'utf8'), part).not.toMatch(/^\s*import\b|^export[^\n]*\bfrom\s*['"]/m);
  }
  const t = ready('5e');
  expect([step(t, 2), t.g.enc.acts['c:a'], t.g.use['c:a'].paid]).toEqual([true, undefined, undefined]);
});
