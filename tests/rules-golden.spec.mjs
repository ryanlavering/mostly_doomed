// MD-15: the safety net for moving the table's 5e rules into src/rulesets/5e/. Whole seeded fights (the DM's bot loop over the real reducer) and a scripted list of every rule op,
// compared state by state with what the code did before the move: a hash over every state, the bags and what was said. A difference means a rule changed, a seeded roll moved or a text moved.
// GOLD=1 writes the fixture anew: only for a change of behaviour that is meant. On a mismatch the whole trace is in test-results/golden/.
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { tickBots, hurt, critDice } from '../src/table/botrun.js';
import { tickCast } from '../src/table/castrun.js';
import { handCost, reactionSpent } from '../src/table/encounter.js';
import { allySave, vitalWords } from '../src/table/npc.js';
import { takes } from '../src/table/burst.js';
import { saveHow, edges, cannot, slowed, helpless, standCost, halfSpeed, tired, failsSave, savesDue, stanceWords } from '../src/table/stance.js';
import { TABLE_CONDS, cleanMark, fromRider, gripWhy, marksOn, namesOn } from '../src/table/conds.js';
import { gap } from '../src/table/range.js';
import { stepCost, pathCost, findPath } from '../src/map/path.js';
import { after } from '../src/table/clock.js';
import { sharers, share, awardOf } from '../src/table/xp.js';
import { foeXp } from '../src/table/xppane.js';
import { scenesFor, xpGain } from '../src/table/trail.js';
import { rollCheck } from '../src/table/exam.js';
import { takeRest, tickRest, hd, hdRng } from '../src/table/restpane.js';

// One process for the whole file: with two, GOLD=1 wrote over each other's entries and lost some.
test.describe.configure({ mode: 'default' });
const FILE = new URL('fixtures/rules-golden.json', import.meta.url), WRITE = !!process.env.GOLD;
const gold = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const tick = () => new Promise(r => setTimeout(r, 1));
const ctx = { host: 'dm', isActive: () => true };

function compare(name, trace, counts) {
  const got = { hash: createHash('sha256').update(trace.join('\n')).digest('hex'), steps: trace.length, counts };
  if (WRITE) { gold[name] = got; writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(gold).sort()), null, 1) + '\n'); return; }
  if (!gold[name] || gold[name].hash !== got.hash) { mkdirSync('test-results/golden', { recursive: true }); writeFileSync(`test-results/golden/${name}.txt`, trace.join('\n')); }
  expect(got, `${name}: see test-results/golden/${name}.txt`).toEqual(gold[name]);
}

const room = () => { const m = makeMap(12, 8); for (let y = 0; y < 8; y++) if (y !== 3 && y !== 4) setKind(m, 6, y, 'w'); setKind(m, 3, 2, 'h'); return encode(m); };

/** A table of one device (the DM's) over the real reducer, every state kept. The score (MD-95) is no rule and is left out. */
function table(trace) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'gold' }, emit() {},
    view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }),
    submit(k, d = {}, a = 'dm') { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a, s: ++t.n }, ctx); trace.push(`${a} ${k} ${JSON.stringify(d)} ${t.g === was ? 'no' : JSON.stringify({ ...t.g, tally: undefined, lamps: undefined })}`); return t.g !== was; } };
  return t;
}

/* ---------- whole fights ---------- */
const HERO = {
  fighter: { cls: 'Fighter', hp: 28, ac: 16, atk: [{ key: 'atk:sword', label: 'Longsword attack', reach: 5, bonus: 5, damageKey: 'dmg:sword', dice: '1d8+3', type: 'slashing' }, { key: 'atk:javelin', label: 'Javelin attack', reach: 5, thrown: true, range: 30, long: 120, bonus: 5, damageKey: 'dmg:javelin', dice: '1d6+3', type: 'piercing' }] },
  cleric: { cls: 'Cleric', hp: 20, ac: 15, atk: [{ key: 'atk:mace', label: 'Mace attack', reach: 5, bonus: 4, damageKey: 'dmg:mace', dice: '1d6+2', type: 'bludgeoning' }] },
  ranger: { cls: 'Ranger', hp: 22, ac: 14, atk: [{ key: 'atk:bow', label: 'Longbow attack', reach: 5, ranged: true, range: 150, long: 600, bonus: 6, damageKey: 'dmg:bow', dice: '1d8+3', type: 'piercing' }] },
  wizard: { cls: 'Wizard', hp: 7, ac: 11, atk: [{ key: 'atk:staff', label: 'Staff attack', reach: 5, bonus: 2, damageKey: 'dmg:staff', dice: '1d6', type: 'bludgeoning' }] },
};
const FOE = {
  Goblin: { hp: 7, ac: 13, speed: 30, mods: { dex: 2 }, attacks: [{ name: 'Scimitar', toHit: 4, damage: '1d6+2', reach: 5 }] },
  Ghoul: { hp: 22, ac: 12, speed: 30, mods: { dex: 2 }, attacks: [{ name: 'Claws', toHit: 4, damage: '2d4+2', reach: 5, save: { ability: 'con', dc: 12 }, rider: 'DC 12 Constitution saving throw or be paralyzed for 1 minute. The target can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.' }] },
  Ogre: { hp: 59, ac: 11, speed: 40, mods: { dex: -1 }, attacks: [{ name: 'Greatclub', toHit: 6, damage: '2d8+4', reach: 5 }] },
  Wolf: { hp: 11, ac: 13, speed: 40, mods: { dex: 2 }, attacks: [{ name: 'Bite', toHit: 4, damage: '2d4+2', reach: 5, save: { ability: 'str', dc: 11 }, rider: 'DC 11 Strength saving throw or be knocked prone.' }] },
};

