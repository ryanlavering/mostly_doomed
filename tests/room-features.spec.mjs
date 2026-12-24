// MD-24: what stands about in a room: the lists, how many, where they stand, what they hide.
import { test, expect } from './helpers/app.mjs';
import * as F from '../src/map/features.js';
import { PLACES, SIZES, PRIZES, sidesOf } from '../src/map/scenetables.js';
import { LAYOUTS, generate, reach } from '../src/map/gen.js';
import { kindAt } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';
import { randomIntoParty, until, justMe } from './helpers/table.mjs';
import { makeMap, encode } from '../src/map/grid.js';
import { describeCell } from '../src/map/describe.js';
import { game } from '../src/table/pd-game.js';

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

/* ---- step 2: on the board ---- */
const WELL = { id: 'f1', x: 3, y: 3, name: 'an old well', text: 'Deep.' };
test('@quick only the DM puts one on the board, stripped of what it hides; one line in the log, none when it was seen before; the house rule turns them off', () => {
  let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }), g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)), label: 'T' });
  expect(red(g, 'g/feats', { list: [WELL] }, 'p')).toBe(g); expect(red(g, 'g/feats', { list: [{ ...WELL, x: 40 }, null, { id: 'f2', x: 1, y: 1 }] })).toBe(g);
  const on = red(g, 'g/feats', { list: [{ ...WELL, dc: 12, hides: { text: 'CANARY' } }, { ...WELL, id: 'f2', x: 5, name: 'a grave' }] }); expect(on.feats[0]).toEqual(WELL); expect(JSON.stringify(on)).not.toContain('CANARY');
  expect(on.events.at(-1)).toMatchObject({ k: 'sight', w: 'In sight: an old well and a grave' }); expect(red(on, 'g/feats', { list: [WELL] })).toBe(on); const again = red(g, 'g/feats', { list: [WELL], again: true }); expect(again.feats).toHaveLength(1); expect(again.events).toEqual(g.events);
  expect(red(on, 'g/leave', {}).feats).toEqual([]); const off = red(g, 'g/allowset', { feats: 'off' }); expect(red(off, 'g/feats', { list: [WELL] })).toBe(off);
});
test('@quick Describe: everybody reads the sentence, only the DM what it hides', () => {
  const map = makeMap(8, 8), note = { ...WELL, dc: 12, hides: { text: 'A rope.', loot: 'a dagger' } };
  expect(describeCell({ map, feats: [WELL] }, 3, 3).lines).toEqual(['An old well: Deep.']); expect(describeCell({ map, feats: [WELL], featNotes: [note] }, 3, 3).lines).toEqual(['Only you know (DC 12): A rope. It holds a dagger.', 'An old well: Deep.']);
  expect(describeCell({ map, featNotes: [note] }, 3, 3).lines[0]).toContain('The party has not seen it'); map.cells[27] = 'u'; expect(describeCell({ map, feats: [WELL] }, 3, 3).lines.join()).not.toContain('Deep');
});
test('a rolled scene has them: hidden until seen, nothing unseen or hidden is ever sent, and they are kept over a reload', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'big'); const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable;
    S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, size: 4, layout: 4, place: 1 + T.tableOf('place').list.findIndex(p => p.id === 'crypt') }, (await import('/src/rand.js')).mulberry32(5)); });
  await until(page, () => { const g = window.__pdTable.view().game; return !!g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; });
  const read = () => page.evaluate(async () => { const g = window.__pdTable.view().game, l = (await import('/src/map/mappane.js')).loadLocal(window.__pdTable); return { all: l.feats, on: g.feats, sent: JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)) }; });
  const clean = ({ all, on, sent }) => { for (const f of all) { if (!on.some(o => o.id === f.id)) expect(sent, 'not seen yet').not.toContain(f.text); if (f.hides) expect(sent, 'what it hides').not.toContain(f.hides.text); } expect(sent).not.toMatch(/"hides"|"dc":1/); };
  await page.waitForTimeout(500); const a = await read(); expect(a.all.length).toBeGreaterThan(4); expect(a.on.length).toBeLessThan(a.all.length); clean(a);
  // the DM's record gets a hidden one within sight of the party: it comes up by itself
  await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, g = t.view().game, l = M.loadLocal(t), i = g.map.cells.findIndex((c, i) => c === 'o' && !Object.values(g.pos).some(p => p.y * g.map.w + p.x === i));
    M.hideInScene(t, { feats: [...l.feats.slice(0, -1), { id: 'near', x: i % g.map.w, y: Math.floor(i / g.map.w), name: 'a test altar', text: 'In plain view.', dc: 14, hides: { text: 'CANARY under it' } }] }); });
  await until(page, () => window.__pdTable.view().game.feats.some(f => f.id === 'near')); const b = await read(); clean(b); expect(b.sent).toContain('In plain view.'); expect(b.sent).not.toContain('CANARY'); expect(b.all.find(f => f.id === 'near')).toMatchObject({ out: true, dc: 14 });
  await expect(page.locator('#tabledrawer')).toContainText('a test altar'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feats-map.png` });
  await page.reload(); await app.ready(); await until(page, () => window.__pdTable.view().ready && window.__pdTable.view().game.feats.length > 0); const c = await read(); expect(c.all.map(f => f.id)).toEqual(b.all.map(f => f.id)); expect(c.on.some(f => f.id === 'near')).toBe(true);
});
