// PD-450: the scene tables: a row per characteristic with its die, how far one sees, which monsters fit, and what the trouble does with the scene.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import * as S from '../src/map/scenetables.js';
import { layScene, distances, budgetOf, xpOf, crNum } from '../src/map/scene.js';
import { sampleMap, SAMPLES } from '../src/map/samples.js';
import { kindAt, makeMap } from '../src/map/grid.js';
import { projectMap } from '../src/table/project.js';
import { whyNot, clear } from '../src/table/range.js';

const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const pool = JSON.parse(readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url))).monsters;
const R = o => ({ place: 8, layout: 1, time: 2, weather: 1, trouble: 1, prize: 1, ...o });

test('@quick the dice fit the tables, and a throw is given to the rows in order', () => {
  expect(S.TABLES.map(t => [t.id, t.die])).toEqual([['place', 12], ['layout', 6], ['time', 6], ['weather', 8], ['trouble', 8], ['prize', 6]]);
  expect(S.fromFaces({ 12: [4], 6: [2, 5, 1], 8: [7, 3] })).toEqual({ place: 4, layout: 2, time: 5, weather: 7, trouble: 3, prize: 1 });
  expect(S.fromFaces({ 12: [4], 6: [2, 5], 8: [7, 3] })).toBe(null);
  for (let s = 1; s < 200; s++) { const r = S.rollAll(seeded(s)); expect(S.rolled(r)).toBe(true); expect(S.sceneWords(r)).not.toMatch(/undefined|PRIZE/); expect(S.sceneLabel(r).length).toBeLessThanOrEqual(40); }
});

test('@quick night and fog shorten sight outdoors only; snow becomes heat in the desert', () => {
  expect(S.farOf(R({}))).toBe(12); expect(S.farOf(R({ weather: 7 }))).toBe(3); expect(S.farOf(R({ time: 6, weather: 6 }))).toBe(4); expect(S.farOf(R({ place: 1, time: 6, weather: 7 }))).toBe(12);
  expect(S.entryFor('weather', R({ place: 9, weather: 8 })).name).toBe('Heat'); expect(S.entryFor('weather', R({ weather: 8 })).name).toBe('Snow');
});

test('@quick the mood goes with the published map, checked, and stops an attack past it for both sides', () => {
  const m = makeMap(20, 5), mood = S.moodOf(R({ weather: 7 })), pub = projectMap({ ...m, label: 'x', mood });
  expect(pub.mood).toEqual({ far: 3, time: 'noon', sky: 'thick-fog', out: true }); expect(projectMap({ ...m, label: 'x', mood: { time: '<b>', far: 1 } }).mood).toBeUndefined();
  expect(S.cleanMood({ time: 'night', sky: 'rain', far: 999, secret: 'dragon' })).toEqual({ far: 12, time: 'night', sky: 'rain' });
  const foggy = { ...m, mood }, bow = { ranged: true, range: 80, label: 'Bow' }, a = { x: 1, y: 1, sz: 1 };
  expect(whyNot(foggy, a, { x: 4, y: 1, sz: 1 }, bow)).toBe(null); expect(whyNot(foggy, a, { x: 6, y: 1, sz: 1 }, bow)).toMatch(/nobody sees farther than 15 ft/); expect(clear(foggy, a, { x: 6, y: 1, sz: 1 })).toBe(false); expect(whyNot(m, a, { x: 6, y: 1, sz: 1 }, bow)).toBe(null); expect(whyNot({ ...m, mood: S.moodOf(R({})) }, a, { x: 17, y: 1, sz: 1 }, bow)).toBe(null);   // 80 ft at noon: no limit
});

test('@quick every place has monsters of its own at low level, none that only swim', () => {
  for (const p of S.PLACES) { const l = S.poolFor(pool, p.id, m => crNum(m.cr) >= .125 && crNum(m.cr) <= 2); expect(l.length, p.id).toBeGreaterThan(5); expect(l.length, p.id).toBeLessThan(40); expect(l.some(m => /shark|octopus|merfolk|quipper/i.test(m.name)), p.id).toBe(false); }
});