function device(party, foes, R) {
  const d = n => 1 + Math.floor(R() * n), roll = expr => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); let s = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) s += d(+m[2]); return s; };
  const chars = party.map(([id, kind]) => ({ id, name: id, class: HERO[kind].cls, level: 3, hp: { cur: HERO[kind].hp, max: HERO[kind].hp }, stats: { str: { base: 14 }, dex: { base: 14 }, wis: { base: 14 } }, kind }));
  const of = id => chars.find(c => c.id === id), crit = {};
  const rows = foes.map(([name, base]) => ({ name, ac: FOE[base].ac, hp: { cur: FOE[base].hp, max: FOE[base].hp } }));
  return { bag: { characters: chars, init: { rows } }, save() {},
    monsterInfo: n => FOE[n] && structuredClone(FOE[n]),
    attacksOf: id => HERO[of(id).kind].atk.map(({ dice, ...a }) => ({ ...a })),
    rollAttack(id, key, o = {}) {
      const at = HERO[of(id).kind].atk.find(a => a.key === key);
      if (at) { const r1 = d(20), r2 = !!o.adv === !!o.dis ? r1 : d(20), n = o.adv && !o.dis ? Math.max(r1, r2) : Math.min(r1, r2); crit[id] = n === 20; return { ok: true, total: n + at.bonus, nat20: n === 20, nat1: n === 1 }; }
      const a = HERO[of(id).kind].atk.find(x => x.damageKey === key); if (!a) return { ok: false };
      return { ok: true, total: roll(crit[id] || o.crit ? critDice(a.dice) : a.dice) };
    },
    rollSave(who, ability, o = {}) { const die = o.adv ? Math.max(d(20), d(20)) : d(20), total = die + 1; return { ok: true, die, total, pass: o.dc ? total >= o.dc : null }; },
    healFor: () => ({ kind: 'slot', left: 2 }), castHeal: () => ({ ok: true, level: 1 }),
    healChar(id, n) { const c = of(id); c.hp.cur = Math.min(c.hp.max, Math.max(0, c.hp.cur) + n); return true; },
  };
}

async function fight({ party, foes, seed, turns = 260 }) {
  const trace = [], t = table(trace), R = seeded(seed), real = Math.random, wall = Date.now;
  let clock = 1e6;   // what waits for a while waits for turns of this loop, not for the machine
  Math.random = seeded(seed * 7 + 1); Date.now = () => clock;
  try {
    const pd = device(party, foes, R), state = {}, said = [];
    t.submit('g/map', { enc: room(), label: 'Gold' });
    t.g = { ...t.g, allow: { ...t.g.allow, flee: 'off' }, cards: Object.fromEntries(pd.bag.characters.map((c, i) => ['seat' + i, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: 3, hp: { ...c.hp }, ac: HERO[c.kind].ac, speed: 30, conds: [] } }])) };
    pd.bag.characters.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.id, x: 4 + (i > 1 ? -1 : 0), y: 2 + i }));
    foes.forEach(([name], i) => t.submit('g/place', { key: 'm:' + name, x: 8 + (i % 2), y: 1 + i }));
    t.submit('g/enc', {});
    let still = 0, last = null, beaten = 0, stopped = false;
    for (let i = 0; i < turns && still < 12; i++) {
      const g = t.g; clock += 1000;
      if (g.enc && g.enc.phase === 'rolling') t.submit('g/init', { rolls: Object.keys(g.pos).map(k => ({ key: k, total: 1 + Math.floor(R() * 20) })) });
      else { tickBots(t, g, pd, state, { autoMonsters: true, delay: 0, biteWait: 0, say: (x, own, ev) => { said.push(x); if (t.g.enc && !own) t.submit('g/elog', { text: x, ...(ev !== undefined ? { ev } : {}) }); }, rng: R }); await tick(); await tick(); tickCast(t, t.g, 'dm', true, pd); await tick(); }
      still = t.g === last ? still + 1 : 0; last = t.g;
      if (!stopped && t.g.enc && t.g.enc.defeat && ++beaten > 3) { stopped = true; t.submit('g/enc', { stop: true }); still = 0; }   // the party is down: the fight is ended, and the saves go on
    }
    tickBots(t, { ...t.g, enc: null }, pd, {}, { delay: 0, rng: () => 0 });   // the module's counts for this fight go with it
    const g = t.g, all = trace.join('\n'), count = re => (all.match(re) || []).length;
    const events = new Map(); for (const line of trace) { const j = line.indexOf(' {"trail"'); if (j < 0) continue; for (const e of JSON.parse(line.slice(j + 1)).events || []) events.set(e.id, e); }
    const ev = [...events.values()], n = f => ev.filter(f).length;
    const counts = { crit: n(e => e.k === 'crit'), miss: n(e => e.k === 'miss'), dsave: n(e => e.k === 'dsave'), stable: n(e => e.k === 'dsave' && e.w === 'stable'), dead: Object.values(g.dying).filter(x => x.st === 'dead').length, dash: count(/g\/act \{[^}]*"act":"dash"/g), disengage: count(/g\/act \{[^}]*"act":"disengage"/g), reaction: count(/g\/react /g), dfail: count(/g\/dfail /g), lost: stopped ? 1 : 0, won: g.enc && g.enc.report ? 1 : 0 };
    trace.push(JSON.stringify(pd.bag), JSON.stringify(said));
    return { trace, counts };
  } finally { Math.random = real; Date.now = wall; }
}

