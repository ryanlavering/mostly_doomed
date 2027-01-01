// MD-5: the places of a game as one world that makes sense.
import { test, expect } from './helpers/app.mjs';
import { needed, overNothing, houseOf, houseWays, fitting, TOWER_TOP, HALLS, emptyWorld, addPlace, past, beyond, walked, farSpot, landFor, isSurface, belowNow, upChance, upward, downward, riskAt, gainAt, waysOf, openWay, nodeAt, toUnknown, publicPlace, cleanPlace, stepFrom, floorOf, LANDS } from '../src/map/world.js';
import { OPPOSITE, wayDir, arriveBy } from '../src/map/entries.js';
import { generate, reach, LAYOUTS, PLACES } from '../src/map/gen.js';
import { prizeOf } from '../src/map/treasure.js';
import { TOUGH } from '../src/map/scene.js';
import { sampleExport, SAMPLES } from '../src/map/samples.js';
import { sceneMap, fitSides } from '../src/map/scenemap.js';
import { PLACES as PLACES_ALL } from '../src/map/scenetables.js';
import { decode, encode, makeMap, setKind, kindAt } from '../src/map/grid.js';

const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const ALL = [...new Set([...PLACES, 'cellar', 'upper-floor'])], OUT = ['street-market', 'farm', 'forest', 'desert', 'swamp', 'coast'], SIDES = ['n', 's', 'e', 'w'];

test('@quick the owner\'s rules: what may lie past a way', () => {
  const bad = [], must = (ok, what) => { if (!ok && bad.length < 10) bad.push(what); };
  const all = (place, land, dir, z) => new Set(beyond({ place, land }, dir, z));
  for (const b of ['tavern', 'warehouse']) { expect([...all(b, 'town', 'up', 1)]).toEqual(['upper-floor']); expect([...all(b, 'town', 'e', 0)]).toEqual(['street-market']); expect(all(b, 'town', 'down', -1)).toEqual(new Set(['cellar', 'sewer', 'crypt'])); }
  for (const land of LANDS) for (const place of ALL) for (const dir of [...SIDES, 'up', 'down']) for (let z = -3; z <= 3; z++) {
    const l = beyond({ place, land }, dir, z), says = `${place} (${land}) ${dir} to ${z}: ${l}`, none = (...x) => !l.some(p => x.includes(p));
    must(l.length > 0 && l.every(p => ALL.includes(p)), says);
    must(z === 0 || none(...OUT), says);   // the open sky is on the ground only
    must(z <= 0 || l.every(p => p === 'upper-floor' || p === 'ruined-keep' && ['cave', 'mine', 'ruined-keep'].includes(place)), says);   // MD-136: a keep on the hill over a mine must(z < 0 || none('sewer', 'crypt', 'cellar'), says);
    must(land === 'town' || ['sewer', 'cellar', 'tavern', 'warehouse', 'street-market', 'farm'].includes(place) || none('sewer', 'cellar'), says);   // no sewer under a desert
    must(z !== 0 || !SIDES.includes(dir) || none('tavern', 'warehouse') || place === 'street-market', says);   // a tavern is reached from a street
  }
  expect(bad).toEqual([]);
  expect(all('cave', 'desert', 'up', 0)).toEqual(new Set(['desert', 'ruined-keep'])); expect(all('sewer', 'town', 'up', 0)).toEqual(new Set(['street-market']));
});