test('@quick the trouble sets the scene: always on open floor, within the budget, where it should be', () => {
  for (const s of SAMPLES.slice(0, 6)) { const m = sampleMap(s), map = { ...m, cells: m.cells.map((c, i) => m.secret.includes((i % m.w) + ',' + Math.floor(i / m.w)) ? 's' : c) }, start = { x: s.start[0], y: s.start[1] }, dist = distances(map, start), at = p => dist.get(p.y * map.w + p.x);
    for (const T of S.TROUBLES) for (let seed = 1; seed <= 8; seed++) {
      const l = layScene(map, start, S.poolFor(pool, 'cave'), [1, 1, 1, 1], seeded(seed), T.id, { taken: [start] }), tag = `${s.id} ${T.id} ${seed}`;
      expect(l.picks.length, tag).toBeGreaterThan(0); expect(l.spots.length, tag).toBe(l.picks.length); expect(l.reward, tag).toBeTruthy();
      expect(l.picks.reduce((n, p) => n + xpOf(p.cr), 0), tag).toBeLessThanOrEqual(budgetOf([1, 1, 1, 1]) * 1.1);
      const seen = new Set(); for (const p of l.spots.filter(Boolean)) { expect(kindAt(map, p.x, p.y), tag).toBe('o'); expect(at(p), tag).toBeGreaterThanOrEqual(3); expect(seen.has(p.x + ',' + p.y), tag).toBe(false); seen.add(p.x + ',' + p.y); }
      if (T.id === 'nest') { expect(l.picks.length, tag).toBeGreaterThanOrEqual(3); expect(new Set(l.picks.map(p => p.name)).size, tag).toBe(1); }
      if (T.id === 'captive' || T.id === 'wounded') expect(l.npc, tag).toBeTruthy(); else expect(l.npc, tag).toBe(null);
      if (T.id === 'wounded') expect(at(l.npc), tag).toBeLessThanOrEqual(6);
    } }
});

// PD-452: watching stalls when the party's explorer stands behind the others in a passage one square wide.
test('@quick whoever is in front goes on when the first explorer cannot step past the others', async () => {
  const { exploreWho, explorePlan } = await import('../src/table/botfree.js'), { setKind } = await import('../src/map/grid.js');
  const m = makeMap(12, 3); for (let x = 0; x < 12; x++) { setKind(m, x, 0, 's'); setKind(m, x, 2, 's'); } setKind(m, 0, 1, 's'); setKind(m, 4, 1, 'D'); for (let x = 5; x < 12; x++) setKind(m, x, 1, 'u');
  const g = { map: m, pos: { 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 2, y: 1, sz: 1 }, 'c:c': { x: 3, y: 1, sz: 1 } }, loot: [], cards: {}, enc: { phase: 'free', queue: [], down: {} }, mode: {} };
  expect(explorePlan(g, 'c:a', { speed: 30 })).toEqual({ path: [], door: null, search: false });   // what stood still
  expect(exploreWho(g, ['c:a', 'c:b', 'c:c'], () => ({ speed: 30 }), new Set())).toEqual({ key: 'c:c', plan: { path: [], door: { x: 4, y: 1, act: 'open' }, search: false } });
});

test('@quick the next adventure is offered when the scene is done, not between two fights', async () => {
  const { adventureOver } = await import('../src/table/scenepane.js'), g = (e, o = {}) => ({ enc: { down: {}, ...e }, loot: [], pos: {}, cards: {}, combats: 3, ...o });
  expect(adventureOver(g({ phase: 'free' }), 2, 2)).toBe(false); expect(adventureOver(g({ phase: 'free' }), 0, 2)).toBe(true); expect(adventureOver(g({ phase: 'free' }), 0, 3)).toBe(false);
  expect(adventureOver(g({ phase: 'free' }, { pos: { 'm:Rat': { x: 1, y: 1 } } }), 0, 2)).toBe(false); expect(adventureOver(g({ phase: 'combat', defeat: true }), 2, 2)).toBe(true); expect(adventureOver(g({ phase: 'combat' }), 0, 2)).toBe(false); expect(adventureOver({ enc: null }, 0, 0)).toBe(false);
});