const FIGHTS = {
  goblins: { party: [['ada', 'fighter'], ['bo', 'cleric'], ['cy', 'ranger']], foes: [['Goblin 1', 'Goblin'], ['Goblin 2', 'Goblin'], ['Goblin 3', 'Goblin'], ['Goblin 4', 'Goblin']], seed: 20 },
  ghouls: { party: [['ada', 'fighter'], ['bo', 'cleric'], ['cy', 'ranger'], ['di', 'wizard']], foes: [['Ghoul 1', 'Ghoul'], ['Ghoul 2', 'Ghoul'], ['Wolf 1', 'Wolf']], seed: 8 },
  wolves: { party: [['ada', 'fighter'], ['bo', 'cleric'], ['di', 'wizard']], foes: [['Wolf 1', 'Wolf'], ['Wolf 2', 'Wolf'], ['Wolf 3', 'Wolf']], seed: 34 },
  ogres: { party: [['ada', 'fighter'], ['bo', 'cleric'], ['di', 'wizard']], foes: [['Ogre 1', 'Ogre'], ['Ogre 2', 'Ogre']], seed: 12 },
  ogres2: { party: [['ada', 'fighter'], ['cy', 'ranger'], ['di', 'wizard']], foes: [['Ogre 1', 'Ogre'], ['Goblin 1', 'Goblin']], seed: 15 },
};

const totals = {};
for (const [name, setup] of Object.entries(FIGHTS)) test(`@quick golden fight: ${name}`, async () => {
  const a = await fight(setup);
  for (const [k, v] of Object.entries(a.counts)) totals[k] = (totals[k] || 0) + v;
  compare(name, a.trace, a.counts);
});

test('@quick the golden fights between them cover crits, misses, death saves, death, Dash, Disengage, reactions, a fight won and one lost', () => {
  const sum = {}; for (const n of Object.keys(FIGHTS)) for (const [k, v] of Object.entries((gold[n] || {}).counts || {})) sum[k] = (sum[k] || 0) + v;
  for (const k of ['crit', 'miss', 'dsave', 'dead', 'dash', 'disengage', 'reaction', 'dfail', 'lost', 'won']) expect(sum[k], k).toBeGreaterThan(0);
});

