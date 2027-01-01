// MD-276 (owner, 2027-01-01): "additional room tile art/variation that varies based on the building/room type. Wood, brick, pavers and marble floors, different statues, etc."
import { test, expect } from './helpers/app.mjs';
import { FLOORS, floorOf, floorArt, marbleFor } from '../src/map/floors.js';
import { COLORS, artOf, largeOf } from '../src/map/tiles.js';
import { LARGE } from '../src/map/art/cover.js';
import { PLACES, TIMES, moodOf, cleanMood, tintsOf } from '../src/map/scenetables.js';
import { cleanRows } from '../src/table/storyfile.js';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), light = ([r, g, b]) => r * .3 + g * .59 + b * .11;
const moodAt = (id, time = 2) => cleanMood(moodOf({ place: PLACES.findIndex(p => p.id === id) + 1, time, weather: 1 }));

test('@quick each kind of place has its floor, the same at every hour; a mood from elsewhere is checked', () => {
  expect(Object.fromEntries(PLACES.map(p => [p.id, floorOf(moodAt(p.id))]))).toEqual({ warehouse: 'brick', tavern: 'wood', 'street-market': 'paver', sewer: 'brick', crypt: 'slab', cave: 'earth', mine: 'earth', forest: 'grass', desert: 'earth', swamp: 'grass', coast: 'earth', 'ruined-keep': 'slab', cellar: 'brick', 'upper-floor': 'wood', farm: 'grass' });
  for (let n = 1; n <= TIMES.length; n++) expect(floorOf(moodAt('forest', n)), 'owner: the map does not change with the time of day').toBe('grass');
  expect(floorOf(null)).toBe(''); expect(floorOf({ kit: 'toString' })).toBe(''); expect(cleanMood({ time: 'noon', sky: 'clear', far: 9, floor: 'constructor' }).floor).toBeUndefined(); expect(floorOf(cleanMood({ ...moodAt('ruined-keep'), floor: 'cream' }))).toBe('cream');
});
test('@quick floors are quiet: inside their square, darker than the walls, one shade near the next', () => {
  for (const [id, f] of Object.entries(FLOORS)) { const c = ['b', 'd', 'e', 'l'].filter(k => f[k]).map(k => light(rgb(f[k]))); expect(Math.max(...c), id).toBeLessThan(light(rgb(COLORS.s)) + 6); expect(light(rgb(f.b)), id).toBeLessThan(light(rgb(COLORS.s)) - 4); expect(Math.max(...c) - Math.min(...c), id).toBeLessThan(40);
    for (let v = 0; v < 4; v++) for (const odd of [0, 1]) for (const [x, y, w, h, col] of floorArt(id, v, odd)) { expect(x >= 0 && y >= 0 && x + w <= 8 && y + h <= 8, `${id} ${v}: ${[x, y, w, h]}`).toBe(true); expect(col).toMatch(/^#[0-9a-f]{6}$/); } }
  const o = f => artOf('o', () => true, 1, false, 'room', 0, f).map(r => r[4]); expect(o('wood')[0]).toBe(FLOORS.wood.b); expect(o('')[0]).toBe(COLORS.o); expect(artOf('h', () => true, 0, false, 'room', 0, 'wood')[0][4], 'under a table too').toBe(FLOORS.wood.b); expect(artOf('o', () => true, 1, true, 'room', 0, 'wood'), 'not over a picture').toEqual([]);
});
test('@quick one green: by day much greener, and under the light of the night the dark one the owner picked', () => {
  const g = rgb(FLOORS.grass.b), night = moodAt('forest', TIMES.findIndex(t => t.id === 'night') + 1), [tint] = tintsOf({ mood: night }), a = parseInt(tint.slice(7, 9), 16) / 255, seen = rgb(tint).map((v, i) => v * a + g[i] * (1 - a)), picked = rgb('#2f3d2c');
  expect(Math.max(...seen.map((v, i) => Math.abs(v - picked[i])))).toBeLessThan(10); expect(g[1] - Math.max(g[0], g[2])).toBeGreaterThan(25);
});
test('@quick marble lies mostly in palaces, but not only there, and in two colours; other statues stand on it', () => {
  const at = (as, place) => Array.from({ length: 400 }, () => marbleFor(as && { id: 'h1', as }, place)), some = l => l.filter(Boolean).length / l.length;
  const p = at('palace', 'upper-floor'), t = at('tower', 'ruined-keep'); expect(some(p)).toBeGreaterThan(.45); expect(some(t)).toBeGreaterThan(.05); expect(some(t)).toBeLessThan(.3); expect(new Set(p)).toEqual(new Set(['', 'marble', 'cream'])); expect(some(at('palace', 'warehouse')) + some(at('', 'crypt'))).toBe(0);
  const grid = (x0, y0) => (x, y) => x >= x0 && x < x0 + 2 && y >= y0 && y < y0 + 2 ? 'T' : 'o', pics = (kit, fl) => { const s = new Set(); for (let y = 1; y < 12; y++) for (let x = 1; x < 12; x++) { const q = largeOf('T', x, y, grid(x, y), kit, fl); expect(LARGE[q.pic], q.pic).toBeTruthy(); s.add(q.pic); } return s; };
  const l = [pics('street'), pics('ruin'), pics('tomb'), pics('ruin', 'marble')]; for (const s of l) expect(s.size).toBeGreaterThanOrEqual(3); expect(new Set(l.flatMap(s => [...s])).size, 'none in two kinds of place').toBe(l.reduce((n, s) => n + s.size, 0)); expect(pics('ruin', 'cream')).toEqual(l[3]);
});
test('@quick a story read from a file keeps its floors, and only floors that exist', () => {
  const row = floor => cleanRows([{ i: 0, k: 'frame', why: 'came', map: '3x3:9o', pos: {}, floor }])[0]; expect(row('marble').floor).toBe('marble'); expect(row('toString').floor).toBeUndefined(); expect(row({}).floor).toBeUndefined();
});