// MD-136 (owner, 2026-12-27): "I notice my parties ending up in endless mines."
test('@quick after five encounters below, the party makes for the surface', () => {
  for (const land of LANDS) for (const place of ['cave', 'mine']) for (const z of [0, 1, 2]) expect(beyond({ place, land }, 'up', z).every(isSurface), `${place} ${land} up to ${z}`).toBe(true);
  expect(PLACES.filter(p => !isSurface(p)).sort()).toEqual(['cave', 'cellar', 'crypt', 'mine', 'sewer']);
  expect([belowNow(undefined, 'mine', true), belowNow(3, 'cave', true), belowNow(3, 'cave', false), belowNow(7, 'tavern', true), belowNow(7, 'forest', false)]).toEqual([1, 4, 3, 0, 0]);
  expect([upChance(0), upChance(4), upChance(5), upChance(9), upChance(30)]).toEqual([0, 0, 0.75, 1, 1]); expect(upChance(6)).toBeGreaterThan(upChance(5));
  const node = (id, place, at, dirs, taken) => ({ id, place, land: 'forest', at, name: id, ways: dirs.map(dir => ({ x: 0, y: 0, name: dir, dir })), taken });
  const w = { v: 1, n: 3, here: 'p3', nodes: { p1: node('p1', 'forest', [0, 0, 0], ['down'], ['down']), p2: node('p2', 'cave', [0, 0, -1], ['up', 'e'], ['up', 'e']), p3: node('p3', 'mine', [1, 0, -1], ['w', 's', 'down'], ['w']) } };
  expect(upward(w, 'p3')).toEqual(['w']); expect(upward(w, 'p2')).toEqual(['up']); expect(upward(w, 'p1')).toBe(null);   // back the way they came, a few places
  const shaft = { ...w, nodes: { ...w.nodes, p3: node('p3', 'mine', [1, 0, -1], ['w', 's', 'up'], ['w']) } }; expect(upward(shaft, 'p3')).toEqual(['up']); expect(upward(shaft, 'p3', n => n.ways.filter(x => x.dir !== 'up'))).toEqual(['w']);   // a shaft here, once it has been seen
  const lost = { v: 1, n: 1, here: 'p3', nodes: { p3: node('p3', 'mine', [1, 0, -1], ['s', 'down'], []) } }; expect(upward(lost, 'p3')).toEqual(['s']);   // no way up known: at least not deeper
  expect(upward({ ...lost, nodes: { p3: node('p3', 'mine', [1, 0, -1], ['down'], []) } }, 'p3')).toBe(null); expect(upward({ ...lost, nodes: { p3: node('p3', 'mine', [0, 0, 0], ['e', 'down'], []) } }, 'p3')).toEqual(['e']);   // out of the hillside
});

test('@quick MD-138: the order to go deep leads to a way down, a few places back when there is none here', () => {
  const node = (id, place, at, dirs, taken) => ({ id, place, land: 'forest', at, name: id, ways: dirs.map(dir => ({ x: 0, y: 0, name: dir, dir })), taken });
  const w = { v: 1, n: 2, here: 'p2', nodes: { p1: node('p1', 'cave', [0, 0, -1], ['e', 'down'], ['e']), p2: node('p2', 'crypt', [1, 0, -1], ['w', 'up', 's'], ['w']) } };
  expect(downward(w, 'p1')).toEqual(['down']); expect(downward(w, 'p2')).toEqual(['w']); const deep = { ...w, nodes: { ...w.nodes, p1: node('p1', 'cave', [0, 0, -1], ['e'], ['e']) } }; expect(downward(deep, 'p2')).toEqual(['s']);
  expect(downward({ ...deep, nodes: { p2: node('p2', 'crypt', [1, 0, -1], ['up'], []) } }, 'p2')).toBe(null);
});

test('@quick MD-139: each floor away from the ground is more dangerous, and richer still', () => {
  expect([0, 1, -1, -4].map(riskAt).map(x => +x.toFixed(2))).toEqual([1, 1.15, 1.15, 1.6]); for (const z of [-4, -2, 1, 2]) expect(gainAt(z)).toBeGreaterThan(riskAt(z)); expect(gainAt(0)).toBe(1);
  const o = { levels: [1], tough: TOUGH.hard }; expect(prizeOf('coins', { ...o, tough: TOUGH.hard * gainAt(-4) })).toBe('a pouch of 90 gp'); expect(prizeOf('coins', o)).toBe('a pouch of 40 gp'); expect(prizeOf('dagger', { ...o, deep: 4 })).toBe('a +1 dagger'); expect(prizeOf('potion', { ...o, deep: 4 })).toBe('a potion of greater healing'); expect(prizeOf('dagger', o)).toBe('a silvered dagger');
});

