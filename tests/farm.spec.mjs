// MD-277 (owner, 2027-01-01): "New map tile type to add: Farm. One or two small buildings (farmhouse, shed) or a barn, a garden or paddock with livestock. Grass and dirt ground covers."
import { test, expect } from './helpers/app.mjs';
import { generateTries, LAYOUTS, check } from '../src/map/gen.js';
import { encode, decode, kindAt } from '../src/map/grid.js';
import { fenced } from '../src/map/farm.js';
import { floorsOf, shownLay, layOk, kitOn } from '../src/map/floors.js';
import { herdFor } from '../src/map/herd.js';
import { YARD } from '../src/map/beasts.js';
import { mulberry32 } from '../src/rand.js';
import { PLACES, rollAll, cleanMood } from '../src/map/scenetables.js';
import { sceneMap } from '../src/map/scenemap.js';
import { projectMap } from '../src/table/project.js';
import { beyond, landFor } from '../src/map/world.js';
import { frameOf } from '../src/table/chronicle.js';
import { cleanRows } from '../src/table/storyfile.js';

const FARM = PLACES.findIndex(p => p.id === 'farm') + 1;
const all = f => { for (const layout of LAYOUTS) for (const [w, h] of [[14, 12], [24, 18], [18, 24], [32, 24]]) for (let seed = 1; seed <= 12; seed++) f(generateTries({ place: 'farm', layout, w, h, seed }), `${layout} ${w}x${h} ${seed}`, w > 20 && h > 15); };

test('@quick a farm has a house or a barn one can walk into, a garden or a paddock, grass and trodden earth', () => {
  let n = 0, last = 0, pens = 0, gardens = 0, indoors = 0; const two = new Set();
  all(({ map: m, tries }, id, big) => { n++; expect(check(m), id).toBe(''); if (!tries) { last++; return; } expect(m.lay, id).toHaveLength(m.w * m.h); const c = k => m.lay.filter(x => x === k).length, doors = m.cells.filter(k => k === 'D' || k === 'O').length; expect(doors, id).toBeGreaterThanOrEqual(1); expect(doors, id).toBeLessThanOrEqual(2); if (big) two.add(doors);
    expect(c('o') / m.lay.length, id + ' mostly grass').toBeGreaterThan(.4); expect(c('d'), id).toBeGreaterThan(5); if (c('D') || c('O')) indoors++; expect(c('D') + c('O'), id).toBeGreaterThan(3); m.lay.forEach((k, i) => { if (k !== 'o') expect(m.cells[i], id).not.toBe('s'); if (k === 'D' || k === 'O') expect(m.cells[i], id).toMatch(/[ohtO]/); });
    const pen = m.cells.some((k, i) => k === 'o' && fenced(m, i % m.w, Math.floor(i / m.w))), garden = m.cells.includes('d'); if (pen) pens++; if (garden) gardens++; if (big) expect(pen || garden, id).toBe(true); });
  expect(last / n).toBeLessThan(.05); expect([...two].sort()).toEqual([1, 2]); for (const x of [pens, gardens, indoors]) expect(x / n).toBeGreaterThan(.4);
});
test('@quick there is always livestock, in the paddock when there is one, and something about the yard', () => {
  let inside = 0, n = 0; for (let s = 1; s <= 60; s++) { const { map: m } = generateTries({ place: 'farm', layout: LAYOUTS[s % 6], w: 26, h: 20, seed: s }), l = herdFor({ map: m, place: 'farm', rng: mulberry32(s), out: true }); expect(l.length, s).toBeGreaterThanOrEqual(2); expect(new Set(l.map(f => f.id)).size).toBe(l.length); expect(new Set(l.map(f => f.x + ',' + f.y)).size).toBe(l.length); expect(l.some(f => YARD.includes(f.beast)), s).toBe(true); for (const f of l) expect(kindAt(m, f.x, f.y), `${s}: nobody stands in a fence`).toBe('o');
    if (!m.cells.some((k, i) => k === 'o' && fenced(m, i % m.w, Math.floor(i / m.w)))) continue; n++; if (l.some(f => !YARD.includes(f.beast) && fenced(m, f.x, f.y))) inside++; }
  expect(inside / n).toBeGreaterThan(.8); expect(herdFor({ map: generateTries({ place: 'farm', layout: 'ring', w: 26, h: 20, seed: 1 }).map, place: 'farm', rng: mulberry32(1), room: 1 }).length).toBe(1);
});
test('@quick the ground of a square nobody has seen is not told, nor of a wall; in the story it is kept as it was seen', () => {
  const rec = sceneMap({ ...rollAll(mulberry32(3)), place: FARM, size: 5 }, mulberry32(4)), m = decode(rec.enc), lay = decode(rec.mood.lay), hid = m.cells.map((k, i) => `${i % m.w},${Math.floor(i / m.w)}`).filter((_, i) => i % 3 === 0);
  const p = projectMap({ ...m, label: 'Farm', mood: rec.mood, unrevealed: hid, entries: [] }), out = decode(p.mood.lay), pub = decode(p.enc); expect(out.cells.filter(k => k === 'u').length).toBe(hid.length); out.cells.forEach((k, i) => { if (pub.cells[i] !== 'u') expect(k).toBe(pub.cells[i] === 's' ? 'o' : lay.cells[i]); });
  expect(decode(projectMap({ ...m, label: 'Farm', mood: rec.mood, unrevealed: [], secret: ['0,0'], entries: [] }).mood.lay).cells[0]).toBe('o'); expect(projectMap({ w: 3, h: 3, cells: Array(9).fill('o'), mood: rec.mood, entries: [] }).mood.lay, 'of another size').toBeUndefined();
  for (const bad of ['3x3:9s', 'x', null, '3x3:8o', { a: 1 }]) { expect(layOk(bad)).toBe(false); expect(cleanMood({ time: 'noon', sky: 'clear', far: 9, lay: bad }).lay).toBeUndefined(); } expect(shownLay('3x3:9o', Array(4))).toBe('');
  const f = frameOf({ map: { ...pub, mood: cleanMood(p.mood) }, pos: {}, cards: {} }, 'came'); expect(f.lay).toBe(p.mood.lay); expect(cleanRows([{ i: 0, ...f }])[0].lay).toBe(p.mood.lay);
  const at = floorsOf({ kit: 'farm', lay: '3x1:1o1d1D' }); expect([at(0, 0), at(1, 0), at(2, 0), at(3, 0)]).toEqual(['grass', 'dirt', 'wood', 'grass']); expect(kitOn('farm', 'wood')).toBe('room'); expect(kitOn('farm', 'straw')).toBe('barn'); expect(kitOn('farm', 'grass')).toBe('farm');
});
test('@quick a road leads to farms from town, forest and coast, and only a cellar lies under one', () => {
  for (const [place, land] of [['street-market', 'town'], ['forest', 'forest'], ['coast', 'coast']]) expect(beyond({ place, land }, 'n', 0), place).toContain('farm'); expect(beyond({ place: 'desert', land: 'desert' }, 'n', 0)).not.toContain('farm');
  expect(beyond({ place: 'farm', land: 'town' }, 'down', -1)).toEqual(['cellar']); expect(beyond({ place: 'farm', land: 'town' }, 'n', 0)).toContain('street-market'); expect(landFor('farm', null)).toBe('town');
});
