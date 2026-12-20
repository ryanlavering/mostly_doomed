// PD-342 E5: bots in free movement: they follow the party's lead by role, wait for the party to start, and take turns at random.
import { test, expect } from '@playwright/test';
import { makeMap } from '../src/map/grid.js';
import { newMem, observe, need, freeMove } from '../src/table/botfree.js';

const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const world = () => ({ map: makeMap(30, 10), mode: { diag: '555' }, pos: { 'c:a': { x: 5, y: 5, sz: 1 }, 'c:b': { x: 5, y: 6, sz: 1 }, 'c:bot': { x: 3, y: 5, sz: 1 } }, enc: { phase: 'free', queue: [], order: [], down: {} } });
const moveParty = (g, dx) => { for (const k of ['c:a', 'c:b']) g.pos[k] = { ...g.pos[k], x: g.pos[k].x + dx }; };
const endX = p => p[p.length - 1].x;

test('@quick a bot waits until the party has started to move, then leads, sticks or trails by stance', () => {
  const ends = {};
  for (const stance of ['lead', 'stick', 'trail']) {
    const g = world(), mem = newMem(seeded(1)); mem.init = 10;
    expect(freeMove(g, 'c:bot', { stance, speed: 60 }, mem, seeded(2))).toBeNull();   // nobody has moved yet
    moveParty(g, 6);
    const p = freeMove(g, 'c:bot', { stance, speed: 60 }, mem, seeded(2));
    expect(p).not.toBeNull(); ends[stance] = endX(p);
  }
  expect(ends.lead).toBeGreaterThan(ends.stick); expect(ends.stick).toBeGreaterThan(ends.trail);
});
test('@quick a bot reacts to queued moves and moves again only after at least half the humans have moved since', () => {
  const g = world(), mem = newMem(seeded(3)); mem.init = 10;
  g.enc.queue.push({ id: 'p1:1', a: 'p1', key: 'c:a', path: [{ x: 9, y: 5 }] });
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(4))).not.toBeNull();   // 1 of 2 humans is half
  g.enc.queue = []; mem.init = 10;
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(5))).toBeNull();   // nobody has moved since its own move
  g.pos['c:b'] = { x: 9, y: 6, sz: 1 };
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(5))).not.toBeNull();
});
test('@quick bots answer to the humans, not to each other', () => {
  const g = world(); g.cards = { p1: { card: { cid: 'a' } }, p2: { card: { cid: 'b' } }, p3: { card: { cid: 'bot' }, bot: true } };
  const mem = newMem(seeded(1)); mem.init = 10;
  const other = { ...g.pos['c:bot'] }; g.pos['c:x'] = { x: 20, y: 2, sz: 1 }; g.cards.p4 = { card: { cid: 'x' }, bot: true };
  observe(g, 'c:bot', mem); g.pos['c:x'] = { x: 24, y: 2, sz: 1 };   // another bot moves
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(2))).toBeNull();
  moveParty(g, 4);   // both humans move
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(2))).not.toBeNull();
});
test('@quick the private roll shifts the threshold: high goes sooner, low later', () => {
  const m = newMem(seeded(1)); m.moves = 1;
  m.init = 18; const hi = need(m, 4); m.init = 10; const mid = need(m, 4); m.init = 2; const lo = need(m, 4);
  expect(hi).toBeLessThan(mid); expect(mid).toBeLessThan(lo);   // 1, 2, 3 of 4
  m.init = 10; expect(need(m, 4)).toBe(2); expect(need(m, 1)).toBe(1); expect(need(m, 3)).toBe(2);
});

import { exploreGoal } from '../src/table/botfree.js';
test('@quick a party of bots with nothing to follow heads for a reward, else the edge of the unrevealed map', () => {
  const g = world(); g.pos = { 'c:bot': { x: 2, y: 5, sz: 1 } };
  g.loot = [{ id: 'r', x: 20, y: 5, kind: 'loot', label: 'gem' }];
  const p = exploreGoal(g, 'c:bot', { speed: 30 }); expect(p.length).toBe(6); expect(p[p.length - 1].x).toBeGreaterThan(2);
  g.loot = []; g.map.cells = g.map.cells.map((c, i) => (i % g.map.w) >= 15 ? 'u' : c);
  const q = exploreGoal(g, 'c:bot', { speed: 30 }); expect(q).not.toBeNull(); expect(q[q.length - 1].x).toBeGreaterThan(2);
  g.map.cells = g.map.cells.map(() => 'o'); expect(exploreGoal(g, 'c:bot', { speed: 30 })).toBeNull();   // nothing left to find
});

import { explorePlan } from '../src/table/botfree.js';
test('@quick exploring bots plan through doors: walk up, ask to open or unlock, search when stuck', () => {
  const g = world(); g.pos = { 'c:bot': { x: 2, y: 5, sz: 1 } }; g.loot = [{ id: 'r', x: 12, y: 5, kind: 'loot', label: 'gem' }];
  for (let y = 0; y < 10; y++) g.map.cells[y * g.map.w + 8] = 's'; g.map.cells[5 * g.map.w + 8] = 'D';
  let p = explorePlan(g, 'c:bot', { speed: 60 }); expect(p.door).toBeNull(); expect(p.path[p.path.length - 1].x).toBe(7);   // walks to the door
  g.pos['c:bot'] = { x: 7, y: 5, sz: 1 }; p = explorePlan(g, 'c:bot', { speed: 60 }); expect(p.door).toEqual({ x: 8, y: 5, act: 'open' });
  g.map.cells[5 * g.map.w + 8] = 'L'; p = explorePlan(g, 'c:bot', { speed: 60 }); expect(p.door.act).toBe('unlock');
  g.loot = []; g.map.cells[0] = 'u'; for (let i = 0; i < g.map.cells.length; i++) if (i !== 0) g.map.cells[i] = 'o';
  g.pos['c:bot'] = { x: 3, y: 3, sz: 1 }; expect(explorePlan(g, 'c:bot', { speed: 60 })).not.toBeNull();
});
