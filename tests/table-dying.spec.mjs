// PD-353 (run-5): a character marked down is dying: death saves each new round, stable at 3 successes, dead at 3 failures, natural 20 back at 1 HP, 1 counts two failures; victory stabilises, the DM can stabilise or revive; the unconscious do nothing.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { deadTag } from '../src/table/dead.js';
import { nowState } from '../src/table/now.js';
import { tickBots, playTurn, critDice, hurt } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { changeHp, bringBack } from '../src/table/hppane.js';

const ctx = { host: 'dm', isActive: () => true }, op = (k, d, a = 'dm', s = 1) => ({ k, d, a, s }), red = (g, o) => game.reduce(g, o, ctx);
function fight() {
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'T' }));
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Rook', hp: { cur: 0, max: 8 }, conds: [] } }, p2: { card: { cid: 'b', name: 'Vex', hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [k, x, y] of [['c:a', 1, 1], ['c:b', 1, 2], ['m:Orc 1', 6, 6], ['m:Orc 2', 6, 7]]) g = red(g, op('g/place', { key: k, x, y }));
  g = { ...g, enc: { phase: 'combat', order: ['c:a', 'c:b', 'm:Orc 1', 'm:Orc 2'], turn: 1, round: 1, init: {}, acts: {}, down: {}, queue: [], tid: 1 } };
  return red(g, op('g/down', { key: 'c:a' }));
}
const wrap = g => { g = red(g, op('g/endturn', {}, 'dm', 5)); g = red(g, op('g/endturn', {}, 'dm', 6)); return red(g, op('g/endturn', {}, 'dm', 7)); };   // Vex, Orc 1, Orc 2 -> new round
test('down makes a PC dying; the save is due on their own turn, and the turn waits for it; only the owner or the DM rolls it', () => {
  let g = fight();
  expect(g.dying['c:a']).toMatchObject({ st: 'dying', s: 0, f: 0, due: false });
  expect(red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p1', 3))).toBe(g);   // not due yet
  g = wrap(g); expect(g.enc.round).toBe(2); expect(g.dying['c:a'].due).toBe(true); expect(g.enc.turn).toBe(0);
  expect(red(g, op('g/endturn', {}, 'p1', 8))).toBe(g);   // no skipping the save
  expect(red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p2', 8))).toBe(g);   // someone else's character
  g = red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p1', 8));
  expect(g.dying['c:a']).toMatchObject({ s: 1, f: 0, due: false }); expect(g.elog.at(-1)).toContain('Rook: death save 12'); expect(g.enc.turn).toBe(1);   // and the turn passes on
});
test('three successes stabilise, three failures kill, a 1 is two failures, a 20 gets up', () => {
  const save = (g, n, s) => red(red(g, op('g/endturn', {}, 'dm', s)), op('g/dsave', { key: 'c:a', n }, 'dm', s + 1));
  let g = fight(); const due = x => ({ ...x, dying: { 'c:a': { ...x.dying['c:a'], due: true } } });
  g = red(due(g), op('g/dsave', { key: 'c:a', n: 10 }, 'dm', 3)); g = red(due(g), op('g/dsave', { key: 'c:a', n: 15 }, 'dm', 4)); g = red(due(g), op('g/dsave', { key: 'c:a', n: 11 }, 'dm', 5));
  expect(g.dying['c:a'].st).toBe('stable');
  g = fight(); g = red(due(g), op('g/dsave', { key: 'c:a', n: 1 }, 'dm', 3)); expect(g.dying['c:a']).toMatchObject({ f: 2, st: 'dying' });
  g = red(due(g), op('g/dsave', { key: 'c:a', n: 5 }, 'dm', 4)); expect(g.dying['c:a'].st).toBe('dead');
  g = fight(); g = red(due(g), op('g/dsave', { key: 'c:a', n: 20 }, 'dm', 3));
  expect(g.dying['c:a']).toBeUndefined(); expect(g.enc.down['c:a']).toBeUndefined(); expect(g.fx.at(-1)).toMatchObject({ key: 'c:a', kind: 'heal', n: 1 });
});
test('the DM stabilises or revives; victory stabilises; the unconscious cannot move or look things over', () => {
  let g = fight();
  expect(red(g, op('g/stabilize', { key: 'c:a' }, 'p1', 3))).toBe(g);
  expect(red(g, op('g/stabilize', { key: 'c:a' }, 'dm', 3)).dying['c:a'].st).toBe('stable');
  const r = red(g, op('g/revive', { key: 'c:a' }, 'dm', 3)); expect(r.dying['c:a']).toBeUndefined(); expect(r.enc.down['c:a']).toBeUndefined();
  g = red(g, op('g/down', { key: 'm:Orc 1' }, 'dm', 4)); g = red(g, op('g/down', { key: 'm:Orc 2' }, 'dm', 5));
  expect(g.enc.phase).toBe('free'); expect(g.dying['c:a'].st).toBe('stable');
  g = red(g, op('g/loot', { id: 'cap', x: 1, y: 1, kind: 'npc', label: 'Odalys' }));
  expect(red(g, op('g/exam', { id: 'cap', key: 'c:a' }, 'p1', 6)).exams).toHaveLength(0);
  expect(red(g, op('g/queue', { key: 'c:a', path: [{ x: 1, y: 2 }] }, 'p1', 7)).enc.queue).toHaveLength(0);
});

test('the clock holds while a person\'s death save is waiting (run-6 friction 016)', async () => {
  let g = wrap(fight());   // Rook (a person, no bot flag) is dying with a save due; Orc 1 is next
  g = { ...g, enc: { ...g.enc, turn: 2, round: 2 }, dm: 'dm' };
  const sent = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => sent.push(k) };
  expect(g.dying['c:a'].due).toBe(true);
  tickBots(t, g, null, {}, { autoMonsters: true, delay: 0 });
  await new Promise(r => setTimeout(r, 50));
  expect(sent.filter(k => k === 'g/endturn' || k === 'g/act')).toEqual([]);
});

test('when a fight ends the dying are tended only if somebody is up; otherwise the saves go on (run 7 friction 028)', () => {
  const end = g => red(red(g, op('g/down', { key: 'm:Orc 1' }, 'dm', 4)), op('g/down', { key: 'm:Orc 2' }, 'dm', 5));
  const won = end(fight()); expect(won.dying['c:a'].st).toBe('stable'); expect(won.elog.join()).toContain('Vex sees to Rook');
  let g = red(fight(), op('g/down', { key: 'c:b' })); expect(g.enc.defeat).toBeTruthy(); g = end(g);
  expect(g.enc.phase).toBe('free'); expect(g.dying['c:a']).toMatchObject({ st: 'dying', due: true }); expect(g.elog.join()).toContain('nobody is up to help');
  g = red(g, op('g/dsave', { key: 'c:a', n: 4 })); expect(g.dying['c:a']).toMatchObject({ f: 1, due: true });
  g = red(red(g, op('g/dsave', { key: 'c:a', n: 4 }, 'dm', 8)), op('g/dsave', { key: 'c:a', n: 4 }, 'dm', 9)); expect(g.dying['c:a'].st).toBe('dead');
  expect(red(g, op('g/stabilize', { key: 'c:b' })).dying['c:b'].st).toBe('stable');
  const stop = red(red(fight(), op('g/down', { key: 'c:b' })), op('g/enc', { stop: true })); expect(stop.enc).toBeNull(); expect(stop.dying['c:a'].due).toBe(true);
});

/** Run 6, round 7 on: the Magmin stood in the doorway with Vex and Thessaly down on both ways out, and Rook alive across the room. */
function doorway() {
  const w = 12, cells = Array.from({ length: w * 8 }, (_, i) => (i % w === 6 && Math.floor(i / w) !== 3) || Math.floor(i / w) >= 4 && i % w === 5 ? 'w' : 'o');
  let g = { ...game.init(), dm: 'dm' };
  g = red(g, op('g/map', { enc: encode({ w, h: 8, cells }), label: 'T' }));
  g = { ...g, cards: { p1: { card: { cid: 'rook', name: 'Rook', hp: { cur: 1, max: 8 }, conds: [] } }, p2: { card: { cid: 'vex', name: 'Vex', hp: { cur: 0, max: 9 }, conds: [] } }, p3: { card: { cid: 'th', name: 'Thessaly', hp: { cur: 0, max: 9 }, conds: [] } } } };
  for (const [k, x, y] of [['c:rook', 1, 1], ['c:vex', 5, 2], ['c:th', 5, 3], ['m:Magmin 1', 6, 3]]) g = red(g, op('g/place', { key: k, x, y }));
  return { ...g, enc: { phase: 'combat', order: ['m:Magmin 1', 'c:rook', 'c:vex', 'c:th'], turn: 0, round: 7, init: {}, acts: {}, down: {}, queue: [], tid: 1 } };
}
const magmin = { key: 'm:Magmin 1', hp: 7, maxHp: 9, speed: 30, role: 'melee', attacks: [{ key: 't', reach: 5 }] };
test('fallen characters do not wall a monster in: it steps over them and keeps fighting (run-6 friction 017)', () => {
  let g = doorway();
  expect(plan(g, magmin).filter(s => s.t === 'move')).toEqual([]);   // two standing foes do hold the door
  g = red(red(g, op('g/down', { key: 'c:vex' })), op('g/down', { key: 'c:th' }));
  const steps = plan(g, magmin), mv = steps.find(s => s.t === 'move');
  expect(mv).toBeTruthy(); expect(steps.some(s => s.t === 'attack' && s.target === 'c:rook')).toBe(true);
  const g2 = red(g, op('g/move', { key: 'm:Magmin 1', from: { x: 6, y: 3 }, path: mv.path }));
  expect(g2.pos['m:Magmin 1']).toMatchObject(mv.path[mv.path.length - 1]);   // the reducer agrees with the planner
  expect(g2.oa).toEqual([]);   // the fallen take no opportunity attacks
  expect(red(g, op('g/move', { key: 'm:Magmin 1', from: { x: 6, y: 3 }, path: [{ x: 5, y: 3 }] }))).toBe(g);   // and nobody may stop on top of them
});

test('a hit that drops a character does not stand them up again while the published card still shows the old HP (run-7 friction 005)', () => {
  const tick = (cur, cardCur) => {
    let g = fight(); g = { ...g, cards: { s1: { seat: true, bot: true, card: { ...g.cards.p1.card, hp: { cur: cardCur, max: 8 } } }, p2: g.cards.p2 } };
    const sent = [], pd = { bag: { characters: [{ id: 'a', name: 'Rook', hp: { max: 8, cur } }] }, save() {} };
    tickBots({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => sent.push([k, d.key]) }, g, pd, { done: '1:1:c:b' }, { delay: 1e6 });
    return sent.filter(([k]) => k === 'g/revive' || k === 'g/down');
  };
  expect(tick(0, 8)).toEqual([]);                       // the sheet says 0, the card is a poll behind
  expect(tick(3, 0)).toEqual([['g/revive', 'c:a']]);    // really healed: up at once, without waiting for the card
});

test('death saves by the rules: due mid-round on the character\'s own turn; a natural 20 takes that turn; being made stable passes it on', () => {
  const later = () => { let g = fight(); g = { ...g, dying: {}, enc: { ...g.enc, down: {}, turn: 0 } }; return red(g, op('g/down', { key: 'c:b' })); };   // Vex, second in the order, falls on Rook's turn
  let g = later(); expect(g.dying['c:b'].due).toBe(false); g = red(g, op('g/endturn', {})); expect(g.enc).toMatchObject({ round: 1, turn: 1 }); expect(g.dying['c:b'].due).toBe(true);
  const n20 = red(g, op('g/dsave', { key: 'c:b', n: 20 })); expect(n20.enc.turn).toBe(1); expect(n20.enc.down['c:b']).toBeUndefined(); expect(red(n20, op('g/eact', { key: 'c:b', act: 'action' }, 'p2')).enc.acts['c:b'].action).toBe(true);
  expect(red(g, op('g/dsave', { key: 'c:b', n: 5 })).enc.turn).toBe(2); expect(red(g, op('g/stabilize', { key: 'c:b' })).enc.turn).toBe(2);
  const st = red(g, op('g/stabilize', { key: 'c:b' })); let s = st; for (let i = 0; i < 3; i++) s = red(s, op('g/endturn', {}, 'dm', 20 + i)); expect(s.enc).toMatchObject({ round: 2, turn: 2 });   // a stable character has no turn
  expect(red(g, op('g/endturn', {})).enc.turn).toBe(2);   // the DM may pass over it
  const mine = nowState(g, 'p2', { isDM: false }), dm = nowState(g, 'dm', { isDM: true }); expect(mine.actions.map(a => a.id)).toEqual(['death-save']); expect(dm.actions.map(a => a.id)).toEqual(['death-save']);
});

test('a bot that rolls a natural 20 gets its 1 HP and is not marked down again', async () => {
  let g = fight(), n = 50; g = { ...g, allow: { ...g.allow, flee: 'off' }, cards: { ...g.cards, p1: { ...g.cards.p1, bot: true, seat: true } } }; g = wrap(g);
  const pd = { bag: { characters: [{ id: 'a', name: 'Rook', hp: { cur: 0, max: 8 } }], init: { rows: [] } }, save() {}, attacksOf: () => [], monsterInfo: () => ({}), healChar(id, k) { this.bag.characters[0].hp.cur += k; return true; } };
  const sent = [], t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = red(g, op(k, d, 'dm', ++n)); } }, state = {}, opts = { rng: () => 0.999, delay: 1e6 };
  for (let i = 0; i < 4; i++) tickBots(t, g, pd, state, opts);
  expect(pd.bag.characters[0].hp.cur).toBe(1); expect(g.dying['c:a']).toBeUndefined(); expect(g.enc.down['c:a']).toBeUndefined(); expect(g.fx).toEqual([]); expect(sent.filter(k => k === 'g/down')).toEqual([]); expect(g.enc.turn).toBe(0);
});