/** One journey: `steps` ways taken at random. Every new place gets up to four ways of its own, as maps with more ways will have. */
function journey(seed, steps) {
  const r = rng(seed), pick = l => l[Math.floor(r() * l.length)]; let w = emptyWorld(), id; const first = pick(PLACES), made = [];
  const ways = (place, back) => { const d = new Set(back ? [back] : []); const can = [...SIDES, ...(OUT.includes(place) ? ['down'] : place === 'upper-floor' ? ['down', 'up'] : ['down', 'up'])]; for (let i = 0; i < 3; i++) d.add(pick(can)); return [...d].map((dir, i) => ({ x: i, y: 0, name: dir, dir })); };
  [w, id] = addPlace(w, { place: first, at: farSpot(w, first), land: landFor(first), ways: ways(first) }); w = { ...w, here: id };
  for (let i = 0; i < steps; i++) {
    const from = w.nodes[w.here], dir = pick(from.ways).dir, p = past(w, from.id, dir); let to = p.node && p.node.id;
    if (!to) { const place = pick(p.places), w0 = w, air = overNothing(w, p.at, place); [w, to] = addPlace(w, { place, at: p.at, land: landFor(place, from), ways: ways(place, OPPOSITE[dir]).filter(x => x.dir === OPPOSITE[dir] || !air.includes(x.dir)) }); made.push({ from, dir, to: w.nodes[to], can: p.places, want: needed(w0, p.at) }); }
    else if (!w.nodes[to].ways.some(x => x.dir === OPPOSITE[dir])) w = { ...w, nodes: { ...w.nodes, [to]: { ...w.nodes[to], ways: [...w.nodes[to].ways, { x: 0, y: 0, name: 'new', dir: OPPOSITE[dir] }] } } };
    w = walked(w, from.id, dir, to);
  }
  return { w, made };
}
test('@quick thousands of random journeys: every new place makes sense, every join holds from both sides, nobody is stuck', () => {
  let places = 0, joins = 0; const bad = [], must = (ok, what) => { if (!ok && bad.length < 10) bad.push(what); };   // one check at the end: half a million of them are slow
  for (let s = 1; s <= 3000; s++) {
    const { w, made } = journey(s, 30); places += Object.keys(w.nodes).length; joins += 30 - made.length;
    for (const { from, dir, to, can, want } of made) must(want ? can.includes(to.place) : beyond(from, dir, to.at[2]).includes(to.place), `seed ${s}: ${from.place} ${dir} to ${to.place}`);
    const at = new Set(); for (const n of Object.values(w.nodes)) {
      const says = `seed ${s}: ${n.place} at ${n.at}`; must(!at.has(n.at.join()), says + ': two on one spot'); at.add(n.at.join()); must(n.ways.length > 0, says + ': no way'); must(LANDS.includes(n.land), says + ': land');
      must(!OUT.includes(n.place) || n.at[2] === 0, says + ': open sky off the ground');
      if (n.at[2] > 0) must(Object.values(w.nodes).every(o => o.at[0] !== n.at[0] || o.at[1] !== n.at[1] || o.at[2] < 0 || o.at[2] >= n.at[2] || BUILT.includes(o.place) || ['cave', 'mine'].includes(o.place) && (n.place === 'ruined-keep' || n.at[2] > 1 && Object.values(w.nodes).every(k => k.at.join() !== [n.at[0], n.at[1], 1].join() || k.place === 'ruined-keep'))), says + ': stands on nothing');   // MD-273
      for (const d of n.taken) { const o = past(w, n.id, d).node; must(o && o.taken.includes(OPPOSITE[d]) && past(w, o.id, OPPOSITE[d]).node.id === n.id && n.ways.some(x => x.dir === d), says + `: ${d} does not hold`); }
    }
    must(w.nodes[w.here], `seed ${s}: nowhere`);
  }
  expect(bad).toEqual([]);
  expect(places).toBeGreaterThan(20000); expect(joins).toBeGreaterThan(20000);
});
test('@quick under a desert one stays under the desert; the road back to a way nobody took', () => {
  const from = { place: 'desert', land: 'desert' }; expect(landFor('cave', from)).toBe('desert'); expect(landFor('crypt', { place: 'cave', land: 'desert' })).toBe('desert'); expect(landFor('coast', from)).toBe('coast'); expect(landFor('sewer')).toBe('town');
  let w = emptyWorld(), a, b, c; const way = (...d) => d.map(dir => ({ x: 0, y: 0, name: dir, dir }));
  [w, a] = addPlace(w, { place: 'forest', land: 'forest', at: [0, 0, 0], ways: way('e', 'n') }); [w, b] = addPlace(w, { place: 'cave', land: 'forest', at: [1, 0, 0], ways: way('w', 'down') }); [w, c] = addPlace(w, { place: 'crypt', land: 'forest', at: [1, 0, -1], ways: way('up') });
  w = walked(walked(w, a, 'e', b), b, 'down', c); expect(w.here).toBe(c); expect(toUnknown(w)).toEqual(['up', 'w']); expect(toUnknown(w, a)).toEqual([]); expect(toUnknown(w, c, n => n.id === a ? way('e') : n.ways)).toBe(null);
  expect(() => addPlace(w, { place: 'cave', land: 'forest', at: [1, 0, 0] })).toThrow(); expect(nodeAt(w, farSpot(w, 'sewer'))).toBe(null); expect(farSpot(w, 'sewer')[2]).toBe(floorOf('sewer'));
});
test('@quick maps that grow together: every map can be given a way on every side, on floor one can walk to', () => {
  const maps = SAMPLES.map(s => { const r = sampleExport(s); return { m: decode(r.enc), entries: r.entries || [], secret: r.secret || [], id: s.id }; });
  for (const place of PLACES) for (const layout of LAYOUTS) for (let seed = 1; seed <= 4; seed++) { const m = generate({ place, layout, seed }); maps.push({ m, entries: m.entries, secret: m.secret || [], id: `${place} ${layout} ${seed}` }); }
  for (const { m, entries, id } of maps) for (const dir of Object.keys(OPPOSITE)) {
    const l = openWay(m, entries, dir); expect(l, `${id} ${dir}`).toBeTruthy(); const e = l.find(x => wayDir(m, x) === dir); expect(e, `${id} ${dir}`).toBeTruthy(); expect(['o', 'd', 'w'].includes(kindAt(m, e.x, e.y)), `${id} ${dir}`).toBe(true);
    if (!entries.some(x => wayDir(m, x) === dir)) { expect(l.length).toBe(entries.length + 1); expect(kindAt(m, e.x, e.y)).toBe('o'); expect(reach(m, entries[0].x, entries[0].y, []).has(e.y * m.w + e.x), `${id} ${dir} cut off`).toBe(true); expect(arriveBy(m, l, dir)[0]).toEqual(e); }
  }
});
test('@quick the world map tells players only what they have seen', () => {
  const m = makeMap(16, 16, 'u'); for (let x = 0; x < 8; x++) setKind(m, x, 5, 'o');
  const node = { id: 'p1', place: 'cave', land: 'forest', at: [0, 0, 0], name: 'Cave', taken: ['w'], ways: [{ x: 0, y: 5, name: 'Mouth', dir: 'w' }, { x: 15, y: 9, name: 'Secret tunnel', dir: 'e' }], rec: { secret: ['3,3'] } };
  const p = publicPlace(node, m); expect(p.ways).toEqual([{ x: 0, y: 5, dir: 'w', name: 'Mouth', taken: true }]); expect(JSON.stringify(p)).not.toMatch(/Secret|secret|land|rec/); expect(cleanPlace(JSON.parse(JSON.stringify(p)))).toEqual(p);
  for (const bad of [null, {}, { ...p, id: 'x' }, { ...p, at: [0, 0] }, { ...p, enc: '9' }, { ...p, at: [0, 0, 1e9] }]) expect(cleanPlace(bad)).toBe(null);
  expect(encode(decode(p.enc))).toBe(p.enc); expect(stepFrom([0, 0, 0], 'down')).toEqual([0, 0, -1]);
});

