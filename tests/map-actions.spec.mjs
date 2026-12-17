// Pure plans for the DM's map actions (src/map/actions.js): the checks that keep refused ops out of the public log.
import { test, expect } from '@playwright/test';
import { makeMap, setKind } from '../src/map/grid.js';
import { refusal, planPlace, planReveal, planFreeMove } from '../src/map/actions.js';

const ctxOf = (over = {}) => { const m = makeMap(10, 10); m.unrevealed = []; m.staged = {}; setKind(m, 5, 5, 's'); return { local: m, pub: m, pos: {}, ...over }; };

test('@quick refusal names why: wall, fog, someone there, hidden token there', () => {
  const c = ctxOf({ pos: { 'c:thorn': { x: 2, y: 2, sz: 1 } } }); c.local.staged = { 'm:Troll': { x: 3, y: 3, sz: 1 } };
  expect(refusal(c, 'm:Orc', 5, 5)).toContain('wall');
  expect(refusal(c, 'm:Orc', 2, 2)).toContain('standing');
  expect(refusal(c, 'm:Orc', 3, 3)).toContain('hidden token');
  expect(refusal(c, 'm:Orc', 99, 1)).toContain('off the board');
  expect(refusal(c, 'm:Orc', 1, 1)).toBe('');
  const f = ctxOf(); f.pub = makeMap(10, 10); f.pub.cells = f.pub.cells.map(() => 'u');
  expect(refusal(f, 'm:Orc', 1, 1)).toContain('fog');
  expect(refusal(f, 'm:Orc', 1, 1, 1, true)).toBe('');   // hidden tokens may stand in fog
});

test('@quick planPlace stages hidden or fogged tokens and submits only what the board accepts', () => {
  const c = ctxOf();
  expect(planPlace(c, 'm:Orc', 1, 1)).toEqual({ do: 'submit', op: { k: 'g/place', d: { key: 'm:Orc', x: 1, y: 1, sz: 1 } } });
  expect(planPlace(c, 'm:Orc', 1, 1, { hidden: true })).toEqual({ do: 'stage', pos: { x: 1, y: 1, sz: 1 } });
  expect(planPlace(c, 'm:Orc', 5, 5).do).toBe('refuse');
  const f = ctxOf(); f.pub = makeMap(10, 10); f.pub.cells = f.pub.cells.map(() => 'u');
  const p = planPlace(f, 'm:Orc', 1, 1); expect(p.do).toBe('stage'); expect(p.hint).toContain('fogged');
});

test('@quick planReveal and planFreeMove refuse a cell someone walked onto and never submit it', () => {
  const c = ctxOf(); c.local.staged = { 'm:Troll': { x: 3, y: 3, sz: 1 } };
  expect(planReveal(c, 'm:Troll')).toEqual({ do: 'submit', op: { k: 'g/place', d: { key: 'm:Troll', x: 3, y: 3, sz: 1 } }, unstage: 'm:Troll' });
  c.pos = { 'c:thorn': { x: 3, y: 3, sz: 1 } };
  expect(planReveal(c, 'm:Troll').do).toBe('refuse');
  expect(planReveal(c, 'm:Nobody').do).toBe('refuse');
  expect(planFreeMove(c, 'c:thorn', { x: 3, y: 3 }, 5, 5).do).toBe('refuse');
  expect(planFreeMove(c, 'c:thorn', { x: 3, y: 3 }, 4, 3).op.d.forced).toBe(true);
});