/* ---------- every rule op, scripted ---------- */
function scripted() {
  const trace = [], t = table(trace), note = (name, v) => trace.push(`= ${name} ${JSON.stringify(v)}`);
  t.submit('g/map', { enc: room(), label: 'Gold' });
  t.g = { ...t.g, cards: Object.fromEntries(['ada', 'bo', 'cy'].map((id, i) => ['p' + i, { card: { cid: id, name: id, hp: { cur: 9, max: 9 }, ac: 14, speed: 30, conds: [] } }])) };
  const where = { 'c:ada': [2, 3], 'c:bo': [2, 4], 'c:cy': [1, 1], 'm:Orc 1': [3, 3], 'm:Orc 2': [3, 4], 'm:Orc 3': [9, 3] };
  for (const [k, [x, y]] of Object.entries(where)) t.submit('g/place', { key: k, x, y });
  const base = t.g, fight = (turn = 0, more = {}) => { t.g = { ...base, enc: { phase: 'combat', n: 1, order: Object.keys(where), turn, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {}, ...more } }; };
  // the turn: action, bonus action, movement, reaction
  fight();
  for (const d of [{ key: 'c:ada', act: 'action' }, { key: 'c:ada', act: 'action' }, { key: 'c:ada', act: 'bonus', hand: true }, { key: 'c:ada', act: 'bonus', undo: true }, { key: 'c:ada', act: 'reaction' }, { key: 'c:bo', act: 'action' }]) t.submit('g/eact', d, 'p0');
  for (const act of ['dash', 'disengage']) { fight(); t.submit('g/act', { key: 'c:ada', act, tell: true }, 'p0'); t.submit('g/act', { key: 'c:ada', act }, 'p0'); t.submit('g/act', { key: 'c:ada', act: act === 'dash' ? 'disengage' : 'dash', bonus: true }, 'p0'); t.submit('g/move', { key: 'c:ada', from: { x: 2, y: 3 }, path: [{ x: 1, y: 3 }], tell: true }, 'p0'); }
  fight(); t.submit('g/act', { key: 'c:bo', act: 'dash' }); t.submit('g/act', { key: 'c:ada', act: 'fly' });
  fight(); t.submit('g/move', { key: 'c:ada', from: { x: 2, y: 3 }, path: [{ x: 1, y: 3 }] }, 'p0');   // two orcs' reach left: prompts
  for (const [i, o] of t.g.oa.entries()) { t.submit('g/react', { id: o.id, take: i === 0 }); note('spent', reactionSpent(t.g, o.reactor)); }
  t.submit('g/endturn', {}); t.submit('g/endturn', {}); t.submit('g/endturn', {}); note('spent', reactionSpent(t.g, 'm:Orc 1'));
  for (const d of [{ act: 'dodge' }, { act: 'dodge', bonus: true }, { act: 'hide', bonus: true, total: 20, dc: 10 }, { act: 'help', on: 'm:Orc 1' }, { act: 'ready', text: 'it moves', ft: 5 }, { act: 'jump' }]) {
    fight(); t.submit('g/stance', { key: 'c:ada', ...d }, 'p0'); note('after', [edges(t.g, 'm:Orc 1', 'c:ada'), saveHow(t.g, 'c:ada', 'dex').adv === true, saveHow(t.g, 'c:ada', 'str').adv === true]);
    t.submit('g/stance', { key: 'c:ada', act: 'dodge' }, 'p0'); t.submit('g/stance', { key: 'c:ada', act: 'dodge', bonus: true }, 'p0');
    t.submit('g/endturn', {}); t.submit('g/ready', { key: 'c:ada', act: 'go' }, 'p0'); note('spent', reactionSpent(t.g, 'c:ada'));
  }
  // weapons in hand: what a change costs
  for (const acts of [{}, { free: true }, { action: true }, { free: true, action: true }]) for (const act of ['draw', 'stow', 'drop']) for (const shield of [false, true]) {
    fight(0, { acts: { 'c:ada': acts } }); note('cost', handCost(t.g, 'c:ada', act, shield)); t.submit('g/hand', { key: 'c:ada', act, item: 'x1', name: 'Axe', shield }, 'p0'); }
  fight(1); note('cost', [handCost(t.g, 'c:ada', 'draw'), handCost(t.g, 'c:zed', 'draw'), handCost({ ...t.g, dying: { 'c:bo': { st: 'dying' } } }, 'c:bo', 'draw')]);
  // death saves: every die, three and three, the 1 and the 20
  const lie = (x, more = {}) => { fight(0, { down: { 'c:ada': true }, ...more }); t.g = { ...t.g, dying: { 'c:ada': x } }; };
  for (const s of [0, 2]) for (const f of [0, 1, 2]) for (const n of [1, 2, 9, 10, 19, 20]) { lie({ s, f, st: 'dying', due: true }); t.submit('g/dsave', { key: 'c:ada', n }, 'p0'); }
  lie({ s: 0, f: 0, st: 'dying', due: false }); t.submit('g/dsave', { key: 'c:ada', n: 5 }, 'p0'); t.submit('g/dsave', { key: 'c:ada', n: 21 });
  t.g = { ...base, dying: { 'c:ada': { s: 1, f: 1, st: 'dying', due: true } } }; for (const n of [12, 3, 12, 14]) { t.submit('g/dsave', { key: 'c:ada', n }, 'p0'); t.g = { ...t.g, dying: { 'c:ada': { ...t.g.dying['c:ada'], due: true } } }; }
  // damage while down, stable, dead at once
  for (const x of [{ s: 2, f: 0, st: 'dying', due: false }, { s: 1, f: 2, st: 'dying', due: true }, { s: 3, f: 1, st: 'stable', due: false }, { s: 0, f: 3, st: 'dead', due: false }]) for (const d of [{ n: 1 }, { n: 2 }, { n: 1, dead: true }, { n: 3 }]) { lie(x); t.submit('g/dfail', { key: 'c:ada', ...d }); }
  for (const st of ['dying', 'stable']) { lie({ s: 1, f: 1, st, due: true }); t.submit('g/stabilize', { key: 'c:ada' }, 'p0'); t.submit('g/stabilize', { key: 'c:ada' }); t.submit('g/revive', { key: 'c:ada' }); }
  for (const dead of [false, true]) { t.g = base; t.submit('g/down', { key: 'c:ada', dead }); fight(1); t.submit('g/down', { key: 'c:ada', dead }); t.submit('g/endturn', {}); }
  // the blow that drops: what is left over, and what a blow at 0 HP is
  for (const [cur, dmg, crit] of [[5, 4, false], [5, 13, false], [5, 14, false], [0, 1, false], [0, 1, true], [0, 9, false], [0, 0, false]]) {
    fight(); const ch = { id: 'ada', hp: { cur, max: 9 } }; if (!cur) t.g = { ...t.g, dying: { 'c:ada': { s: 0, f: 0, st: 'dying', due: false } } };
    note('hurt', [hurt(t.g, 'c:ada', dmg, { bag: { characters: [ch] }, save() {} }, { ...t, submit: (k, d) => (note(k, d), true) }, true, crit), ch.hp.cur]);   // not the card's player: this device holds no sheet
    t.g = { ...t.g, cards: { ...t.g.cards, p0: { ...t.g.cards.p0, seat: true } } };
    note('sheet', [hurt(t.g, 'c:ada', dmg, { bag: { characters: [ch] }, save() {} }, { ...t, submit: (k, d) => (note(k, d), true) }, true, crit), ch.hp.cur]);
  }
  // saves and checks against a DC, and a death in an area
  fight(); t.g = { ...t.g, dying: { 'c:bo': { s: 0, f: 0, st: 'dying', due: false } } };
  for (const save of ['str', 'dex', 'con']) t.submit('g/tpl', { shape: 'cube', x: 2, y: 3, dir: 0, size: 10, spell: 'Boom', save, dc: 12 });
  note('takes', [true, false].flatMap(half => [true, false].map(saved => takes({ half }, 7, saved))));
  note('ally', [1, 2, 3, 4].flatMap(n => [false, true].map(adv => allySave({ mod: 1 }, 12, adv, seeded(n)))));
  note('crit', ['2d6+3', '1d4', '7', '', ' 3d8 - 1'].map(critDice));
  note('words', [null, { s: 1, f: 2, st: 'dying' }, { s: 3, f: 0, st: 'stable' }, { s: 0, f: 3, st: 'dead' }].map(ds => vitalWords({ hp: { cur: 0, max: 4 }, ds })));
  for (const total of [11, 12, 13]) { t.g = { ...base, exams: [{ id: 'e1', item: 'i', key: 'c:ada', st: 'roll', skill: 'insight', dc: 12 }], tries: [{ id: 't1', key: 'c:ada', name: 'ada', st: 'roll', skill: 'stealth', dc: 12 }] }; t.submit('g/checkres', { id: 'e1', total }, 'p0'); t.submit('g/tryroll', { id: 't1', total }, 'p0'); }
  // a captive: death saves, damage at 0, being tended
  for (const n of [1, 5, 10, 20]) { fight(0, { round: 3 }); t.g = { ...t.g, npcs: { 'n:Ona': { id: 'i', label: 'Ona', hp: { cur: 0, max: 4 }, ds: { s: 2, f: 2, st: 'dying' }, by: null } }, pos: { ...t.g.pos, 'n:Ona': { x: 1, y: 3, sz: 1 } }, enc: { ...t.g.enc, down: { 'n:Ona': true } } };
    t.submit('g/npc', { key: 'n:Ona', save: n }); t.submit('g/npc', { key: 'n:Ona', dmg: 2 }); t.submit('g/npc', { key: 'n:Ona', dmg: 2 }); }
  for (const total of [9, 10]) { fight(); t.g = { ...t.g, dying: { 'c:bo': { s: 0, f: 1, st: 'dying', due: false } } }; t.submit('g/tend', { key: 'c:ada', on: 'c:bo', total }, 'p0'); }
  return trace;
}
test('@quick golden rule ops: turn, death saves, damage while down, saves and checks', () => { const trace = scripted(); compare('ops', trace, {}); });

