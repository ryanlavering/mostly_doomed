// MD-24: what stands about in a room: the lists, how many, where they stand, what they hide.
import { test, expect } from './helpers/app.mjs';
import * as F from '../src/map/features.js';
import { PLACES, SIZES, PRIZES, sidesOf } from '../src/map/scenetables.js';
import { LAYOUTS, generate, reach } from '../src/map/gen.js';
import { kindAt } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';

test('@quick every place has its own list: eight or more, no name twice, texts that fit a phone', () => {
  expect(Object.keys(F.FEATURES).sort()).toEqual(PLACES.map(p => p.id).sort()); const bad = [];
  for (const [place, rows] of Object.entries(F.FEATURES)) {
    if (rows.length < 8) bad.push(`${place}: only ${rows.length}`); if (new Set(rows.map(r => r[0])).size !== rows.length) bad.push(`${place}: a name twice`);
    for (const [name, text, found, at] of rows) if (!/^(an?|the) \S/.test(name) || name.length > 30 || !text || text.length > 90 || !found || found.length > 100 || !'wor'.includes(at)) bad.push(`${place}: ${name} (${name.length}, ${text.length}, ${found.length})`);
  }
  expect(bad).toEqual([]); expect(F.skillFor('forest')).toBe('perception'); expect(F.skillFor('crypt')).toBe('investigation');
});

test('@quick over all places, layouts and sizes: enough of them, on dry floor one can walk to, off the ways and doors, apart; the same seed gives the same', () => {
  const bad = [], n = { all: 0, hides: 0, loot: 0, door: 0, doors: 0 }, counts = {}, fit = { w: [0, 0], o: [0, 0] };
  for (const z of SIZES) for (const { id: place } of PLACES) for (const layout of LAYOUTS) for (let s = 1; s <= 2; s++) {
    const map = generate({ place, layout, ...sidesOf(z, mulberry32(s * 77 + place.length)), seed: s * 131 }), make = () => F.featuresFor({ map, place, rng: mulberry32(s * 17 + layout.length), danger: s === 1 ? 0 : 5 }), list = make(), say = w => bad.push(`${z.id} ${place}/${layout}/${s}: ${w}`);
    (counts[z.id] ||= []).push(list.length); if (list.length < 2 || list.length > 10) say(`${list.length} of them`); if (map.secret.length) n.doors++;
    expect(make()).toEqual(list); expect(new Set(list.map(f => f.id)).size).toBe(list.length); expect(new Set(list.map(f => f.name)).size).toBe(list.length);
    const got = reach(map, map.entries[0].x, map.entries[0].y, map.secret);
    for (const f of list) {
      const k = kindAt(map, f.x, f.y), row = F.FEATURES[place].find(r => r[0] === f.name), side = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => kindAt(map, f.x + a, f.y + b)), wall = 'ht'.includes(k) || side.includes('s'); n.all++;
      if (!'odht'.includes(k) || !got.has(f.y * map.w + f.x)) say(`${f.name} on ${k}`); if (map.entries.some(e => Math.max(Math.abs(e.x - f.x), Math.abs(e.y - f.y)) < 2)) say(`${f.name} in the way`);
      if (list.some(g => g !== f && Math.max(Math.abs(g.x - f.x), Math.abs(g.y - f.y)) < 3)) say(`${f.name} too close`); if (f.dc < 10 || f.dc > 15) say(`DC ${f.dc}`);
      if (side.some((c, i) => 'DLO'.includes(c) && !map.secret.includes([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${f.x + a},${f.y + b}`)[i]))) say(`${f.name} before a door`);
      if (fit[row[3]]) fit[row[3]][(row[3] === 'w') === wall ? 0 : 1]++;
      if (f.hides) { n.hides++; expect(f.hides.text).toBe(row[2]); if (f.hides.loot) { n.loot++; expect(PRIZES.map(p => p.less)).toContain(f.hides.loot); } if (f.hides.door) { n.door++; expect(map.secret).toContain(f.hides.door); } }
    }
  }
  expect(bad.slice(0, 8)).toEqual([]); const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
  expect(n.hides / n.all).toBeGreaterThan(.27); expect(n.hides / n.all).toBeLessThan(.4); expect(n.loot / n.hides).toBeGreaterThan(.25); expect(n.loot / n.hides).toBeLessThan(.42); expect(n.door).toBeGreaterThan(0);
  expect(fit.w[1] / fit.w[0]).toBeLessThan(.05); expect(fit.o[1] / fit.o[0]).toBeLessThan(.05); expect(mean(counts.huge)).toBeGreaterThan(mean(counts.tiny) + 3);
});

test('@quick a square in use stays free, and a map with no list gets none', () => {
  const map = generate({ place: 'crypt', layout: 'one-big-space', w: 16, h: 13, seed: 5 }), taken = F.spotsFor(map).filter(s => (s.x + s.y) % 2), list = F.featuresFor({ map, place: 'crypt', rng: mulberry32(3), taken });
  expect(list.length).toBeGreaterThan(0); expect(list.filter(f => taken.some(t => t.x === f.x && t.y === f.y))).toEqual([]); expect(F.featuresFor({ map, place: 'moon' })).toEqual([]);
});