test('run 8 friction 008: a critical doubles the dice, not the total; damage far past 0 kills outright; healers go to the fallen', () => {
  expect(critDice('2d6+3')).toBe('4d6+3'); expect(critDice('1d4')).toBe('2d4');
  const hit = (cur, rolls) => {   // the orc attacks Rook with fixed dice
    let g = fight(), n = 60; g = { ...g, dying: {}, cards: { ...g.cards, p1: { ...g.cards.p1, seat: true, bot: true } }, enc: { ...g.enc, down: {}, turn: 2 } }; g = red(g, op('g/place', { key: 'm:Orc 1', x: 2, y: 1 }));
    const ch = { id: 'a', name: 'Rook', hp: { cur, max: 8 } }, pd = { bag: { characters: [ch], init: { rows: [] } }, save() {}, attacksOf: () => [], monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '2d6', toHit: 9, reach: 5 }] }) }, said = [], q = [...rolls];
    playTurn({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { g = red(g, op(k, d, 'dm', ++n)); } }, g, 'm:Orc 1', pd, { rng: () => q.shift() ?? 0, say: x => said.push(x), steps: [{ t: 'attack', target: 'c:a', attack: 'm0' }] }); return { g, ch, said: said.join() };
  };
  const crit = hit(8, [0.99, 0, 0, 0, 0]); expect(crit.said).toContain('(critical) for 4'); expect(crit.ch.hp.cur).toBe(4);   // four dice, all ones
  const down = hit(6, [0.7, 0.99, 0.99]); expect(down.said).toContain('for 12'); expect(down.g.dying['c:a']).toMatchObject({ st: 'dying' });   // 6 over, under his maximum
  const dead = hit(4, [0.7, 0.99, 0.99]); expect(dead.g.dying['c:a'].st).toBe('dead'); expect(dead.said).not.toContain('outright');   /* the table says it, once (run 14, 023) */ expect(dead.g.elog.join()).toContain('Rook is killed outright');
  const g = fight(), healer = { key: 'c:b', hp: 9, maxHp: 9, speed: 30, role: 'support', attacks: [{ key: 'mace', reach: 5 }], heal: { key: 'cure', range: 5, kind: 'slot' } };
  expect(plan(g, healer).find(s => s.t === 'heal')).toMatchObject({ target: 'c:a' }); expect(plan(g, { ...healer, word: { range: 60 } })[0]).toMatchObject({ t: 'word', target: 'c:a' });
  expect(plan({ ...g, dying: { 'c:a': { ...g.dying['c:a'], st: 'dead' } } }, healer).some(s => s.t === 'heal')).toBe(false);
  const miss = hit(8, [0.05]); expect(miss.said).toBe('Orc 1 attacks Rook with Axe: 11 misses.'); expect(miss.said).not.toContain('AC');   // nobody is told the exact AC
});

