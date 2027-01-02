// MD-24: what stands about in a room: the lists, how many, where they stand, what they hide.
import { test, expect } from './helpers/app.mjs';
import * as F from '../src/map/features.js';
import { PLACES, SIZES, sidesOf } from '../src/map/scenetables.js';
import { LAYOUTS, generate, reach } from '../src/map/gen.js';
import { kindAt } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';
import { randomIntoParty, until, justMe, createMap, editMap, editView, tool, done } from './helpers/table.mjs';
import { makeMap, encode } from '../src/map/grid.js';
import { describeCell } from '../src/map/describe.js';
import { game } from '../src/table/pd-game.js';
import { lookWhy, lookFinds, lookSkill } from '../src/table/feats.js';
import { knownOf } from '../src/table/encounter.js';

test('@quick every place has its own list: eight or more, no name twice, texts that fit a phone', () => {
  expect(Object.keys(F.FEATURES).sort()).toEqual(PLACES.map(p => p.id).sort()); const bad = [];
  for (const [place, rows] of Object.entries(F.FEATURES)) {
    if (rows.length < 8) bad.push(`${place}: only ${rows.length}`); if (new Set(rows.map(r => r[0])).size !== rows.length) bad.push(`${place}: a name twice`);
    for (const [name, text, found, at] of rows) if (!/^(an?|the) \S/.test(name) || name.length > 30 || !text || text.length > 90 || !found || found.length > 100 || !'wor'.includes(at)) bad.push(`${place}: ${name} (${name.length}, ${text.length}, ${found.length})`);
  }
  expect(bad).toEqual([]);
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
      if (f.hides) { n.hides++; expect(f.hides.text).toBe(row[2]); if (f.hides.loot) { n.loot++; expect(f.hides.loot).toMatch(/^a (pouch of|dagger|silver cup|potion of healing)/); } if (f.hides.door) { n.door++; expect(map.secret).toContain(f.hides.door); } }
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
test('@quick MD-291: a mouse passing over a thing nobody has looked over tells nothing; once looked over it does; a token on it, people and stalls still show', () => {
  const map = makeMap(8, 8), at = (f, more = {}) => describeCell({ map, unread: true, feats: [{ ...WELL, ...f }], ...more }, 3, 3);
  expect(at({})).toBeNull(); expect(at({ by: { 'c:a': 9 }, ask: { id: '1', key: 'c:a' } })).toBeNull();   // the plaque is not up yet
  expect(at({ by: { 'c:a': 9 } }).lines).toEqual(['An old well: Deep.']); expect(at({ told: 'A rope.' }).lines).toEqual(['An old well: Deep. A rope.']);
  expect(at({}, { tokens: [['c:a', { x: 3, y: 3, sz: 1 }]], info: () => ({ name: 'Vex' }) }).lines).toEqual(['Vex.']);
  for (const k of ['who', 'beast', 'trade', 'cp']) expect(at({ [k]: true }).lines, k).toEqual(['An old well: Deep.']); expect(describeCell({ map, unread: true, feats: [WELL] }, 4, 3).title).toBe('Floor · 4,3');
});
test('MD-291: in party view the tooltip of a thing comes only after somebody has looked it over; the DM\'s own view has it at once', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback' }); await justMe(page); await randomIntoParty(page); await createMap(page);
  const spot = await page.evaluate(async () => { const t = window.__pdTable, g0 = t.view().game; t.submit('g/allowset', { quests: 'off', cast: 'off', beasts: 'off', pets: 'off', traps: 'off', decide: 'manual' });
    const m = g0.map, free = []; for (let y = 1; y < m.h - 2; y++) for (let x = 1; x < m.w - 2; x++) if (m.cells[y * m.w + x] === 'o' && m.cells[y * m.w + x + 1] === 'o' && !(g0.feats || []).some(f => f.x === x && f.y === y) && !Object.values(g0.pos).some(p => Math.abs(p.x - x) < 2 && Math.abs(p.y - y) < 2)) free.push([x, y]);
    const [x, y] = free[0]; const mp = await import('/src/map/mappane.js'); mp.putRawLocal(t, JSON.stringify({ ...JSON.parse(mp.rawLocal(t)), feats: [{ id: 'zz1', x, y, name: 'an old well', text: 'Deep.' }] })); mp.publishMap(t, t.view().game); return { x, y }; });
  await until(page, () => (window.__pdTable.view().game.feats || []).some(f => f.id === 'zz1'));
  const tip = page.locator('#tileinfo'), over = async (x, y) => { const cv = page.locator('canvas[data-map]'); await cv.evaluate((c, [x, y]) => { const r = c.getBoundingClientRect(), C = r.width / +c.dataset.w, f = (dx, t) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'mouse', clientX: r.left + (x + dx) * C, clientY: r.top + (y + .5) * C })); f(.5, 'pointerleave'); f(.5, 'pointermove'); }, [x, y]); await page.waitForTimeout(500); };
  const eyes = v => page.evaluate(async v => (await import('/src/map/layers.js')).setEyes(window.__pdTable, v), v);
  await eyes('dm'); await over(spot.x, spot.y); await expect(tip).toContainText('An old well: Deep.'); await eyes('party');
  await over(spot.x, spot.y); await expect(tip).toBeHidden();
  await page.evaluate(({ x, y }) => { const t = window.__pdTable, f = t.view().game.feats; t.submit('g/feats', { set: true, list: f.map(q => q.id === 'zz1' ? { ...q, by: { 'c:zz': 7 } } : q) }); }, spot);
  await over(spot.x, spot.y); await expect(tip).toContainText('An old well: Deep.');
});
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