/* ---------- conditions, distance, rest, reward (MD-15, second round) ---------- */
function yard() {
  const trace = [], t = table(trace), note = (name, v) => trace.push(`= ${name} ${JSON.stringify(v)}`);
  t.submit('g/map', { enc: room(), label: 'Gold' });
  t.g = { ...t.g, cards: Object.fromEntries(['ada', 'bo', 'cy'].map((id, i) => ['p' + i, { card: { cid: id, name: id, level: 1, hp: { cur: 9, max: 9 }, ac: 14, speed: 30, conds: [] } }])) };
  const where = { 'c:ada': [2, 3], 'c:bo': [2, 4], 'c:cy': [0, 0], 'm:Orc 1': [3, 3], 'm:Orc 2': [3, 4], 'm:Orc 3': [9, 3] };
  for (const [k, [x, y]] of Object.entries(where)) t.submit('g/place', { key: k, x, y });
  const base = t.g, fight = (turn = 0, more = {}) => { t.g = { ...base, enc: { phase: 'combat', n: 1, order: Object.keys(where), turn, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {}, ...more } }; };
  return { trace, t, note, base, fight, where };
}

test('@quick golden rule ops: conditions', () => {
  const { trace, t, note, base, fight } = yard();
  const look = k => note('look ' + k, [helpless(t.g, k), slowed(t.g, k), standCost(t.g, k), halfSpeed(t.g, k), tired(t.g, k), failsSave(t.g, k), namesOn(t.g, k), stanceWords(t.g, k), edges(t.g, k, 'm:Orc 1'), edges(t.g, 'm:Orc 1', k), edges(t.g, 'm:Orc 3', k, 'long range'),
    ['g/move', 'g/eact', 'g/endturn', 'g/cast'].map(op => cannot(t.g, { k: op, d: { key: k } })), cannot(t.g, { k: 'g/move', d: { key: k, forced: true } })]);
  for (const name of [...TABLE_CONDS, 'exhausted', 'PRONE']) {
    fight(); t.submit('g/cond', { key: 'c:ada', name, on: true }); look('c:ada'); t.submit('g/cond', { key: 'c:ada', name, on: true }); t.submit('g/cond', { key: 'c:ada', name, on: false }); look('c:ada');
    fight(); t.submit('g/cond', { key: 'm:Orc 1', name, on: true, by: 'c:ada', dc: 13 }); look('m:Orc 1');
  }
  for (const name of TABLE_CONDS) {   // from the sheet and from the tracker
    fight(); t.g = { ...t.g, cards: { ...base.cards, p0: { card: { ...base.cards.p0.card, conds: [name[0].toUpperCase() + name.slice(1)] } } }, proj: { rows: [{ name: 'Orc 2', conds: [name] }] } }; look('c:ada'); look('m:Orc 2');
  }
  for (let exh = 0; exh <= 6; exh++) for (const speed of [25, 30, 0]) { fight(); t.g = { ...t.g, cards: { ...base.cards, p0: { card: { ...base.cards.p0.card, speed, exh } } } }; look('c:ada'); }
  for (const x of [null, 'grappled', 'x']) note('mark', [cleanMark({ name: x, by: 'c:ada', src: ' Bite ', dc: 13, ft: 10, also: ['restrained', 'prone', 'grappled', 'nope', 'blinded', 'stunned', 'charmed'], save: 'con', again: true }), cleanMark({ name: x, dc: 31, ft: 4, by: 'x', save: 'luck', again: true })]);
  for (const text of ['The target is grappled (escape DC 14). Until this grapple ends, the target is restrained, and the snake can\'t constrict another target.', 'grappled (escape DC 12)', 'DC 11 Constitution saving throw or be poisoned for 1 minute.', 'saving throw or be paralyzed. It can repeat the saving throw at the end of each of its turns', 'On a failed save, the target is restrained.', 'knocked prone', '']) note('rider', [fromRider(text, true), fromRider(text, false)]);
  for (const src of [{}, { by: 'm:Orc 1', src: 'Claw' }]) for (const rider of ['grappled (escape DC 12). can\'t claw another target', 'grappled']) { fight(); t.submit('g/cond', { key: 'c:ada', name: 'grappled', on: true, by: 'm:Orc 1', dc: 12, ...src }); note('grip', ['c:bo', 'c:ada'].map(k => gripWhy(t.g, 'm:Orc 1', k, { label: 'Claw', rider }))); }
  // a grapple ends by itself: the holder out of reach, down, dying or unable to act
  for (const more of [{}, { pos: { ...base.pos, 'm:Orc 1': { x: 8, y: 3, sz: 1 } } }, { pos: { ...base.pos, 'm:Orc 1': { x: 4, y: 3, sz: 1 } } }]) for (const ft of [5, 10]) for (const holder of [null, 'stunned', 'poisoned', 'down']) {
    fight(); t.submit('g/cond', { key: 'c:ada', name: 'grappled', on: true, by: 'm:Orc 1', dc: 12, ft, also: ['restrained'] });
    if (holder === 'down') t.g = { ...t.g, enc: { ...t.g.enc, down: { 'm:Orc 1': true } } }; else if (holder) t.submit('g/cond', { key: 'm:Orc 1', name: holder, on: true });
    t.g = { ...t.g, ...more }; note('held', [marksOn(t.g, 'c:ada'), slowed(t.g, 'c:ada')]); t.submit('g/endturn', {});
  }
  // escaping, standing up, moving while prone, a save repeated each turn, automatic failures
  for (const total of [11, 12]) { fight(); t.submit('g/cond', { key: 'c:ada', name: 'grappled', on: true, by: 'm:Orc 1', dc: 12 }); t.submit('g/stance', { key: 'c:ada', act: 'escape', total, d20: total - 2, skill: 'athletics' }, 'p0'); }
  for (const speed of [30, 25]) for (const exh of [0, 2, 5]) { fight(); t.g = { ...t.g, cards: { ...base.cards, p0: { card: { ...base.cards.p0.card, speed, exh } } } }; t.submit('g/cond', { key: 'c:ada', name: 'prone', on: true }); t.submit('g/stance', { key: 'c:ada', act: 'stand' }, 'p0');
    t.submit('g/cond', { key: 'c:ada', name: 'prone', on: true }); t.submit('g/move', { key: 'c:ada', from: { x: 2, y: 3 }, path: [{ x: 1, y: 3 }], tell: true }, 'p0'); }
  fight(); t.submit('g/cond', { key: 'm:Orc 1', name: 'poisoned', on: true, save: 'con', dc: 11, again: true });
  for (let i = 0; i < 16; i++) { t.submit('g/endturn', {}); note('due', savesDue(t.g)); }
  for (const name of TABLE_CONDS) for (const save of ['str', 'dex', 'con']) { fight(); t.submit('g/cond', { key: 'm:Orc 1', name, on: true }); t.submit('g/tpl', { shape: 'cube', x: 2, y: 3, dir: 0, size: 10, spell: 'Boom', save, dc: 12 }); }
  const seq = l => () => l.shift();
  for (const conditions of [[], ['Poisoned'], [{ name: 'Exhausted' }], ['Prone'], ['Frightened']]) note('check', rollCheck({ characters: [{ id: 'ada', level: 1, conditions }] }, 'c:ada', 'stealth', seq([.9, .1, .5])));
  compare('conditions', trace, {});
});