// Run 11, friction 019: the last foe's Death Burst has to land before anybody can see to the fallen, and damage at 0 HP is a failed death save.
const lastFoe = (over = {}) => { let g = fight(); g = { ...g, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => k[0] === 'c')) }; g = { ...g, enc: { ...g.enc, order: ['c:a', 'c:b', 'm:Magmin 1'] }, dying: { 'c:a': { s: 0, f: 2, st: 'dying', due: false } } }; g = { ...g, pos: { ...g.pos, 'm:Magmin 1': { x: 2, y: 1, sz: 1 } } }; return red(g, op('g/down', { key: 'm:Magmin 1', ...over }, 'dm', 20)); };
test('a death effect of the last foe is dealt with before the fallen are seen to', () => {
  let g = lastFoe(); expect(g.enc.phase).toBe('free'); expect(g.enc.burst).toEqual([{ name: 'Magmin 1', x: 2, y: 1, sz: 1, hits: ['c:a', 'c:b'] }]); expect(g.dying['c:a']).toMatchObject({ st: 'dying', f: 2 });
  const t = red(g, op('g/tpl', { shape: 'sphere', x: 2, y: 1, dir: 0, size: 10, spell: 'Death Burst', save: 'dex', dc: 11 }, 'dm', 21)); expect(t.tpl[0].saves['c:a']).toBe(false); expect(t.tpl[0].saves['c:b']).toBeUndefined();   // the unconscious fail
  expect(red(g, op('g/burst', { name: 'Magmin 1' }, 'p1', 21))).toBe(g);
  const hit = red(red(g, op('g/dfail', { key: 'c:a', n: 1 }, 'dm', 21)), op('g/burst', { name: 'Magmin 1' }, 'dm', 22)); expect(hit.dying['c:a'].st).toBe('dead'); expect(hit.enc.burst).toEqual([]);
  expect(red(g, op('g/burst', { name: 'Magmin 1' }, 'dm', 21)).dying['c:a'].st).toBe('stable');   // skipped, or it missed: Vex sees to Rook
  g = lastFoe({ fled: true }); expect(g.enc.burst).toBeUndefined(); expect(g.dying['c:a'].st).toBe('stable');   // one that fled does not burst
});
test('damage at 0 HP: one failure, two from a critical hit, dead at the maximum, and a stable character is dying again', () => {
  const f = (g, d, a = 'dm') => red(g, op('g/dfail', { key: 'c:a', ...d }, a, 9)); let g = fight();
  expect(f(g, { n: 1 }, 'p1')).toBe(g); expect(f(g, { n: 3 })).toBe(g); expect(f(g, { n: 1 }).dying['c:a']).toMatchObject({ f: 1, st: 'dying' }); expect(f(g, { n: 2 }).dying['c:a'].f).toBe(2); expect(f(g, { n: 1, dead: true }).dying['c:a'].st).toBe('dead');
  expect(f(red(g, op('g/stabilize', { key: 'c:a' })), { n: 1 }).dying['c:a']).toMatchObject({ s: 0, f: 1, st: 'dying' });
  g = f(f(wrap(g), { n: 2 }), { n: 1 }); expect(g.dying['c:a'].st).toBe('dead'); expect(g.enc.turn).toBe(1);   // killed on their own turn: it passes on
  const sent = [], t = { submit: (k, d) => sent.push([k, d]), view: () => ({ me: 'dm' }) }, pd = { bag: {} }; for (const a of [[3, false], [3, true], [8, false], [0, false]]) hurt(fight(), 'c:a', a[0], pd, t, true, a[1]);
  expect(sent).toEqual([['g/dfail', { key: 'c:a', n: 1 }], ['g/dfail', { key: 'c:a', n: 2 }], ['g/dfail', { key: 'c:a', n: 1, dead: true }]]);
});