/* ---- step 3: looking one over ---- */
test('@quick a look: from next to it, once each, the action in a fight; the answer is the DM\'s, and nothing found says nothing about why', () => {
  let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 10)), label: 'T' });
  for (const cid of ['a', 'b']) g = red(g, 'g/card', { card: { cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30 } }, 'p' + cid);
  for (const [key, x] of [['c:a', 2], ['c:b', 9]]) g = red(g, 'g/place', { key, x, y: 3 }); g = red(g, 'g/enc', {}); g = red(g, 'g/feats', { list: [WELL] });
  const f = g.feats[0]; expect(lookWhy(g, f, 'c:a')).toBe(''); expect(lookWhy(g, f, 'c:b')).toBe(null); expect(red(g, 'g/featlook', { id: 'f1', key: 'c:b', total: 12 }, 'pb')).toBe(g); expect(red(g, 'g/featlook', { id: 'f1', key: 'c:a', total: 12 }, 'pb'), 'not theirs').toBe(g); expect(red(g, 'g/featlook', { id: 'f1', key: 'c:a', total: 99 }, 'pa')).toBe(g);
  const ask = red(g, 'g/featlook', { id: 'f1', key: 'c:a', total: 12 }, 'pa'), req = ask.feats[0].ask.id; expect(ask.feats[0]).toMatchObject({ by: { 'c:a': 12 }, ask: { key: 'c:a', total: 12 } }); expect(red(ask, 'g/feattold', { id: 'f1', req, text: 'Gold!' }, 'pa'), 'only the DM says').toBe(ask);
  const no = red(ask, 'g/feattold', { id: 'f1', req }); expect(no.feats[0]).toEqual({ ...WELL, by: { 'c:a': 12 } }); expect(no.events.at(-1)).toMatchObject({ a: 'c:a', n: 12, w: 'looks over the old well: nothing more to see' }); expect(lookWhy(no, no.feats[0], 'c:a'), 'once each').toBe(null); expect(knownOf(no)).toBe(knownOf(g));
  const yes = red(ask, 'g/feattold', { id: 'f1', req, text: 'A rope.', loot: 'a dagger' }); expect(yes.feats[0]).toMatchObject({ told: 'A rope.' }); expect(yes.feats[0].ask).toBeUndefined(); expect(yes.fx.at(-1)).toMatchObject({ key: 'c:a', kind: 'item', label: 'a dagger' }); expect(knownOf(yes), 'a find').toBeGreaterThan(knownOf(g)); expect(red(yes, 'g/feattold', { id: 'f1', req, text: 'A rope.', loot: 'a dagger' })).toBe(yes);
  const fight = { ...g, enc: { ...g.enc, phase: 'combat', order: ['c:a', 'c:b'], turn: 0, round: 1 } }, spent = red(fight, 'g/featlook', { id: 'f1', key: 'c:a', total: 3 }, 'pa'); expect(spent.enc.acts['c:a'].action).toBe(true); expect(lookWhy({ ...fight, enc: { ...fight.enc, turn: 1 } }, f, 'c:a')).toBe('On your own turn.');
  expect(red({ ...g, halt: true }, 'g/featlook', { id: 'f1', key: 'c:a', total: 3 }, 'pa').feats[0].ask).toBeUndefined();
  const own = { ...WELL, dc: 12, hides: { text: 'Scratches.', door: '1,3' } }; expect(lookFinds(own, 11, ['1,3'])).toEqual({}); expect(lookFinds({ ...own, hides: undefined }, 30)).toEqual({}); expect(lookFinds(own, 12, ['1,3'])).toEqual({ text: 'Scratches. It gives away a hidden door to the west.', door: '1,3' }); expect(lookFinds(own, 12, []), 'found before').toEqual({ text: 'Scratches.' });
  expect(lookSkill(g)).toBe('investigation'); expect(lookSkill({ map: { mood: { out: true } } })).toBe('perception');
});
/** Two characters on a plain floor with an altar next to the first and one across the room; `bots`: who plays them. */
async function altars(app, page, bots) {
  await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async bots => { const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, m = G.makeMap(14, 12), cids = Object.values(t.view().game.cards).map(c => c.card.cid); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); for (let y = 0; y < 12; y++) G.setKind(m, 9, y, y === 6 ? 'D' : 's');
    for (const cid of cids) t.submit('g/autoplay', { cid, on: bots }); M.loadMapRecord(t, { enc: G.encode(m), name: 'Hall', secret: ['9,6'], unrevealed: [] });
    M.hideInScene(t, { feats: [{ id: 'f1', x: 3, y: 3, name: 'a cracked altar', text: 'Old.', dc: 5, hides: { text: 'CANARY-one.', loot: 'a silver cup worth 40 gp' } }, { id: 'f2', x: 3, y: 7, name: 'a stone coffin', text: 'Shut.', dc: 5, hides: { text: 'CANARY-two.', door: '9,6' } }, { id: 'f3', x: 7, y: 3, name: 'an iron bell', text: 'Quiet.', dc: 25, hides: { text: 'CANARY-three.' } }] }); window.__cids = cids; }, bots);
  await until(page, () => (window.__pdTable.view().game.map || {}).label === 'Hall');
}
const start = page => page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + window.__cids[0], x: 2, y: 3 }); t.submit('g/place', { key: 'c:' + window.__cids[1], x: 1, y: 4 }); t.submit('g/enc', {}); });
const sentAll = page => page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)));