test('@quick golden rule ops: distance', () => {
  const { trace, t, note, base, fight } = yard();
  for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) note('gap', [1, 2, 3].map(a => [1, 2].map(b => gap({ x: 0, y: 0, sz: a }, { x: dx, y: dy, sz: b }))));
  const m = makeMap(12, 12); setKind(m, 5, 5, 'r'); setKind(m, 6, 5, 'w'); setKind(m, 2, 2, 'h'); for (let y = 0; y < 6; y++) setKind(m, 8, y, 'r');
  const others = [{ x: 3, y: 3, sz: 1, hostile: false }, { x: 7, y: 7, sz: 1, hostile: true }];
  for (const diag of ['555', '5105', undefined]) {
    for (const from of [{ x: 4, y: 4 }, { x: 2, y: 2 }]) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const n of [0, 1, 2, 3]) note('step', stepCost(m, { ...from, sz: 1 }, from, { x: from.x + dx, y: from.y + dy }, others, diag, n));
    for (const n of [0, 1]) { const path = [1, 2, 3, 4, 5].map(i => ({ x: i, y: i })); note('path', [pathCost(m, { x: 0, y: 0, sz: 1 }, path, others, diag, n), pathCost(m, { x: 0, y: 0, sz: 2 }, path, others, diag, n)]);
      for (const goal of [{ x: 6, y: 6 }, { x: 11, y: 3 }, { x: 4, y: 9 }, { x: 10, y: 10 }, { x: 6, y: 5 }]) note('find', findPath(m, { x: 0, y: 1, sz: 1 }, goal, others, diag, n)); }
  }
  for (const diag of ['555', '5105']) { fight(); t.submit('g/mode', { diag }); t.g = { ...t.g, pos: { ...base.pos, 'c:cy': { x: 0, y: 1, sz: 1 } } };
    let at = { x: 0, y: 1 }; for (const to of [{ x: 1, y: 2 }, { x: 0, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 1 }, { x: 2, y: 2 }]) { t.submit('g/move', { key: 'c:cy', from: at, path: [to], tell: true }, 'p2'); at = to; } }
  compare('distance', trace, {});
});

