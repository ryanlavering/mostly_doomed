// Sample maps (src/map/samples.js, PD-335): six premade scenes decode, are connected from their start cell, and keep the legend honest.
import { test, expect } from '@playwright/test';
import { SAMPLES, sampleMap, sampleExport } from '../src/map/samples.js';
import { decode, encode, kindAt, blocks } from '../src/map/grid.js';

test('@quick three indoor and three outdoor samples with unique ids', () => {
  expect(SAMPLES.filter(s => s.where === 'indoor')).toHaveLength(3);
  expect(SAMPLES.filter(s => s.where === 'outdoor')).toHaveLength(3);
  expect(new Set(SAMPLES.map(s => s.id)).size).toBe(6);
});

for (const s of SAMPLES) {
  test(`@quick sample ${s.id}: rectangular, round-trips, start is open and everything non-wall is reachable`, () => {
    expect(new Set(s.rows.map(r => r.length)).size).toBe(1);
    const m = sampleMap(s);
    expect(m.w).toBe(s.rows[0].length); expect(m.h).toBe(s.rows.length);
    expect(m.w).toBeLessThanOrEqual(80);
    const back = decode(encode(m)); expect(back).toEqual({ w: m.w, h: m.h, cells: m.cells });
    expect(sampleExport(s).enc).toBe(encode(m));
    const [sx, sy] = s.start; expect(blocks(kindAt(m, sx, sy))).toBe(false);
    const seen = new Set([sx + ',' + sy]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy, k = kindAt(m, a, b); if (k === 's' || seen.has(a + ',' + b)) continue; if (a < 0 || b < 0 || a >= m.w || b >= m.h) continue; seen.add(a + ',' + b); q.push([a, b]); } }
    const lost = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (kindAt(m, x, y) !== 's' && !seen.has(x + ',' + y)) lost.push(x + ',' + y);
    expect(lost).toEqual([]);
  });
}

test('@quick the crypt has a secret door that reads as a closed door and a locked door', () => {
  const m = sampleMap(SAMPLES.find(s => s.id === 'crypt'));
  expect(m.secret).toHaveLength(1);
  const [x, y] = m.secret[0].split(',').map(Number); expect(kindAt(m, x, y)).toBe('D');
  expect(m.cells).toContain('L');
});
