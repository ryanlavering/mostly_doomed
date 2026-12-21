// PD-353 (run-5): a character marked down is dying: death saves each new round, stable at 3 successes, dead at 3 failures, natural 20 back at 1 HP, 1 counts two failures; victory stabilises, the DM can stabilise or revive; the unconscious do nothing.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { tickBots } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';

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
test('down makes a PC dying; a new round makes the save due; only the owner or the DM rolls it', () => {
  let g = fight();
  expect(g.dying['c:a']).toMatchObject({ st: 'dying', s: 0, f: 0, due: false });
  expect(red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p1', 3))).toBe(g);   // not due yet
  g = wrap(g); expect(g.enc.round).toBe(2); expect(g.dying['c:a'].due).toBe(true);
  expect(red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p2', 8))).toBe(g);   // someone else's character
  g = red(g, op('g/dsave', { key: 'c:a', n: 12 }, 'p1', 8));
  expect(g.dying['c:a']).toMatchObject({ s: 1, f: 0, due: false }); expect(g.elog.at(-1)).toContain('Rook: death save 12');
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
