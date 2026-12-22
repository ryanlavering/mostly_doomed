// v5.2a: map grid encoding and movement/pathfinding rules (docs/design/v5.2-map.md). Pure model, no browser.
import { test, expect } from '@playwright/test';
import { makeMap, setKind, encode, decode, kindAt } from '../src/map/grid.js';
import { findPath, pathCost, stepCost } from '../src/map/path.js';

const room = () => makeMap(10, 10);
const med = (x, y) => ({ x, y, sz: 1 });

test('@quick grid string round-trips and rejects malformed input', () => {
  const m = room(); setKind(m, 2, 3, 's'); setKind(m, 3, 3, 'd'); setKind(m, 9, 9, 'D');
  const s = encode(m), back = decode(s);
  expect(back.cells).toEqual(m.cells); expect(back.w).toBe(10);
  expect(decode('10x10:5o')).toBeNull(); expect(decode('90x10:900o')).toBeNull(); expect(decode('2x2:4z')).toBeNull(); expect(decode('2x2:3o2o')).toBeNull();
  expect(kindAt(m, -1, 0)).toBe('s');   // off the map is a wall
});

test('@quick straight and diagonal costs; difficult terrain doubles; walls block', () => {
  const m = room();
  expect(findPath(m, med(0, 0), { x: 3, y: 0 }).ft).toBe(15);
  expect(findPath(m, med(0, 0), { x: 3, y: 3 }).ft).toBe(15);      // 5-5-5
  expect(findPath(m, med(0, 0), { x: 4, y: 4 }, [], '5105').ft).toBe(30);   // 5,10,5,10
  setKind(m, 1, 0, 'd'); setKind(m, 1, 1, 'd'); setKind(m, 1, 2, 'd');
  const p = findPath(m, med(0, 0), { x: 2, y: 0 });
  expect(p.ft).toBeLessThanOrEqual(15);   // may detour; never cheaper than the real cost
  for (let y = 0; y < 10; y++) setKind(m, 5, y, 's');
  expect(findPath(m, med(0, 0), { x: 7, y: 0 })).toBeNull();
  setKind(m, 5, 4, 'O');   // an open door is a gap
  expect(findPath(m, med(0, 0), { x: 7, y: 0 })).not.toBeNull();
  setKind(m, 5, 4, 'D');   // closed
  expect(findPath(m, med(0, 0), { x: 7, y: 0 })).toBeNull();
});

test('@quick no diagonal squeeze past a solid corner; difficult terrain costs 10 per step', () => {
  const m = room(); setKind(m, 1, 0, 's');
  expect(stepCost(m, med(0, 0), { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  const d = room(); setKind(d, 1, 0, 'd');
  expect(stepCost(d, med(0, 0), { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(10);
});

test('@quick footprints: a Large token needs a 2x2 gap and prices by its worst cell', () => {
  const m = room(); for (let y = 0; y < 10; y++) if (y !== 4) setKind(m, 5, y, 's');
  expect(findPath(m, { x: 0, y: 0, sz: 2 }, { x: 7, y: 0 })).toBeNull();   // one-cell gap is too narrow
  setKind(m, 5, 5, 'o');
  expect(findPath(m, { x: 0, y: 0, sz: 2 }, { x: 7, y: 0 })).not.toBeNull();
});

test('@quick other creatures: friendly space costs double, hostile blocks unless sizes differ by two, no ending on a creature', () => {
  const m = room();
  const friend = { x: 1, y: 0, sz: 1, hostile: false }, foe = { x: 1, y: 0, sz: 1, hostile: true };
  expect(stepCost(m, med(0, 0), { x: 0, y: 0 }, { x: 1, y: 0 }, [friend])).toBe(10);
  expect(stepCost(m, med(0, 0), { x: 0, y: 0 }, { x: 1, y: 0 }, [foe])).toBeNull();
  const huge = { x: 1, y: 0, sz: 3, hostile: true };   // Huge vs Medium differ by two: may pass through
  expect(stepCost(m, med(0, 0), { x: 0, y: 0 }, { x: 1, y: 0 }, [huge])).not.toBeNull();
  expect(findPath(m, med(0, 0), { x: 1, y: 0 }, [friend])).toBeNull();   // goal occupied
  expect(pathCost(m, med(0, 0), [{ x: 1, y: 0 }], [friend]).error).toBe('occupied');
});

test('@quick pathCost validates what a client sends and carries the 5-10-5 parity', () => {
  const m = room();
  expect(pathCost(m, med(0, 0), [{ x: 2, y: 0 }]).error).toBe('blocked');   // not adjacent
  expect(pathCost(m, med(0, 0), Array.from({ length: 61 }, (_, i) => ({ x: i % 10, y: 0 }))).error).toBe('path');
  const a = pathCost(m, med(0, 0), [{ x: 1, y: 1 }], [], '5105');
  expect(a).toEqual({ ft: 5, diagN: 1 });
  expect(pathCost(m, med(1, 1), [{ x: 2, y: 2 }], [], '5105', a.diagN).ft).toBe(10);   // the second diagonal of the turn
});

test('@quick findPath ft equals pathCost of its own path', () => {
  const m = room(); for (let y = 0; y < 8; y++) setKind(m, 4, y, 's'); setKind(m, 6, 6, 'd');
  for (const diag of ['555', '5105']) {
    const r = findPath(m, med(0, 0), { x: 8, y: 7 }, [], diag);
    expect(r).not.toBeNull(); expect(pathCost(m, med(0, 0), r.path, [], diag).ft).toBe(r.ft);
  }
});

test('@quick among paths of the same cost: straight along a row or column, past no foe\'s reach when that is as short, and never a foot longer for it (P23-1, P20-1 c)', () => {
  const m = makeMap(16, 8), go = (a, b, o = [], mm = m) => findPath(mm, med(...a), { x: b[0], y: b[1] }, o), foe = (x, y) => ({ x, y, sz: 1, hostile: true });
  for (const [a, b] of [[[11, 3], [6, 3]], [[2, 4], [9, 4]]]) expect(go(a, b).path.every(p => p.y === a[1])).toBe(true);
  expect(go([4, 1], [4, 7]).path.every(p => p.x === 4)).toBe(true); expect(go([1, 1], [6, 6]).path).toEqual([2, 3, 4, 5, 6].map(i => ({ x: i, y: i })));
  const by = p => Math.max(Math.abs(p.x - 5), Math.abs(p.y - 3)) <= 1, r = go([2, 4], [9, 4], [foe(5, 3)]); expect(r.ft).toBe(35); expect(r.path.some(by)).toBe(false);
  const hall = makeMap(16, 8); for (let x = 0; x < 16; x++) setKind(hall, x, 5, 's'); const h = go([2, 4], [9, 4], [foe(5, 3)], hall); expect(h.path.some(by)).toBe(true); expect(h.ft).toBe(35);
});