// Run 11, friction 020: a character who falls with no fight running is down and dying too.
test('falling outside a fight: dying, their waiting move is off, and whoever is up sees to them once no death effect is left', () => {
  let g = lastFoe(); g = red(g, op('g/queue', { key: 'c:b', path: [{ x: 2, y: 2 }] }, 'p2', 30)); expect(g.enc.queue).toHaveLength(1);
  g = red(g, op('g/down', { key: 'c:b' }, 'dm', 31)); expect(g.dying['c:b']).toMatchObject({ st: 'dying', f: 0 }); expect(g.enc.queue).toEqual([]); expect(red(g, op('g/queue', { key: 'c:b', path: [{ x: 2, y: 2 }] }, 'p2', 32))).toBe(g);
  const alone = red(g, op('g/burst', { name: 'Magmin 1' }, 'dm', 33)); expect(alone.dying['c:b']).toMatchObject({ st: 'dying', due: true });   // nobody is up: they roll
  const calm = { ...fight(), dying: {}, enc: { phase: 'free', queue: [], order: [], down: {}, acts: {} } }, noFoes = { ...calm, pos: Object.fromEntries(Object.entries(calm.pos).filter(([k]) => k[0] === 'c')) };
  const f = red(noFoes, op('g/down', { key: 'c:a' })); expect(f.dying['c:a'].st).toBe('stable'); expect(f.elog.at(-1)).toBe('Vex sees to Rook, who is stable.'); expect(red(noFoes, op('g/down', { key: 'c:a' }, 'p1'))).toBe(noFoes);
  expect(red(f, op('g/dfail', { key: 'c:a', n: 1 })).dying['c:a']).toMatchObject({ st: 'stable', f: 1 });   // hurt again, and seen to again
  expect(red(noFoes, op('g/down', { key: 'c:a', dead: true })).dying['c:a'].st).toBe('dead');
});
test('the DM\'s device notices a sheet at 0 HP outside a fight, once', () => {
  const g0 = { ...fight(), dying: {}, enc: { phase: 'free', queue: [], order: [], down: {}, acts: {} } }, run = g => { const sent = []; tickBots({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => sent.push([k, d.key]) }, g, { bag: { characters: [] }, save() {} }, {}, { delay: 1e6 }); return sent.filter(([k]) => k === 'g/down'); };
  expect(run(g0)).toEqual([['g/down', 'c:a']]); expect(run({ ...g0, dying: { 'c:a': { s: 0, f: 0, st: 'stable', due: false } } })).toEqual([]); expect(run({ ...g0, fx: [{ id: 'x', key: 'c:a', kind: 'heal', n: 1 }] })).toEqual([]);
});

