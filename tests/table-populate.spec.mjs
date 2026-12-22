// Run 11, friction 035: Populate read the players' fogged map, where rock and floor look the same, and put the reward and the captive in solid rock. It must use the DM's real map, on every sample map.
import { test, expect } from '@playwright/test';
import { SAMPLES, sampleExport } from '../src/map/samples.js';
import { kindAt } from '../src/map/grid.js';
import { distances } from '../src/map/scene.js';

const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const pool = [{ name: 'Goblin', cr: '1/4', ac: 15, hp: 7, size: 'Small' }, { name: 'Orc', cr: '1/2', ac: 13, hp: 15, size: 'Medium' }, { name: 'Wolf', cr: '1/4', ac: 13, hp: 11, size: 'Medium' }, { name: 'Black Bear', cr: '1/2', ac: 11, hp: 19, size: 'Medium' }];

test('@quick under full fog everything lands on real floor that can be walked to, on every sample map', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { populate } = await import('../src/table/encpane.js'), { loadMapRecord, loadLocal } = await import('../src/map/mappane.js');
  let captives = 0, monsters = 0;
  for (const s of SAMPLES) for (let seed = 1; seed <= 12; seed++) {
    const t = { meta: { roomId: 'pop' }, submit() {}, emit() {}, view: () => ({ me: 'dm', game: g }) }, rec = sampleExport(s); expect(loadMapRecord(t, { ...rec, name: s.name })).toBe(true);
    const m = loadLocal(t), [x, y] = s.start || [1, 1], first = kindAt(m, x, y) === 'o' ? { x, y } : (i => ({ x: i % m.w, y: Math.floor(i / m.w) }))(m.cells.indexOf('o'));
    const g = { map: { w: m.w, h: m.h, label: s.name, cells: m.cells.map((c, i) => i === first.y * m.w + first.x ? c : 'u') }, pos: { 'c:a': { ...first, sz: 1 } }, cards: { p1: { card: { cid: 'a', level: 1 } } }, loot: [] };
    populate(t, g, { bag: {}, save() {}, monsterPool: () => pool }, seeded(seed));
    const after = loadLocal(t), real = { ...m, cells: m.cells.map((c, i) => (m.secret || []).includes((i % m.w) + ',' + Math.floor(i / m.w)) ? 's' : c) }, dist = distances(real, first);
    expect(after.loot.some(l => l.id === 'reward'), `${s.name}: a reward`).toBe(true);
    for (const [n, p] of [...after.loot.map(l => [l.id, l]), ...Object.entries(after.staged)]) { expect(kindAt(real, p.x, p.y), `${s.name}, seed ${seed}: ${n} at ${p.x},${p.y}`).toBe('o'); expect(dist.has(p.y * m.w + p.x)).toBe(true); if (n === 'captive') captives++; if (n[0] === 'm') monsters++; }
  }
  expect(captives).toBeGreaterThan(0); expect(monsters).toBeGreaterThan(SAMPLES.length);
});
