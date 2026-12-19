// PD-342 E2: scene population is pure. Budgets, picks, placement rules, reward spot.
import { test, expect } from '@playwright/test';
import { makeMap, setKind, kindAt } from '../src/map/grid.js';
import { budgetOf, pickMonsters, place, rewardSpot, distances, xpOf } from '../src/map/scene.js';

const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const pool = [{ name: 'Rat', cr: '0' }, { name: 'Goblin', cr: '1/4' }, { name: 'Orc', cr: '1/2' }, { name: 'Ogre', cr: '2' }, { name: 'Troll', cr: '5' }, { name: 'Wolf', cr: '1/4' }];
const rooms = () => { const m = makeMap(24, 8, 's'); for (let y = 1; y < 7; y++) for (let x = 1; x < 6; x++) setKind(m, x, y, 'o'); for (let x = 6; x < 12; x++) setKind(m, x, 3, 'o'); for (let y = 1; y < 7; y++) for (let x = 12; x < 22; x++) setKind(m, x, y, 'o'); setKind(m, 15, 4, 'w'); setKind(m, 16, 4, 'd'); return m; };

test('@quick budget and picks stay near the medium budget and never use the hopeless', () => {
  expect(budgetOf([1, 1, 1])).toBe(150); expect(xpOf('1/4')).toBe(50);
  for (let s = 1; s < 30; s++) { const p = pickMonsters(pool, [1, 1, 1], seeded(s)); expect(p.length).toBeGreaterThan(0); expect(p.some(m => m.name === 'Troll')).toBe(false); expect(p.length).toBeLessThanOrEqual(6); }
});
test('@quick placement: plain floor only, far from the start, apart, reward in the last room', () => {
  const m = rooms(), start = { x: 2, y: 3 };
  const spots = place(m, [{}, {}, {}, { sz: 2 }], start, seeded(3));
  const used = spots.filter(Boolean); expect(used.length).toBe(4);
  const d = distances(m, start);
  for (const s of used) { expect('o'.includes(kindAt(m, s.x, s.y))).toBe(true); expect(d.get(s.y * m.w + s.x)).toBeGreaterThanOrEqual(6); }
  for (let i = 0; i < used.length; i++) for (let j = i + 1; j < used.length; j++) expect(Math.max(Math.abs(used[i].x - used[j].x), Math.abs(used[i].y - used[j].y))).toBeGreaterThan(1);
  const r = rewardSpot(m, start, used); expect(r.x).toBeGreaterThanOrEqual(12);
  expect(['w', 'd'].includes(kindAt(m, r.x, r.y))).toBe(false);
});
