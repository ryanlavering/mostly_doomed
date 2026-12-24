// Sample maps (src/map/samples.js, PD-335): the premade scenes decode, are connected from their start cell, and keep the legend honest.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, wholeMap, done } from './helpers/table.mjs';
import { SAMPLES, CATEGORIES, sampleMap, sampleExport } from '../src/map/samples.js';
import { reach, PLACES } from '../src/map/gen.js';
import { distances, startSpots } from '../src/map/scene.js';
import { decode, encode, kindAt, blocks } from '../src/map/grid.js';
import { wayDir } from '../src/map/entries.js';
import { sceneMap } from '../src/map/scenemap.js';
import { rollAll } from '../src/map/scenetables.js';
import { decode as decodeMap } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';

test('@quick eighteen maps with unique ids, three in each category, the first six ids unchanged (PD-453)', () => {
  expect(SAMPLES).toHaveLength(18);
  expect(new Set(SAMPLES.map(s => s.id)).size).toBe(18);
  expect(new Set(SAMPLES.map(s => s.name)).size).toBe(18);
  expect(CATEGORIES).toEqual(['Town', 'Dungeon', 'Underground', 'Wilderness', 'Water', 'Strange places']);
  for (const c of CATEGORIES) expect(SAMPLES.filter(s => s.category === c), c).toHaveLength(3);
  for (const id of ['tavern', 'crypt', 'cave', 'crossroads', 'bridge', 'graveyard']) expect(SAMPLES.some(s => s.id === id), id).toBe(true);
  for (const s of SAMPLES) if (s.place) expect(PLACES, s.id).toContain(s.place);
});

/* the tavern's cellar and the crypt's vault are locked or secret on purpose; every other map is open to a party with no key */
const VAULTS = ['tavern', 'crypt'];
test('@quick built maps: floor reachable without keys or secrets, room for six at every way in, room for monsters, cover (PD-453)', () => {
  for (const s of SAMPLES) {
    const m = sampleMap(s), [sx, sy] = s.start, got = reach(m, sx, sy, m.secret);
    if (!VAULTS.includes(s.id)) expect(m.cells.flatMap((k, i) => k !== 's' && k !== 'L' && !got.has(i) && !m.secret.includes((i % m.w) + ',' + Math.floor(i / m.w)) ? [(i % m.w) + ',' + Math.floor(i / m.w)] : []), s.id).toEqual([]);
    for (const e of s.entries) {
      expect(Math.min(e.x, e.y, m.w - 1 - e.x, m.h - 1 - e.y), `${s.id} ${e.name} by the edge`).toBeLessThanOrEqual(2);
      const six = startSpots(m, [1, 2, 3, 4, 5, 6], [e.x, e.y]);
      expect(six.filter(p => Math.max(Math.abs(p.x - e.x), Math.abs(p.y - e.y)) <= 3), `${s.id} ${e.name}`).toHaveLength(6);
    }
    expect([...distances(m, { x: sx, y: sy })].filter(([i, n]) => n >= 6 && m.cells[i] === 'o').length, s.id).toBeGreaterThanOrEqual(40);
    expect(m.cells.filter(k => k === 'h' || k === 't').length, s.id).toBeGreaterThanOrEqual(6);
  }
});

test('the picker lists the maps in their categories, and nothing scrolls sideways on a phone (PD-453)', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await wholeMap(page);
  for (const [w, h] of [[390, 700], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);   // the panel is drawn anew after a change of size
    const sel = page.locator('#tabledrawer select[aria-label="Sample map"]');
    expect(await sel.evaluate(s => [...s.querySelectorAll('optgroup')].map(g => `${g.label} ${g.children.length}`))).toEqual(CATEGORIES.map(c => c + ' 3'));
    await sel.selectOption('orrery'); await sel.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await sel.evaluate(s => { s.size = s.options.length + 6; });   // a headless browser does not draw the open list
    await expect(async () => sel.screenshot({ timeout: 2000, path: `test-results/shots/pd453-picker-list-${w}.png` })).toPass({ timeout: 10000 });
    await sel.evaluate(s => { s.size = 0; }); await page.screenshot({ path: `test-results/shots/pd453-picker-${w}.png` });
  }
  await page.getByRole('button', { name: 'Use sample map' }).click(); await done(page);
  await until(page, () => window.__pdTable.view().game.map?.label === 'The Sunken Orrery');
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

test('@quick every built map has two ways or more that lead to different places, and a second one the party can walk to without a key', () => {
  for (const s of SAMPLES) {
    const m = sampleMap(s), got = reach(m, ...s.start, m.secret), dirs = s.entries.map(e => wayDir(m, e));
    expect(new Set(dirs).size, `${s.id} ${dirs}`).toBeGreaterThanOrEqual(2);
    expect(s.entries.slice(1).some(e => got.has(e.y * m.w + e.x)), s.id).toBe(true);
  }
});
test('@quick a scene the party walks into is entered from where it came', () => {
  let built = 0; const bad = [];
  for (const arrive of ['n', 's', 'e', 'w', 'up', 'down']) for (let i = 1; i <= 80; i++) {
    const rng = mulberry32(i * 7919), rolls = { ...rollAll(rng), arrive }, r = sceneMap(rolls, rng), m = decodeMap(r.enc), dir = wayDir(m, r.entries[0]);
    if (SAMPLES.some(s => s.entries.some(e => e.name === r.entries[0].name && e.x === r.entries[0].x))) built++;
    if (dir !== arrive && !(arrive === 'up' && dir.length === 1)) bad.push(`${r.name} ${arrive} ${dir}`);
    expect(r.start).toEqual([r.entries[0].x, r.entries[0].y]); expect(r.entries.length).toBeGreaterThanOrEqual(2);
  }
  expect(bad).toEqual([]); expect(built).toBeGreaterThan(5);
});
