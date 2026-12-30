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

test('@quick MD-74: a rolled scene holds no monster that most of the party cannot hurt (playtest: 57 rounds against a wererat)', async () => {
  const { hurtable, tirelessOf } = await import('../src/table/canhurt.js'), { damageTaken, resistancesOf } = await import('../src/hooks.js'), { PACK_SRD51 } = await import('../src/pack-srd51.js');
  const mon = n => PACK_SRD51.monsters.find(m => m.name === n), axe = { type: 'slashing', how: { weapon: true } }, silver = { type: 'piercing', how: { weapon: true, silvered: true } };
  const who = { axe: [axe], silver: [axe, silver], magic: [{ type: 'slashing', how: { weapon: true, magic: true } }], bolt: [axe, { type: 'fire', how: {} }], slot: [axe, { type: 'fire', how: {}, slot: 1 }], priest: [axe], far: [] };
  const pd = { attacksOf: c => who[c], spellsOf: c => c === 'priest' ? [{ level: 0, kind: 'save', dmg: '1d8', type: 'radiant' }, { level: 1, kind: 'area', dmg: '3d6', type: 'fire' }] : [], damageFor: (t, n, type, how) => damageTaken(n, type, resistancesOf(mon(t.monster)), how) };
  const rat = mon('Wererat'), meets = (...c) => hurtable(pd, c)(rat);
  expect(meets('axe', 'axe')).toBe(false); expect(meets('slot')).toBe(false); expect(meets('axe', 'axe', 'bolt')).toBe(false);
  for (const c of ['silver', 'magic', 'bolt', 'priest']) expect(meets(c), c).toBe(true);
  expect(meets('axe', 'bolt')).toBe(true); expect(meets('far')).toBe(true); expect(meets('far', 'axe')).toBe(false); expect(tirelessOf(pd, 'priest')).toHaveLength(2);
  expect(hurtable(pd, ['axe'])(mon('Goblin'))).toBe(true); expect(hurtable({}, ['axe'])(rat)).toBe(true);
  // and Populate asks: with only a wererat to choose besides goblins, a party with axes never meets it
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { populate } = await import('../src/table/encpane.js'), { loadMapRecord, loadLocal } = await import('../src/map/mappane.js'), met = { axe: 0, magic: 0 };
  for (const cid of ['axe', 'magic']) for (let seed = 1; seed <= 30; seed++) {
    const s = SAMPLES[0], t = { meta: { roomId: 'hurt' }, submit() {}, emit() {}, view: () => ({ me: 'dm', game: g }) }; loadMapRecord(t, { ...sampleExport(s), name: s.name });
    const m = loadLocal(t), i = m.cells.indexOf('o'), g = { map: { w: m.w, h: m.h, label: s.name, cells: m.cells }, pos: { 'c:a': { x: i % m.w, y: Math.floor(i / m.w), sz: 1 } }, cards: Object.fromEntries([1, 2, 3, 4].map(n => ['p' + n, { card: { cid, level: 5 } }])), loot: [] };
    populate(t, g, { ...pd, bag: {}, save() {}, monsterPool: () => [mon('Goblin'), rat] }, seeded(seed)); if (Object.keys(loadLocal(t).staged).some(k => /Wererat/.test(k))) met[cid]++;
  }
  expect(met.axe).toBe(0); expect(met.magic).toBeGreaterThan(0);
});

test('@quick MD-75: a big monster is placed where it can come out, if there is such a place (playtest: a winter wolf shut in by rocks)', async () => {
  const { place, roams } = await import('../src/map/scene.js');
  const rows = ['##############', '#oooooooooooo#', '#oooooooooooo#', '######o#######', '#oooooooooooo#', '#oooooooooooo#', '##############'], map = { w: 14, h: 7, cells: rows.join('').split('').map(c => c === '#' ? 's' : c) }, start = { x: 1, y: 1 };
  expect(roams(map, start, 1)).toBe(null); const can = roams(map, start, 2); expect(can.has(1 * 14 + 11)).toBe(true); expect(can.has(4 * 14 + 5)).toBe(false);
  const rooms = sz => new Set(Array.from({ length: 40 }, (_, i) => place(map, [{ sz }], start, seeded(i * 31 + 7))[0].y > 3 ? 'far' : 'near'));
  expect([...rooms(2)]).toEqual(['near']); expect(rooms(1).has('far')).toBe(true);   // one square: through the gap
  const shut = { ...map, cells: map.cells.map((c, i) => i % 14 > 3 && i < 42 ? 's' : c) }; shut.cells[3 * 14 + 2] = 'o';
  expect(place(shut, [{ sz: 2 }], start, seeded(3))[0]).toBeTruthy();   // nowhere better: it still turns up
});