test('by hand: the button under the map looks it over; the find is told and goes onto the sheet; what is still hidden is not sent', async ({ app, page }) => {
  test.setTimeout(60000); await page.addInitScript(() => { Math.random = () => .6; }); await altars(app, page, false); await start(page);
  const b = page.getByRole('button', { name: 'Look over the cracked altar' }); await expect(b).toBeVisible(); const box = await b.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44); expect(await sentAll(page)).not.toContain('CANARY');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feat-look.png` }); await b.click();
  await until(page, () => (window.__pdTable.view().game.feats.find(f => f.id === 'f1') || {}).told === 'CANARY-one.'); await expect(b).toHaveCount(0); await expect(page.locator('#tabledrawer')).toContainText('looks over the cracked altar: CANARY-one. There is also a silver cup');
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__pd.bag.characters.map(c => c.items)))).toMatch(/silver cup/i); const sent = await sentAll(page); expect(sent).not.toContain('CANARY-two'); expect(sent).not.toContain('CANARY-three'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feat-told.png` });
  // the coffin gives the hidden door away to everybody, and what the bell hides stays unsaid
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + window.__cids[0], x: 2, y: 7 }); t.submit('g/place', { key: 'c:' + window.__cids[1], x: 6, y: 3 }); }); expect(await page.evaluate(() => window.__pdTable.view().game.map.cells[6 * 14 + 9])).toBe('s');
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/featlook', { id: 'f3', key: 'c:' + window.__cids[1], total: 18 }); t.submit('g/featlook', { id: 'f2', key: 'c:' + window.__cids[0], total: 18 }); });
  await until(page, () => window.__pdTable.view().game.map.cells[6 * 14 + 9] === 'D'); const g = await page.evaluate(() => window.__pdTable.view().game); expect(g.feats.find(f => f.id === 'f2').told).toContain('hidden door to the east'); expect(g.feats.find(f => f.id === 'f3').told).toBeUndefined(); expect(await sentAll(page)).not.toContain('CANARY-three');
});
test('a tap on one tells what it is; out of reach it offers the walk', async ({ app, page }) => {
  await altars(app, page, false); await start(page); await until(page, () => window.__pdTable.view().game.feats.length === 3); await page.waitForTimeout(200); const cv = page.locator('#tabledrawer canvas[data-map]'), tap = async (x, y) => { const r = await cv.boundingBox(); await page.mouse.click(r.x + (x + .5) * r.width / 14, r.y + (y + .5) * r.height / 12); };
  await tap(7, 3); await expect(page.locator('#tabledrawer')).toContainText('An iron bell: Quiet.'); await expect(page.getByRole('button', { name: 'Walk to it' })).toBeVisible(); await tap(3, 3); await expect(page.locator('#tabledrawer')).toContainText('A cracked altar: Old.'); await expect(page.getByRole('button', { name: 'Look it over' })).toBeVisible();
});
test('bots look over what they pass, two at most at each thing, and then go on', async ({ app, page }) => {
  test.setTimeout(60000); await altars(app, page, true); await start(page); await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'ludicrous' }));
  await until(page, () => window.__pdTable.view().game.feats.filter(f => f.by).length >= 2); const g = await page.evaluate(() => window.__pdTable.view().game); for (const f of g.feats) expect(Object.keys(f.by || {}).length).toBeLessThanOrEqual(2);
  await until(page, () => { const e = window.__pdTable.view().game.enc; return e && e.idle >= 6; });
});