test('dead stays dead: HP on the sheet, healing and the next map change nothing; the DM brings them back on purpose', () => {
  const dead = { ...fight(), dying: { 'c:a': { s: 0, f: 3, st: 'dead', due: false } } }; dead.cards = { ...dead.cards, p1: { seat: true, card: dead.cards.p1.card } };
  const sheet = { id: 'a', name: 'Rook', hp: { cur: 0, max: 8 } }, pd = { bag: { characters: [sheet] }, save() {}, charOps: { hp: (id, how, n) => { sheet.hp.cur += n; return { ok: true }; } } }, sent = [], t = { view: () => ({ me: 'dm', host: 'dm', game: dead }), submit: (k, d) => sent.push([k, d.key]) };
  expect(changeHp(t, dead, 'c:a', 'heal', 5, pd, true)).toBe(`Rook${deadTag(dead, 'c:a')}: healing does nothing.`); expect(sheet.hp.cur).toBe(0); expect(sent).toEqual([]);
  sheet.hp.cur = 8; tickBots(t, dead, pd, { done: '1:1:c:b' }, { delay: 1e6 }); expect(sent.filter(([k]) => k === 'g/revive')).toEqual([]);
  sheet.hp.cur = 0; bringBack(t, dead, 'c:a', pd); expect(sheet.hp.cur).toBe(1); expect(sent).toEqual([['g/revive', 'c:a']]); const up = red(dead, op('g/revive', { key: 'c:a', life: true })); expect(up.dying['c:a']).toBeUndefined(); expect(up.elog.at(-1)).toBe('Rook is brought back to life.');
  const next = red({ ...dead, dying: { ...dead.dying, 'c:b': { s: 0, f: 0, st: 'stable', due: false } } }, op('g/leave', { to: null })); expect(Object.keys(next.dying)).toEqual(['c:a']);
});

