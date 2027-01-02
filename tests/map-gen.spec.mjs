// PD-449: the random map generator (src/map/gen.js). Every place in every layout, over hundreds of seeds, gives a map that can be played.
import { test, expect } from '@playwright/test';
import { generate, generateTries, check, reach, PLACES, LAYOUTS, builderOf } from '../src/map/gen.js';
import { sampleMap, sampleExport } from '../src/map/samples.js';
import { decode, encode, KINDS } from '../src/map/grid.js';
import { distances, startSpots } from '../src/map/scene.js';
import { largeOf, KITS } from '../src/map/tiles.js';
import { PLACES as TABLE } from '../src/map/scenetables.js';
import { wayDir } from '../src/map/entries.js';

const SIZES = [[24, 18], [16, 16], [40, 30], [30, 16], [16, 30], [14, 12], [12, 17], [46, 34], [28, 40]], SEEDS = 240;

test('@quick the ids: fourteen places, six layouts, three builders', () => {
  expect(PLACES).toEqual(['warehouse', 'tavern', 'street-market', 'sewer', 'crypt', 'cave', 'mine', 'forest', 'desert', 'swamp', 'coast', 'ruined-keep', 'cellar', 'upper-floor', 'farm']);
  expect(LAYOUTS).toEqual(['one-big-space', 'two-halves', 'ring', 'maze-of-rooms', 'long-passage', 'split-by-water-or-a-chasm']);
  expect([...new Set(PLACES.map(builderOf))].sort()).toEqual(['caves', 'open', 'rooms']);
  expect(() => generate({ place: 'moon', layout: 'ring' })).toThrow();
  expect(() => generate({ place: 'cave', layout: 'spiral' })).toThrow();
});

for (const place of PLACES) {
  test(`@quick ${place}: every layout over ${SEEDS} seeds is reachable, has a way in for six, room for monsters and cover`, () => {
    const bad = [], count = {}; let made = 0, tries = 0; const t0 = Date.now();
    for (const layout of LAYOUTS) for (let seed = 1; seed <= SEEDS; seed++) {
      const [w, h] = SIZES[seed % 3 ? 0 : (seed / 3) % SIZES.length], r = generateTries({ place, layout, w, h, seed }), m = r.map, at = `${layout} ${w}x${h} seed ${seed}`;
      made++; tries += r.tries;
      if (!r.tries) bad.push(at + ': fell back to the plain map');
      if (check(m)) bad.push(at + ': ' + check(m));
      const e = m.entries[0], got = reach(m, e.x, e.y, m.secret);   // the same promises, measured here rather than taken from check()
      if (m.cells.some((k, i) => !'sHT'.includes(k) && !got.has(i) && !m.secret.includes((i % w) + ',' + Math.floor(i / w)))) bad.push(at + ': floor cut off');
      if (m.cells.includes('L')) bad.push(at + ': a locked door');
      if (startSpots(m, [1, 2, 3, 4, 5, 6], [e.x, e.y]).length < 6) bad.push(at + ': no room for six');
      if ([...distances(m, e)].filter(([i, n]) => n >= 6 && m.cells[i] === 'o').length < 12) bad.push(at + ': no room for monsters');
      if (m.cells.filter(k => 'htHT'.includes(k)).length < 6) bad.push(at + ': no cover');
      count[m.entries.length] = (count[m.entries.length] || 0) + 1; if (m.entries.length > 4 || new Set(m.entries.map(x => x.name)).size !== m.entries.length) bad.push(at + ': too many ways, or two of one name');
      m.entries.slice(2).forEach((x, i) => { if (m.entries.slice(0, 2 + i).some(y => wayDir(m, y) === wayDir(m, x))) bad.push(at + ': a further way leads where another does'); });
      for (const o of m.entries.slice(1)) {   // and a way out, or more: across the map, by the edge, on open floor the party can walk to and stand on
      if (!o || o.name === e.name) bad.push(at + ': not two ways, each with its own name');
      else {
        if ((o === m.entries[1] || !o.dir) && Math.min(o.x, o.y, w - 1 - o.x, h - 1 - o.y) > 1 || m.cells[o.y * w + o.x] !== 'o' || !got.has(o.y * w + o.x)) bad.push(at + ': way out not on open floor by the edge');
        if (Math.max(Math.abs(o.x - e.x), Math.abs(o.y - e.y)) < (o === m.entries[1] ? 8 : 6)) bad.push(at + ': way out too near');
        if (startSpots(m, [1, 2, 3, 4, 5, 6], [o.x, o.y]).length < 6) bad.push(at + ': no room for six at the way out');
      }
      }
      if (!m.entries[1]) bad.push(at + ': no way out');
      if (m.w !== w || m.h !== h || m.cells.length !== w * h || m.cells.some(k => !KINDS.includes(k))) bad.push(at + ': bad size or cells');
      if (builderOf(place) !== 'open' && m.cells.some((k, i) => k !== 's' && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1))) bad.push(at + ': open border');
    }
    expect(bad.slice(0, 8)).toEqual([]); expect((count[3] || 0) + (count[4] || 0), JSON.stringify(count)).toBeGreaterThan(made * 0.4);   // journeys branch
    expect(tries / made).toBeLessThan(2);
    expect((Date.now() - t0) / made, 'ms per map').toBeLessThan(10);
  });
}

