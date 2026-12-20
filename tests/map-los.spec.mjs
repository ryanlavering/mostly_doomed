// PD-345: line of sight is pure. Walls and doors block, open doors and cover do not, radius limits.
import { test, expect } from '@playwright/test';
import { makeMap, setKind } from '../src/map/grid.js';
import { visibleCells, seenByAll, line } from '../src/map/los.js';

const room = () => { const m = makeMap(20, 9); for (let y = 0; y < 9; y++) { setKind(m, 8, y, 's'); } return m; };   // a wall across column 8
test('@quick a wall blocks what is behind it, and is itself seen', () => {
  const m = room(), v = visibleCells(m, 3, 4, { radius: 15 });
  expect(v.has('8,4')).toBe(true); expect(v.has('9,4')).toBe(false); expect(v.has('12,2')).toBe(false); expect(v.has('5,4')).toBe(true);
});
test('@quick an open door and half cover let sight through; closed, locked and secret doors do not', () => {
  const m = room(); setKind(m, 8, 4, 'O'); setKind(m, 6, 4, 'h');
  expect(visibleCells(m, 3, 4, { radius: 15 }).has('12,4')).toBe(true);
  setKind(m, 8, 4, 'D'); expect(visibleCells(m, 3, 4, { radius: 15 }).has('12,4')).toBe(false);
  setKind(m, 8, 4, 'L'); expect(visibleCells(m, 3, 4, { radius: 15 }).has('12,4')).toBe(false);
  setKind(m, 8, 4, 'o'); expect(visibleCells(m, 3, 4, { radius: 15 }).has('12,4')).toBe(true);
  expect(visibleCells(m, 3, 4, { radius: 15, secret: new Set(['8,4']) }).has('12,4')).toBe(false);
});
test('@quick the radius limits sight and several viewers add up', () => {
  const m = makeMap(30, 5);
  expect(visibleCells(m, 2, 2, { radius: 6 }).has('9,2')).toBe(false); expect(visibleCells(m, 2, 2, { radius: 6 }).has('8,2')).toBe(true);
  const all = seenByAll(m, [{ x: 2, y: 2 }, { x: 20, y: 2 }], { radius: 6 }); expect(all.has('8,2')).toBe(true); expect(all.has('15,2')).toBe(true); expect(all.has('12,2')).toBe(false);
  expect(line(0, 0, 3, 0).length).toBe(4);
});