test('@quick golden rule ops: rest', () => {
  const { trace, t, note, base, fight } = yard();
  const seated = dying => { t.g = { ...base, clock: { t: 14 * 3600, moon: 0 }, dying, cards: { ...base.cards, p1: { ...base.cards.p1, seat: true } }, loot: [{ id: 'l1', kind: 'npc', label: 'Ona (dying)', x: 1, y: 1, hp: { cur: 0, max: 4 }, ds: { s: 1, f: 0, st: 'stable' } }, { id: 'l2', kind: 'npc', label: 'Pim', x: 1, y: 1, hp: { cur: 0, max: 4 }, ds: { s: 0, f: 3, st: 'dead' } }], found: [{ kind: 'npc', label: 'Quil (unconscious)', out: true, hp: { cur: 0, max: 6 } }] }; };
  const dy = st => ({ s: 0, f: 0, st, due: false });
  for (const kind of ['long', 'short', 'nap']) for (const dying of [{}, { 'c:ada': dy('dying') }, { 'c:ada': dy('dead'), 'c:bo': dy('stable') }, { 'c:ada': dy('dead'), 'c:bo': dy('dead'), 'c:cy': dy('dying') }]) {
    seated(dying); t.submit('g/rest', { kind }, 'p0'); t.submit('g/rest', { kind }); const id = t.g.rest && t.g.rest.id;
    t.submit('g/restans', { id, cid: 'ada', ok: true }, 'p0'); t.submit('g/restans', { id, cid: 'ada', ok: true }, 'p0'); t.submit('g/restans', { id, cid: 'bo', ok: true }); t.submit('g/restans', { id, cid: 'cy', ok: false }, 'p2'); t.submit('g/rest', { stop: true });
  }
  fight(); t.submit('g/rest', { kind: 'long' });
  seated({}); for (const [n, hp] of [[0, 1], [1, 0], [1, 5], [2, 9], [20, 999], [21, 1], [1, 1000], [1.5, 2], [1, -1]]) t.submit('g/resthd', { cid: 'ada', n, hp }, 'p0');
  for (let h = 0; h < 24; h += .5) note('after', ['long', 'short', 'none'].map(k => after({ t: h * 3600 + 86400, moon: 3 }, k)));
  // the device that holds the sheet: bots spend Hit Dice while below half
  for (const [cur, left, die, kind] of [[1, 3, 8, 'short'], [8, 3, 8, 'short'], [9, 3, 8, 'short'], [2, 0, 8, 'short'], [1, 3, 8, 'long'], [3, 5, 12, 'short']]) for (const bot of [true, false]) {
    seated({}); t.submit('g/rest', { kind }); const sheet = { name: 'ada', cur, max: 20, left, die }, did = [], random = hdRng.fn; hd.clear(); hdRng.fn = seeded(cur + left);
    const pd = { save() {}, charOps: { list: () => [{ id: 'bo' }], rest: (c, k) => did.push([c, k]), hitDice: () => ({ ...sheet }), spendHitDie: (c, roll) => { sheet.left--; const healed = Math.min(sheet.max - sheet.cur, roll); sheet.cur += healed; did.push([c, roll]); return { ok: true, healed }; } } };
    try { note('take', [takeRest(t, pd, t.g.rest.id, 'ada', kind, bot), did, sheet, [...hd]]); tickRest(t, t.g, 'dm', true, pd); note('seat', [did, sheet, [...hd]]); } finally { hdRng.fn = random; hd.clear(); }
  }
  compare('rest', trace, {});
});