test('@quick MD-80: the dead bring no more monsters: two living of four meet what two would meet', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { populate } = await import('../src/table/encpane.js'), { loadMapRecord, loadLocal } = await import('../src/map/mappane.js');
  const met = (n, dead) => { let sum = 0; for (let seed = 1; seed <= 20; seed++) {
    const s = SAMPLES[0], t = { meta: { roomId: `d${n}${dead}${seed}` }, submit() {}, emit() {}, view: () => ({ me: 'dm', game: g }) }; loadMapRecord(t, { ...sampleExport(s), name: s.name });
    const m = loadLocal(t), i = m.cells.indexOf('o'), ids = ['a', 'b', 'c', 'd'].slice(0, n), g = { map: { w: m.w, h: m.h, label: s.name, cells: m.cells }, pos: { 'c:a': { x: i % m.w, y: Math.floor(i / m.w), sz: 1 } }, cards: Object.fromEntries(ids.map(c => ['p' + c, { card: { cid: c, level: 3 } }])), dying: Object.fromEntries(ids.slice(n - dead).map(c => ['c:' + c, { s: 0, f: 3, st: 'dead' }])), loot: [] };
    populate(t, g, { bag: {}, save() {}, monsterPool: () => [pool[0]] }, seeded(seed)); sum += Object.keys(loadLocal(t).staged).filter(k => k[0] === 'm').length;
  } return sum; };
  const two = met(2, 0); expect(two).toBeGreaterThan(0); expect(met(4, 2)).toBe(two); expect(met(4, 0)).toBeGreaterThan(two);
});

test('@quick MD-221: the fight is chosen by the fixed hit points, then each monster rolls its own; the house rule gives the fixed number', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { populate } = await import('../src/table/encpane.js'), { loadMapRecord, loadLocal } = await import('../src/map/mappane.js'), orc = { name: 'Orc', cr: '1/2', ac: 13, hp: 15, hpDice: '2d8+6', size: 'Medium' };
  const rows = allow => { const all = []; for (let seed = 1; seed <= 15; seed++) {
    const s = SAMPLES[0], t = { meta: { roomId: `h${seed}` }, submit() {}, emit() {}, view: () => ({ me: 'dm', game: g }) }, bag = {}; loadMapRecord(t, { ...sampleExport(s), name: s.name });
    const m = loadLocal(t), i = m.cells.indexOf('o'), g = { allow, map: { w: m.w, h: m.h, label: s.name, cells: m.cells }, pos: { 'c:a': { x: i % m.w, y: Math.floor(i / m.w), sz: 1 } }, cards: Object.fromEntries(['a', 'b', 'c', 'd'].map(c => ['p' + c, { card: { cid: c, level: 3 } }])), loot: [] };
    populate(t, g, { bag, save() {}, monsterPool: () => [orc] }, seeded(seed)); all.push(bag.init.rows.filter(r => r.kind === 'npc'));
  } return all; };
  const rolled = rows(undefined), fixed = rows({ mhp: 'book' }), hps = rolled.flat().map(r => r.hp.max);
  expect(rolled.map(r => r.length)).toEqual(fixed.map(r => r.length)); expect(fixed.flat().every(r => r.hp.max === 15 && r.hp.cur === 15)).toBe(true);
  expect(hps.length).toBeGreaterThan(15); expect(hps.every(h => h >= 8 && h <= 22)).toBe(true); expect(new Set(hps).size).toBeGreaterThan(2); expect(rolled.flat().every(r => r.hp.cur === r.hp.max)).toBe(true);
});