const BUILT = ['tavern', 'warehouse', 'upper-floor', 'ruined-keep'];
test('@quick MD-273: under a room upstairs comes a house and nothing else, also under one that can only be reached by a balcony; a way out over the street is no way', () => {
  const way = (...d) => d.map(dir => ({ x: 0, y: 0, name: dir, dir })); let w = emptyWorld(), t, u, s;
  [w, t] = addPlace(w, { place: 'tavern', land: 'town', at: [0, 0, 0], ways: way('up', 'e', 'w') }); [w, u] = addPlace(w, { place: 'upper-floor', land: 'town', at: [0, 0, 1], ways: way('down', 'e') });
  expect(needed(w, [1, 0, 0])).toEqual(['tavern', 'warehouse']); expect(past(w, t, 'e').places).toEqual(['tavern', 'warehouse']); expect(past(w, t, 'w').places).toEqual(['street-market']); expect(needed(w, [-1, 0, 0])).toBeNull(); expect(needed(w, [1, 0, -1])).toBeNull();
  [w, s] = addPlace(w, { place: 'street-market', land: 'town', at: [-1, 0, 0], ways: way('e') }); expect(overNothing(w, [0, 0, 1], 'upper-floor')).toEqual(['w']); expect(overNothing(w, [0, 0, 0], 'tavern')).toEqual([]);
  [w] = addPlace(w, { place: 'upper-floor', land: 'town', at: [5, 5, 2], ways: way('down') }); expect(needed(w, [5, 5, 1])[0]).toBe('upper-floor'); expect(needed(w, [5, 5, 0])).toEqual(['tavern', 'warehouse']); [w] = addPlace(w, { place: 'ruined-keep', land: 'forest', at: [9, 9, 1], ways: way('down') }); expect(needed(w, [9, 9, 0])).toEqual(['ruined-keep', 'cave', 'mine']);
});
test('@quick MD-273: a map upstairs is no bigger than the one under it, and one under a known floor is no smaller, whichever way either lies', () => {
  let w = emptyWorld(), a, b; [w, a] = addPlace(w, { place: 'tavern', land: 'town', at: [0, 0, 0] }); w.nodes[a] = { ...w.nodes[a], w: 16, h: 22 }; expect(fitting(w, [0, 0, 1])).toEqual({ most: [16, 22] }); expect(fitting(w, [1, 0, 0])).toEqual({});
  [w, b] = addPlace(w, { place: 'upper-floor', land: 'town', at: [4, 0, 1] }); w.nodes[b] = { ...w.nodes[b], w: 20, h: 14 }; expect(fitting(w, [4, 0, 0])).toEqual({ least: [20, 14] }); expect(fitting(w, [5, 0, 1], w.nodes[b])).toEqual({ most: [20, 14] });
  expect(fitSides({ w: 40, h: 30 }, { most: [16, 22] })).toEqual({ w: 22, h: 16 }); expect(fitSides({ w: 14, h: 12 }, { least: [14, 20] })).toEqual({ w: 20, h: 14 }); expect(fitSides({ w: 24, h: 18 })).toEqual({ w: 24, h: 18 });
  for (let i = 1; i < 40; i++) { const r = rng(i), m = decode(sceneMap({ time: 1, place: PLACES_ALL.findIndex(p => p.id === 'upper-floor') + 1, layout: 1 + i % 6, trouble: 1, weather: 1, size: 1 + i % 5, fit: { most: [16, 22] } }, r).enc); expect(Math.max(m.w, m.h)).toBeLessThanOrEqual(22); expect(Math.min(m.w, m.h)).toBeLessThanOrEqual(16); }
});
test('@quick MD-274: a building is a tower or a palace, the same on every floor: towers climb with hardly a bridge, palaces spread over a floor and stop', () => {
  const count = { tower: [0, 0, 0, 0], palace: [0, 0, 0, 0] };   // floors above the ground, sideways ways on them, the highest, the most rooms on one
  for (let i = 1; i <= 300; i++) {
    const r = rng(i); let w = emptyWorld(), todo = [[[0, 0, 0], 'tavern', null, null]]; const as = new Set(); let guard = 0;
    while (todo.length && guard++ < 60) {
      const [at, place, from, dir] = todo.shift(); if (nodeAt(w, at)) continue; const m = makeMap(16, 14), back = dir && OPPOSITE[dir], house = houseOf(w, at, place, from, r), first = back ? { x: 8, y: 7, name: 'back', dir: back } : { x: 1, y: 7, name: 'in', dir: 'w' }, list = houseWays(w, m, [first, { x: 14, y: 2, name: 'more', dir: 'e' }], { at, place, house, back }, r); let id; [w, id] = addPlace(w, { place, land: 'town', at, ways: waysOf(m, list) }); w.nodes[id] = { ...w.nodes[id], house };
      if (at[2] > 0 || !from) for (const e of w.nodes[id].ways) if (e.dir === 'up' || at[2] > 0 && e.dir !== 'down') todo.push([stepFrom(at, e.dir), 'upper-floor', w.nodes[id], e.dir]);
    }
    const all = Object.values(w.nodes), home = all[0].house, mine = all.filter(n => n.house.id === home.id && n.at[2] > 0), c = count[home.as]; all.forEach(n => as.add(n.house.as)); for (const n of mine) { c[0]++; c[1] += n.ways.filter(e => SIDES.includes(e.dir)).length; c[2] = Math.max(c[2], n.at[2]); c[3] = Math.max(c[3], mine.filter(o => o.at[2] === n.at[2]).length); } for (const n of mine) expect(all.filter(o => o.at[0] === n.at[0] && o.at[1] === n.at[1]).every(o => o.house.id === n.house.id)).toBe(true);
  }
  const { tower: T, palace: P } = count; expect(T[0]).toBeGreaterThan(100); expect(P[0]).toBeGreaterThan(100); expect(T[1] / T[0]).toBeLessThan(.3); expect(P[1] / P[0]).toBeGreaterThan(1.5); expect(T[2]).toBe(TOWER_TOP); expect(P[2]).toBeLessThanOrEqual(2); expect(T[3]).toBe(1); expect(P[3]).toBeGreaterThan(3); expect(P[3]).toBeLessThanOrEqual(HALLS);
});