test('MD-224: who looks something over stays there until the words about it are gone', async ({ app, page }) => {
  test.setTimeout(60000); await altars(app, page, true); await page.waitForTimeout(900);
  await page.evaluate(() => { const t = window.__pdTable, F = window.__frames = []; const tick = () => { const g = t.view().game; F.push({ pos: Object.fromEntries(window.__cids.map(c => ['c:' + c, g.pos['c:' + c] && `${g.pos['c:' + c].x},${g.pos['c:' + c].y}`])), by: Object.fromEntries((g.feats || []).map(f => [f.x + ',' + f.y, Object.keys(f.by || {})])), says: (g.events || []).filter(e => e.say).map(e => [e.id, e.a, e.say.x + ',' + e.say.y]), on: [...document.querySelectorAll('.npcsay')].map(d => d.dataset.spot) }); requestAnimationFrame(tick); }; tick(); });
  await start(page); await until(page, () => new Set(window.__frames.flatMap(f => f.on)).size >= 1); await page.waitForTimeout(15000);
  const r = await page.evaluate(() => { const F = window.__frames, out = []; for (const [, k, spot] of new Map(F.flatMap(f => f.says).map(x => [x[0], x])).values()) { const from = F.findIndex(f => (f.by[spot] || []).includes(k)), said = F.findIndex(f => f.says.some(x => x[1] === k && x[2] === spot)), shown = F.findIndex((f, i) => i >= said && f.on.includes(spot)); if (from < 0 || shown < 0) continue; let end = shown; while (end + 1 < F.length && F[end + 1].on.includes(spot)) end++; out.push({ k, spot, frames: end - from, places: [...new Set(F.slice(from, end + 1).map(f => f.pos[k]))] }); } return out; });
  expect(r.length).toBeGreaterThan(0); for (const x of r) { expect(x.frames).toBeGreaterThan(5); expect(x.places, JSON.stringify(r)).toHaveLength(1); }
});