test('@quick golden rule ops: reward', () => {
  const { trace, t, note, base, fight } = yard();
  const dead = { s: 0, f: 3, st: 'dead' }, w = { id: 'x1', foes: ['Orc 1'], cids: ['ada', 'bo', 'cy'], rounds: 2 };
  note('of', [awardOf(base, { order: ['c:ada', 'm:Orc 1', 'c:bo'], round: 3 }, ['m:Orc 1']), awardOf({ ...base, fights: 4 }, { order: ['c:ada'], round: 1 }, []), awardOf(base, { order: ['m:Orc 1'] }, ['m:Orc 1'])]);
  for (const allow of [{}, { xp: 'all' }]) for (const dying of [{}, { 'c:ada': dead }, { 'c:ada': dead, 'c:bo': dead, 'c:cy': dead }]) for (const d of [{ total: 100 }, { total: 0 }, { total: 2 }, { total: 99999 }, { total: 100000 }, { total: -1 }, { total: 1.5 }, { dismiss: true }]) {
    t.g = { ...base, allow, dying, award: w }; note('who', sharers(t.g)); t.submit('g/award', { id: 'x1', ...d }); t.submit('g/award', { id: 'x1', total: 5 }); }
  note('share', [0, 1, 3, 7].map(n => share(100, n)));
  note('foes', [foeXp(['Goblin 1', 'Goblin 2', 'Orc', 'Odd 3', 'Bad'], [{ name: 'Goblin', xp: 50 }, { name: 'Orc', xp: 100.9 }, { name: 'Bad', xp: -1 }]), foeXp([], undefined)]);
  note('scenes', [1, 2, 3, 19].map(scenesFor)); note('gain', [xpGain({ n: 5 }), xpGain({ n: 0, to: 300 }, { xp: 120 }), xpGain({ to: 300 }, { xp: 400 }), xpGain({ to: 300 })]);
  // fights won: a level after five, then six
  t.g = { ...base, combats: 0 };
  for (let i = 0; i < 13; i++) { t.g = { ...t.g, pos: { ...base.pos, 'm:Last': { x: 1, y: 1 } }, map: base.map, combats: i + 1, fx: [], cards: i === 8 ? { ...t.g.cards, p0: { card: { ...t.g.cards.p0.card, level: 2 } } } : t.g.cards, enc: { phase: 'combat', n: 1, order: ['c:' + t.g.cards.p0.card.cid, 'm:Last'], turn: 0, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {} } }; t.submit('g/down', { key: 'm:Last' }); t.submit('g/leave', {}); }
  fight(); t.submit('g/enc', { stop: true });
  compare('reward', trace, {});
});