test('@quick the same input gives the same map, another seed another one, and it loads as a sample map does', () => {
  for (const place of PLACES) for (const layout of LAYOUTS) {
    const o = { place, layout, w: 24, h: 18, seed: 7 }, a = generate(o);
    expect(generate(o)).toEqual(a);
    expect(generate({ ...o, seed: 8 }).cells).not.toEqual(a.cells);
    expect(a.seed).toBe(7); expect(a.label.length).toBeGreaterThan(0); expect(a.start).toEqual([a.entries[0].x, a.entries[0].y]);
    const m = sampleMap(a), x = sampleExport(a);
    expect([m.cells, m.secret, m.label, m.entries]).toEqual([a.cells, a.secret, a.label, a.entries]);
    expect(x.enc).toBe(encode(a)); expect(decode(x.enc).cells).toEqual(a.cells); expect(x.entries).toEqual(a.entries);
  }
  expect(generate({ place: 'cave', layout: 'ring', w: 3, h: 200, seed: 'abc' })).toMatchObject({ w: 12, h: 48, seed: 'abc' });
});

test('@quick a secret door is a shortcut, never the only way', () => {
  let n = 0;
  for (let seed = 1; seed <= 60; seed++) { const m = generate({ place: 'crypt', layout: 'maze-of-rooms', seed }); for (const c of m.secret) { n++; const [x, y] = c.split(',').map(Number); expect(m.cells[y * m.w + x]).toBe('D'); } }
  expect(n).toBeGreaterThan(5);
});

test('@quick a map can be made to be entered from a given side, or by stairs from above or below', () => {
  const bad = [];
  for (const place of PLACES) for (const layout of LAYOUTS) for (const arrive of ['n', 's', 'e', 'w', 'up', 'down']) for (let seed = 1; seed <= 6; seed++) {
    const m = generate({ place, layout, seed, arrive }), at = `${place} ${layout} ${arrive} ${seed}`, dir = wayDir(m, m.entries[0]);
    if (check(m)) bad.push(at + ': ' + check(m));
    if (arrive === 'up' && builderOf(place) === 'open' ? dir.length > 1 : dir !== arrive) bad.push(`${at}: arrives by ${m.entries[0].name}, ${dir}`);
    if (m.entries[0].name === m.entries[1].name) bad.push(at + ': two ways of one name');
  }
  expect(bad.slice(0, 8)).toEqual([]);
});
test('@quick an upper floor always has a way down, wherever the party comes from', () => {
  for (const arrive of [null, 'n', 's', 'e', 'w', 'up', 'down']) for (let seed = 1; seed <= 12; seed++) { const m = generate({ place: 'upper-floor', layout: LAYOUTS[seed % LAYOUTS.length], seed, arrive }), dirs = m.entries.map(e => e.dir); expect(dirs.filter(d => d === 'down'), `${arrive} ${seed}: ${JSON.stringify(m.entries)}`).toHaveLength(1); }
});
test('@quick MD-172: tables and chairs stand in lines of three at most, a clear square around each', () => {
  for (const place of ['tavern', 'upper-floor']) for (const layout of LAYOUTS) for (const [w, h] of [[16, 13], [24, 18], [40, 30]]) for (let seed = 1; seed <= 6; seed++) {
    const m = generate({ place, layout, w, h, seed }), at = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && 'ht'.includes(m.cells[y * m.w + x]), seen = new Set(), tag = `${place} ${layout} ${w} ${seed}`; let groups = 0;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (!at(x, y) || seen.has(x + ',' + y)) continue; const g = [[x, y]]; seen.add(x + ',' + y); groups++;
      for (const [a, b] of g) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(a + i, b + j) && !seen.has((a + i) + ',' + (b + j))) { seen.add((a + i) + ',' + (b + j)); g.push([a + i, b + j]); }
      expect(g.length, tag).toBeLessThanOrEqual(3); expect(new Set(g.map(c => c[0])).size === 1 || new Set(g.map(c => c[1])).size === 1, tag).toBe(true);
    }
    expect(groups, tag).toBeGreaterThan(2);
  }
});
test('@quick MD-173: a street market has rows of green along its walls, and its goods stand off them', () => {
  let maps = 0, green = 0; for (const layout of LAYOUTS) for (const [w, h] of [[16, 13], [24, 18], [40, 30]]) for (let seed = 1; seed <= 8; seed++) {
    const m = generate({ place: 'street-market', layout, w, h, seed }), at = (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? '' : m.cells[y * m.w + x], wall = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b) === 's'); let row = 0;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (at(x, y) === 'h' && wall(x, y)) for (const [a, b] of [[1, 0], [0, 1]]) if ([1, 2].every(n => at(x + a * n, y + b * n) === 'h' && wall(x + a * n, y + b * n))) row++;
    maps++; if (row) green++;
  }
  expect(green / maps).toBeGreaterThan(.8);
});
test('@quick MD-174: markets, crypts, ruined keeps and forests hold a large thing or two, never on the way in or out', () => {
  for (const place of ['street-market', 'crypt', 'ruined-keep', 'forest']) { const kit = TABLE.find(p => p.id === place).kit; expect(KITS[kit]).toBeTruthy(); let maps = 0, some = 0;
    for (const layout of LAYOUTS) for (const [w, h] of [[24, 18], [30, 22]]) for (let seed = 1; seed <= 6; seed++) {
      const m = generate({ place, layout, w, h, seed }), at = (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? undefined : m.cells[y * m.w + x], l = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const q = largeOf(at(x, y), x, y, at, kit); if (q && q.pic !== 'post' && !q.qx && !q.qy) l.push([x, y]); }
      for (const [x, y] of l) expect(at(x, y), place).toMatch({ crypt: /[HT]/, 'ruined-keep': /[hT]/, 'street-market': /[hT]/, forest: /t/ }[place]);   // MD-183: statues and sarcophagi block
      maps++; if (l.length) some++; expect(l.length, `${place} ${layout} ${w} ${seed}`).toBeLessThanOrEqual(5); for (const e of m.entries) expect(at(e.x, e.y)).toBe('o');
    }
    expect(some / maps, place).toBeGreaterThan(.5); }
});