/* ---- step 4: the DM puts them down, changes them and takes them away ---- */
test('map editor at 320 px: put one down, rename it, give it a prize, undo; the party sees it at Done and never what it hides; removing takes it off the board', async ({ app, page }) => {
  test.setTimeout(90000); await altars(app, page, false); await start(page); await page.setViewportSize({ width: 320, height: 640 }); const tap = async (x, y) => { const r = await page.evaluate(([x, y]) => { const r = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(); return [r.x + (x + .5) * r.width / 14, r.y + (y + .5) * r.height / 12]; }, [x, y]); await page.mouse.click(...r); };
  await until(page, () => window.__pdTable.view().game.feats.length === 3); await editMap(page); const V = editView(page); await tool(page, 'entry'); await V.getByRole('button', { name: 'Things' }).click(); await expect(V.getByRole('button', { name: 'List (3)' })).toBeVisible();
  await V.getByLabel('Thing to put down').selectOption({ label: 'a public well' }); await page.waitForTimeout(400); await tap(5, 9); await expect(V.getByRole('button', { name: 'List (4)' })).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feat-edit.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); for (const b of await V.locator('.epal button:visible, .epal select').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await V.getByRole('button', { name: 'Undo edit' }).click(); await expect(V.getByRole('button', { name: 'List (3)' })).toBeVisible(); await V.getByRole('button', { name: 'Redo edit' }).click(); await V.getByRole('button', { name: 'List (4)' }).click();
  await page.getByLabel('Name: a public well').fill('a wishing well'); await page.getByLabel('Name: a public well').press('Tab'); const p = page.getByLabel(/^Prize: a (public|wishing) well/); await V.getByRole('button', { name: /^Suggest a prize: a (public|wishing) well/ }).click(); await expect(p).toHaveValue(/^a (pouch|dagger|silver cup|potion)/); await p.fill('CANARY-ring'); await p.press('Tab'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/feat-list.png` }); await V.getByRole('button', { name: 'Close' }).click(); await done(page);
  await until(page, () => window.__pdTable.view().game.feats.some(f => f.name === 'a wishing well')); expect(await sentAll(page)).not.toContain('CANARY');
  // renamed and taken away: the board follows
  await editMap(page); await tool(page, 'entry'); await V.getByRole('button', { name: 'Things' }).click(); await page.waitForTimeout(400); await tap(3, 3); await expect(V.getByRole('button', { name: 'List (3)' })).toBeVisible(); await V.getByRole('button', { name: 'List (3)' }).click(); const bell = page.getByLabel('Name: an iron bell'); await bell.fill('a cracked bell'); await bell.press('Tab'); await V.getByRole('button', { name: 'Close' }).click(); await done(page);
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.feats.map(f => f.name).sort())).toEqual(['a cracked bell', 'a stone coffin', 'a wishing well']); const n = await page.evaluate(() => [...window.__pdTable.ops.values()].filter(o => o.k === 'g/feats').length); await page.waitForTimeout(1500); expect(await page.evaluate(() => [...window.__pdTable.ops.values()].filter(o => o.k === 'g/feats').length), 'said once').toBe(n);
});
