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
test('@quick a bot reacts to queued moves, and does not queue a second until more than half have moved again', () => {
  const g = world(), mem = newMem(seeded(3)); mem.init = 10;
  g.enc.queue.push({ id: 'p1:1', a: 'p1', key: 'c:a', path: [{ x: 9, y: 5 }] });
  const p = freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(4));
  expect(p).not.toBeNull();
  g.enc.queue = [];   // released
  g.pos['c:a'] = { x: 9, y: 5, sz: 1 };   // one of two moved: not more than half (need 2 of 2 with a middling roll)
  mem.init = 10; expect(need(mem, 2)).toBe(2);
  expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(5))).toBeNull();
  g.pos['c:b'] = { x: 9, y: 6, sz: 1 };
  mem.init = 10; expect(freeMove(g, 'c:bot', { stance: 'stick', speed: 60 }, mem, seeded(5))).not.toBeNull();
});
test('@quick the private roll shifts the threshold: high goes sooner, low later', () => {
  const m = newMem(seeded(1)); m.moves = 1;
  m.init = 18; const hi = need(m, 4); m.init = 10; const mid = need(m, 4); m.init = 2; const lo = need(m, 4);
  expect(hi).toBeLessThan(mid); expect(mid).toBeLessThan(lo);
  m.moves = 0; m.init = 10; expect(need(m, 4)).toBe(1);
});