test('a potion between fights is told and costs no action; not for the fallen, nor for someone else\'s character', () => {
  const g = { ...fight(), dying: {}, enc: { phase: 'free', queue: [], order: [], down: {}, acts: {} } }, d = { key: 'c:a', act: 'action', did: 'potion', n: 6 };
  const o = red(g, op('g/eact', d, 'p1')); expect(o.elog.at(-1)).toBe('Rook drinks a healing potion and regains 6 HP.'); expect(o.enc).toBe(g.enc);
  expect(red(g, op('g/eact', d, 'p2'))).toBe(g); const f = { ...g, dying: { 'c:a': { s: 0, f: 0, st: 'stable' } } }; expect(red(f, op('g/eact', d, 'p1'))).toBe(f);
});

test('a death effect catches who was there at the death: walking in or out before the DM taps changes nothing, and free bots wait (run 12 friction 033)', () => {
  let g = lastFoe(); const area = { shape: 'sphere', x: 2, y: 1, dir: 0, size: 10, spell: 'Death Burst', save: 'dex', dc: 11, burst: 'Magmin 1' };
  g = { ...g, pos: { ...g.pos, 'c:b': { ...g.pos['c:b'], x: 7, y: 7 }, 'c:z': { x: 3, y: 1, sz: 1 } } };   // Vex ran, somebody else walked in
  expect(red(g, op('g/tpl', area, 'dm', 40)).tpl[0].hits).toEqual(['c:a', 'c:b']); const { burst, ...spell } = area; expect(red(g, op('g/tpl', spell, 'dm', 40)).tpl[0].hits).toEqual(['c:a', 'c:z']);   // an ordinary spell looks at the board as it is
  const sent = []; tickBots({ view: () => ({ me: 'dm', host: 'dm', game: g }), submit: k => sent.push(k) }, g, { bag: { characters: [] }, save() {} }, {}, { delay: 0 }); expect(sent.filter(k => k === 'g/queue' || k === 'g/move')).toEqual([]);
});
for (const st of ['stable', 'dying', 'dead']) test(`@quick a fight begins with somebody who has a turn, whatever the ${st} rolled (playtest: it stood still for good)`, async () => {
  const { game } = await import('../src/table/pd-game.js'), { encode, makeMap } = await import('../src/map/grid.js'), { activeKey } = await import('../src/table/encounter.js'); let s = 0;
  const red = (g, k, d = {}) => game.reduce(g, { k, d, a: 'dm', s: ++s }, { host: 'dm', isActive: () => true });
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 6)), label: 'T' });
  g = { ...g, cards: Object.fromEntries(['a', 'b'].map(cid => ['p' + cid, { card: { cid, name: cid, hp: { cur: 9, max: 9 }, speed: 30 } }])) };
  g = red(red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }), 'g/place', { key: 'c:b', x: 1, y: 3 }); g = red(g, 'g/enc');
  g = { ...g, dying: { 'c:a': { s: 0, f: 0, st, due: false } } }; g = red(g, 'g/place', { key: 'm:Orc 1', x: 8, y: 1 }); expect(g.enc.phase).toBe('rolling');
  g = red(g, 'g/init', { rolls: [{ key: 'c:a', total: 22 }, { key: 'c:b', total: 12 }, { key: 'm:Orc 1', total: 5 }] }); expect(g.enc.round).toBe(1);
  if (st === 'dying') { expect(activeKey(g)).toBe('c:a'); expect(g.dying['c:a'].due).toBe(true); } else { expect(activeKey(g)).toBe('c:b'); g = red(red(g, 'g/endturn'), 'g/endturn'); expect(activeKey(g)).toBe('c:b'); }   // the dying one's turn is its save
  expect(red(g, 'g/down', { key: 'c:b' }).enc.defeat).toBeTruthy();   // and the one who lies there does not count as up
});
