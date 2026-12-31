// MD-5: the party walks from place to place in one world: what lies past a way makes sense, and a place they come back to is as they left it (docs/design/world.md).
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, until, justMe } from './helpers/table.mjs';
import { movedIn } from '../src/table/journey.js';
import { beyond, isSurface, stepFrom } from '../src/map/world.js';
import { wayOut, pickSide } from '../src/table/onward.js';
import { makeMap } from '../src/map/grid.js';
import { game } from '../src/table/pd-game.js';
import { encode, decode } from '../src/map/grid.js';

async function table(app, page) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'big'); window.__pdTable.submit('g/allowset', { patrons: 'foes' }); });   // it goes only when this test says so; a tavern has monsters here, not guests (MD-242)
}
/** Set out: `place` rolled by hand, or past the side `dir` of where the party is. */
const go = async (page, how) => {
  await page.evaluate(async ({ place, dir }) => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), { OPPOSITE } = await import('/src/map/entries.js'), t = window.__pdTable; window.__was = t.view().game.map; t.submit('g/pause', { on: false });
    if (dir) S.beginNext(t, t.view().game, null, OPPOSITE[dir]); else S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, place: 1 + T.tableOf('place').list.findIndex(p => p.id === place) }); }, how);
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map !== window.__was && g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; }, null, { timeout: 15000 }).catch(async e => { throw new Error('did not arrive: ' + await page.evaluate(() => { const g = window.__pdTable.view().game; return JSON.stringify({ how: 0, label: g.map && g.map.label, same: g.map === window.__was, enc: g.enc && g.enc.phase, pos: Object.keys(g.pos), halt: g.halt, rest: g.rest, dying: g.dying, cards: Object.values(g.cards).map(c => [c.card.cid, c.card.hp]), scene: localStorage.getItem('md.table.scene.' + window.__pdTable.meta.roomId) }); })); });
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await page.waitForTimeout(300);
};
const world = page => page.evaluate(async () => (await import('/src/table/journey.js')).loadWorld(window.__pdTable));
const local = page => page.evaluate(async () => { const l = (await import('/src/map/mappane.js')).loadLocal(window.__pdTable); return { cells: l.cells.join(''), staged: l.staged, loot: l.loot, entries: l.entries, unrevealed: l.unrevealed.length, w: l.w, h: l.h }; });

test('@quick the way out goes by the sides that are worth it', () => {
  const m = makeMap(20, 12), from = { x: 10, y: 5 }, e = [{ x: 1, y: 5, name: 'In' }, { x: 18, y: 5, name: 'Known' }, { x: 10, y: 10, name: 'New' }];
  expect(wayOut(m, from, e, false, ['s'])).toEqual({ x: 10, y: 10 }); expect(wayOut(m, from, e, false, ['w'])).toEqual({ x: 1, y: 5 }); expect(wayOut(m, from, e, false, null)).toEqual({ x: 10, y: 10 });
  expect(wayOut(m, from, e.slice(0, 2), true, ['n']).y).toBeLessThanOrEqual(1); expect(wayOut(m, from, e, false, [])).toEqual({ x: 10, y: 10 });
});
test('@quick with nobody asked the party leaves by any side worth it that it can walk to, by chance', () => {
  const n = {}; for (let i = 0; i < 300; i++) { const [d] = pickSide(['n', 'e', 's'], ['e', 's', 'w'], () => i / 300); n[d] = (n[d] || 0) + 1; }
  expect(n).toEqual({ e: 150, s: 150 }); expect(pickSide(['n'], ['s'])).toEqual(['n']); expect(pickSide([], ['s'])).toEqual([]); expect(pickSide(null, [])).toBe(null);
});
test('@quick the bodies come back with the place: only from the DM, only sound ones', () => {
  let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }), g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(10, 10)), label: 'T' }), b = { id: 'x:1', key: 'm:Orc 1', x: 2, y: 2, sz: 1, n: 1, done: true };
  expect(red(g, 'g/bodies', { list: [b] }, 'p')).toBe(g); expect(red(g, 'g/bodies', { list: [{ ...b, x: 99 }, { ...b, key: 'c:a' }, null] })).toBe(g); const on = red(g, 'g/bodies', { list: [b, { ...b, x: 99 }] }); expect(on.bodies).toEqual([b]); expect(red(on, 'g/bodies', { list: [b, b] })).toBe(on);
});
test('@quick after two places of one kind comes another, when one makes sense there', async () => {
  const { notThrice } = await import('../src/table/scenepane.js'), l = ['cave', 'mine', 'crypt', 'cave'];
  expect(notThrice(l, ['cave', 'cave'])).toEqual(['mine', 'crypt']); expect(notThrice(l, ['mine', 'cave'])).toEqual(l); expect(notThrice(l, ['cave'])).toEqual(l); expect(notThrice(['upper-floor'], ['upper-floor', 'upper-floor'])).toEqual(['upper-floor']);
});
test('two caves behind them, the party finds something else past the next way', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await go(page, { place: 'cave' });
  const next = async () => { const w = await world(page), h = w.nodes[w.here], dir = (h.ways.find(x => !h.taken.includes(x.dir)) || h.ways[0]).dir; await page.evaluate(() => { const k = 'md.table.scene.' + window.__pdTable.meta.roomId, r = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...r, kinds: ['cave'] })); });
    const places = beyond(h, dir, stepFrom(h.at, dir)[2]); await go(page, { dir }); const v = await world(page); return { places, got: v.nodes[v.here].place }; };
  const { places, got } = await next(); expect(places).toContain(got); if (places.some(p => p !== 'cave')) expect(got).not.toBe('cave');
});
test('there and back: the next place fits the way, the old one is as it was left, and coming back is no new scene', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await go(page, { place: 'tavern' }); let w = await world(page); expect(Object.keys(w.nodes)).toHaveLength(1); const home = w.nodes[w.here]; expect(home).toMatchObject({ place: 'tavern', land: 'town', at: [0, 0, 0], taken: [] });
  // leave marks: a door that stands open, a body, a monster in the open and one still hidden, a prize that was seen and left
  const left = await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), { captives } = await import('/src/table/encounter.js'), t = window.__pdTable, g = t.view().game, l = M.loadLocal(t), free = l.cells.map((c, i) => [c, i % l.w, Math.floor(i / l.w)]).filter(([c, x, y]) => c === 'o' && !Object.values(g.pos).some(p => p.x === x && p.y === y) && !l.entries.some(e => Math.abs(e.x - x) < 3 && Math.abs(e.y - y) < 3));
    const lit = l.cells.map((c, i) => [c, i % l.w, Math.floor(i / l.w)]).filter(([c, x, y], i) => c === 'o' && g.map.cells[i] === 'o' && ![...Object.values(g.pos), ...captives(g)].some(p => p.x === x && p.y === y)), [a, b, c, d] = [lit.at(-1), free.at(-3), free[20], free.at(-20)].map(q => q), pd = window.__pd; pd.bag.init = pd.bag.init || { round: 1, turn: 0, rows: [] }; pd.bag.init.rows.push({ name: 'Orc 7', total: 0, kind: 'npc', ac: 13, hp: { cur: 4, max: 15 } }, { name: 'Orc 8', total: 0, kind: 'npc', ac: 13, hp: { cur: 15, max: 15 } }); pd.save();
    M.hideInScene(t, { monsters: [{ key: 'm:Orc 8', x: b[1], y: b[2] }] }); t.submit('g/place', { key: 'm:Orc 7', x: a[1], y: a[2], fog: true }); t.submit('g/loot', { id: 'cup', kind: 'loot', label: 'a jeweled cup', x: c[1], y: c[2] }); t.submit('g/bodies', { list: [{ id: 'z:1', key: 'm:Rat 1', x: d[1], y: d[2], sz: 1, n: 1, done: true }] });
    if (!t.view().game.pos['m:Orc 7']) throw new Error('orc not placed at ' + a + ' ' + JSON.stringify(t.view().game.enc));
    return { orc7: [a[1], a[2]], orc8: [b[1], b[2]], cup: [c[1], c[2]] }; });
  const before = await local(page), dir = home.ways[1].dir; await go(page, { dir }); w = await world(page); const there = w.nodes[w.here], after = await page.evaluate(() => { const g = window.__pdTable.view().game; return { loot: g.loot, rows: window.__pd.bag.init.rows.map(r => r.name), npc: Object.keys(g.pos).filter(k => k[0] === 'm') }; });
  expect(there.id).not.toBe(home.id); expect(there.at).toEqual(stepFrom([0, 0, 0], dir)); expect(beyond(home, dir, there.at[2])).toContain(there.place); expect(after.rows).not.toContain('Orc 7'); expect(after.npc).not.toContain('m:Orc 7'); expect(after.loot.filter(l => l.label === 'a jeweled cup')).toEqual([]);
  const back = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up' }[dir]; expect(there.ways[0].dir).toBe(back);
  const named = () => page.evaluate(async () => { const { wayDir } = await import('/src/map/entries.js'), m = window.__pdTable.view().game.map; return (m.ways || []).filter(e => e.name).map(e => [wayDir(m, e), e.name]); }); await expect.poll(named, 'MD-93: on the map only the way back has its name').toEqual([[back, there.ways[0].name]]);
  await page.reload(); await app.ready(); await until(page, () => window.__pdTable.view().ready && !!window.__pdTable.view().game.map);
  const fights = await page.evaluate(() => (window.__pdTable.view().game.trail || {}).at); await go(page, { dir: back }); w = await world(page); expect(w.here).toBe(home.id); expect(Object.keys(w.nodes)).toHaveLength(2); expect(w.nodes[home.id].taken).toEqual([dir]); await expect.poll(async () => (await named()).map(x => x[0])).toEqual([dir]);
  const now = await local(page), g = await page.evaluate(() => { const g = window.__pdTable.view().game; return { label: g.map.label, pos: g.pos, loot: g.loot, bodies: g.bodies, rest: g.rest, at: (g.trail || {}).at, rows: window.__pd.bag.init.rows.map(r => [r.name, r.hp && r.hp.cur]) }; });
  expect(now.cells).toBe(before.cells); expect(now.unrevealed).toBeLessThanOrEqual(before.unrevealed); expect(g.label).toMatch(/^Tavern/); expect(g.at).toBe(fights); expect(g.rest).toBe(null);
  const where = k => now.staged[k] || g.pos[k]; expect([where('m:Orc 7').x, where('m:Orc 7').y]).toEqual(left.orc7); expect([where('m:Orc 8').x, where('m:Orc 8').y]).toEqual(left.orc8); expect(g.rows).toContainEqual(['Orc 7', 4]);
  expect([...now.loot, ...g.loot].filter(l => l.label === 'a jeweled cup').map(l => [l.x, l.y])).toEqual([left.cup]); expect(g.bodies.map(b => [b.key, b.done])).toEqual([['m:Rat 1', true]]);
  const door = now.entries[0], near = Object.entries(g.pos).filter(([k]) => k[0] === 'c').map(([, p]) => Math.max(Math.abs(p.x - door.x), Math.abs(p.y - door.y))); expect(Math.max(...near)).toBeLessThanOrEqual(3); expect(w.nodes[home.id].ways[0].dir).toBe(dir);   // they come in by the way they left by
});
test('monsters left at the way in do not keep the party out: everybody gets a free square, and the scene begins', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await go(page, { place: 'tavern' }); let w = await world(page); const home = w.nodes[w.here], dir = home.ways[1].dir, back = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up' }[dir];
  const foes = await page.evaluate(async ([dir]) => { const M = await import('/src/map/mappane.js'), { startSpots } = await import('/src/map/scene.js'), t = window.__pdTable, l = M.loadLocal(t), way = l.entries.find(e => e.dir === dir) || l.entries[1]; window.__pd.bag.init = window.__pd.bag.init || { round: 1, turn: 0, rows: [] };
    const at = startSpots(l, [1, 2, 3, 4, 5, 6, 7, 8], [way.x, way.y], []).slice(3); window.__pd.bag.init.rows.push(...at.map((_, i) => ({ name: 'Orc ' + (71 + i), total: 0, kind: 'npc', ac: 13, hp: { cur: 15, max: 15 } }))); M.hideInScene(t, { monsters: at.map((s, i) => ({ key: 'm:Orc ' + (71 + i), x: s.x, y: s.y })) }); return at.length; }, [dir]);
  expect(foes).toBe(5); await go(page, { dir });
  // the first square they would take is lost to a monster that got onto the board before them
  await page.evaluate(() => { const t = window.__pdTable, submit = t.submit.bind(t); let n = 0; t.submit = (k, d) => { if (k === 'g/place' && d.key[0] === 'c' && !n++) submit('g/place', { key: 'm:Orc 99', x: d.x, y: d.y, fog: true }); return submit(k, d); }; });
  await go(page, { dir: back }); expect((await world(page)).here).toBe(home.id);
  const g = await page.evaluate(() => { const g = window.__pdTable.view().game; return { pos: g.pos, enc: g.enc.phase }; }), at = Object.values(g.pos).map(p => p.x + ',' + p.y); expect(g.pos['m:Orc 99']).toBeTruthy(); expect(new Set(at).size).toBe(at.length);
});
test('ten places on: every step fits, only what the party has seen of the world is sent', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page); await go(page, { place: 'street-market' }); const bad = [];
  for (let i = 0; i < 9; i++) { const w = await world(page), n = w.nodes[w.here], dir = await page.evaluate(async () => { const s = await (await import('/src/table/journey.js')).wantedSides(window.__pdTable); return s && s[0]; }); if (!dir) { bad.push(`step ${i}: no side from ${n.place}`); break; }
    await go(page, { dir }); const w2 = await world(page), m = w2.nodes[w2.here]; if (m.at.join() !== stepFrom(n.at, dir).join()) bad.push(`step ${i}: ${n.place} ${dir} led to ${m.at}`); if (!w.nodes[m.id] && !beyond(n, dir, m.at[2]).includes(m.place)) bad.push(`step ${i}: ${n.place} ${dir} to ${m.place}`); }
  expect(bad).toEqual([]); const sent = await page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d))); expect(sent).not.toMatch(/"recs"|"nodes"|"below"|"land"|"staged"|"unrevealed"|"secret"/);
  const told = JSON.parse(sent).filter(d => d && d.place && d.place.enc).map(d => d.place); expect(told.length).toBeGreaterThan(9); for (const p of told) { const m = decode(p.enc); for (const e of p.ways) if (!e.taken) { expect(e.name).toBe(''); expect(['u', 's'], `${p.name}: a way nobody has seen`).not.toContain(m.cells[e.y * m.w + e.x]); } }
 
  const size = await page.evaluate(() => localStorage.getItem('md.table.world.' + window.__pdTable.meta.roomId).length); console.log('world of ten places:', size, 'characters'); expect(size).toBeLessThan(150000);
});
test('MD-136: the world counts the encounters below ground, and after five the sides that lead up come first', async ({ app, page }) => {
  await table(app, page); await go(page, { place: 'mine' }); expect((await world(page)).below).toBe(1);
  const r = await page.evaluate(async () => { const J = await import('/src/table/journey.js'), { makeMap, encode } = await import('/src/map/grid.js'), t = window.__pdTable, key = 'md.table.world.' + t.meta.roomId, was = localStorage.getItem(key), out = {};
    // the mine they are in: its first way led here from the open, the others go down
    const w = JSON.parse(was), n = w.nodes[w.here], rec = place => ({ enc: encode(makeMap(10, 10)), name: place, entries: [{ x: 1, y: 1, name: 'In', dir: 'w' }] });
    const M = await import('/src/map/mappane.js'), l = M.loadLocal(t), spot = l.entries[0]; M.setEntries(t, [{ x: spot.x, y: spot.y, name: 'Shaft', dir: 'up' }, { x: spot.x + 1, y: spot.y, name: 'Ladder', dir: 'down' }]); n.ways = [{ x: spot.x, y: spot.y, name: 'Shaft', dir: 'up' }, { x: spot.x + 1, y: spot.y, name: 'Ladder', dir: 'down' }];
    const raw = JSON.parse(M.rawLocal(t)); out.hidden = (raw.unrevealed || []).length; const sides = (below, roll) => { localStorage.setItem(key, JSON.stringify({ ...w, below })); return J.wantedSides(t, null, () => roll); };
    const up = { ...n, id: 'p2', place: 'forest', at: [n.at[0], n.at[1], n.at[2] + 1], ways: [{ x: 1, y: 1, name: 'Hole', dir: 'down' }], taken: ['down'] }; w.nodes.p2 = up; w.n = 2;
    n.taken = ['up', 'down']; const deep = { ...n, id: 'p3', at: [n.at[0], n.at[1], n.at[2] - 1], ways: [], taken: ['up'] }; w.nodes.p3 = deep; w.n = 3;
    out.up = sides(5, 0); out.unlucky = sides(5, 0.99); out.sure = sides(9, 0.99); out.early = sides(4, 0); out.shop = J.wantedSides(t, { path: ['down'] }, () => 0);
    { const view = t.view.bind(t), as = head => { t.view = () => { const v = view(); return { ...v, game: { ...v.game, orders: { head, deaf: {}, at: '' } } }; }; }; as('up'); out.told = sides(0, 0.99); as('down'); n.taken = ['up']; delete w.nodes.p3; out.deep = sides(9, 0); n.shut = ['down']; out.shut = sides(9, 0); delete n.shut; n.taken = ['up', 'down']; w.nodes.p3 = deep; t.view = view; }   // MD-138
    localStorage.setItem(key, JSON.stringify({ ...w, below: 4 })); const id = J.joinPlace(t, rec('cave'), 'cave', { from: 'p3', dir: 'e' }); out.five = J.loadWorld(t).below; J.joinPlace(t, rec('ruined-keep'), 'ruined-keep', { from: id, dir: 'e' }); out.out = J.loadWorld(t).below;
    localStorage.setItem(key, JSON.stringify({ ...w, below: 7 })); const copy = J.exportWorld(t); localStorage.removeItem(key); J.importWorld(t, copy); out.handed = J.loadWorld(t).below; localStorage.setItem(key, was); return out; });
  expect(r).toMatchObject({ up: ['up'], sure: ['up'], shop: ['down'], five: 5, out: 0, handed: 7, told: ['up'], deep: ['down'] }); expect(r.shut).not.toEqual(['down']); expect(r.unlucky).toEqual(r.early);
});
test('MD-139: the same prize is worth more on a deep floor, unless the house rule is off', async ({ app, page }) => {
  await table(app, page); await go(page, { place: 'crypt' });
  const r = await page.evaluate(async () => { const E = await import('/src/table/encpane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable, key = 'md.table.world.' + t.meta.roomId, list = id => T.tableOf(id).list, scene = { ...T.rollAll(), prize: 1 + list('prize').findIndex(x => x.id === 'coins'), trouble: 1 + list('trouble').findIndex(x => x.id === 'nest'), place: 1 + list('place').findIndex(x => x.id === 'crypt') }, out = {};
    const at = z => { const w = JSON.parse(localStorage.getItem(key)); w.nodes[w.here].at[2] = z; localStorage.setItem(key, JSON.stringify(w)); return (/Reward: a chest with a pouch of (\d+) gp/.exec(E.populate(t, t.view().game, window.__pd, Math.random, scene)) || [])[1]; };
    t.submit('g/allowset', { boss: 'off', story: 'off' }); out.ground = at(0); out.deep = at(-4); out.high = at(2); t.submit('g/allowset', { depth: 'off' }); out.off = at(-4); return out; });
  expect(r).toEqual({ ground: '40', deep: '90', high: '65', off: '40' });
});
for (const mode of ['auto', 'big']) test(`MD-138: told to go to the surface, the party sets out without a question (${mode}) and keeps at it until it is there`, async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await go(page, { place: 'mine' }); await page.evaluate(async mode => { const t = window.__pdTable; for (const c of Object.values(t.view().game.cards)) t.submit('g/autoplay', { cid: c.card.cid, on: true });
    localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); { const M = await import('/src/map/mappane.js'), g = t.view().game; M.leaveHidden(t); for (const k of Object.keys(g.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); t.submit('g/enc', { stop: true }); t.submit('g/enc', {}); } t.submit('g/mode', { pace: 'ludicrous' }); window.__told = ''; window.__asked = 0; t.on('state', () => { window.__told += (t.view().game.elog || []).map(x => x.text || x).join('|'); if (document.querySelector('[data-decide="onward"]')) window.__asked++; }); window.__from = t.view().game.map; t.submit('g/pause', { on: false }); t.emit('state'); }, mode);
  const sel = page.locator('#tabledrawer [data-orderchip] select'); await expect(sel.locator('option', { hasText: 'Go to the surface' })).toHaveCount(1); await expect(sel.locator('option', { hasText: 'Go deep' })).toHaveCount(1); await sel.selectOption('head:up'); await expect(page.locator('#tabledrawer [data-orderchip]')).toContainText('To the surface');
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map !== window.__from && !!g.enc && g.map.label !== window.__from.label; }), { timeout: 80000 }).toBe(true);
  expect(await page.evaluate(() => window.__told)).toContain('making for the surface'); expect(await page.evaluate(() => window.__asked)).toBe(0);
  const w = await world(page), here = w.nodes[w.here]; if (isSurface(here.place)) { await expect.poll(() => page.evaluate(() => window.__told)).toContain('The party is on the surface.'); await expect.poll(() => page.evaluate(() => ((window.__pdTable.view().game.orders || {}).head) || '')).toBe(''); } else expect(await page.evaluate(() => window.__pdTable.view().game.orders.head)).toBe('up');
});
test('Full auto rests between two places without a card; a mine does not climb for ever', async ({ app, page }) => {
  await table(app, page); await page.evaluate(() => { for (const c of Object.values(window.__pdTable.view().game.cards)) window.__pdTable.submit('g/autoplay', { cid: c.card.cid, on: true }); }); await go(page, { place: 'tavern' });
  const run = await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable, seen = []; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.submit('g/pause', { on: false });
    const look = () => { if (document.querySelector('[data-key="rest"]')) seen.push('card'); }, mo = new MutationObserver(look); mo.observe(document.body, { childList: true, subtree: true }); const was = t.view().game.map; let rested = false; const id = setInterval(() => { if (t.view().game.rest) rested = true; }, 5);
    S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8 }, Math.random, { kind: 'short' }); if (t.view().game.rest) rested = true; const end = Date.now() + 12000; while (Date.now() < end && !(t.view().game.map && t.view().game.map !== was && t.view().game.enc)) await new Promise(r => setTimeout(r, 50));
    clearInterval(id); mo.disconnect(); return { rested, seen }; }); expect(run).toEqual({ rested: true, seen: [] });
  const sides = await page.evaluate(async () => { const J = await import('/src/table/journey.js'), { makeMap, encode } = await import('/src/map/grid.js'), t = { meta: { roomId: 'climb' } }, out = [];
    const rec = () => ({ enc: encode(makeMap(10, 10)), name: 'Mine', entries: [{ x: 1, y: 1, name: 'Down', dir: 'down' }, { x: 8, y: 8, name: 'Up', dir: 'up' }, { x: 9, y: 5, name: 'East', dir: 'e' }] }); let id = J.joinPlace(t, rec(), 'mine'); for (let i = 0; i < 2; i++) { const r = rec(); id = J.joinPlace(t, r, 'mine', { from: id, dir: 'up' }); out.push([J.loadWorld(t).nodes[id].at[2], r.entries.map(e => e.dir)]); } return out; });
  expect(sides).toEqual([[1, ['down', 'up', 'e']], [2, ['down', 'e']]]);
});
test('Big moments: which way is the party\'s to say, and a way they came by has its name', async ({ app, page }) => {
  test.setTimeout(150000); await table(app, page); await page.evaluate(() => { for (const c of Object.values(window.__pdTable.view().game.cards)) window.__pdTable.submit('g/autoplay', { cid: c.card.cid, on: true }); window.__pdTable.submit('g/mode', { pace: 'ludicrous' }); });
  await go(page, { place: 'forest' }); const dir = (await world(page)).nodes.p1.ways[1].dir; await go(page, { dir }); const back = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up' }[dir], word = { n: 'North', s: 'South', e: 'East', w: 'West', up: 'Up', down: 'Down' }[back];
  // nothing in it, everything seen, and quiet: the question comes at once
  await page.evaluate(async back => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, l = M.loadLocal(t); M.reopenMap(t, { ...JSON.parse(M.rawLocal(t)), unrevealed: [], staged: {}, loot: [], hiddenRows: [] }, { label: l.label, mood: t.view().game.map.mood }); for (const k of Object.keys(t.view().game.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); for (const x of t.view().game.loot) t.submit('g/unloot', { id: x.id }); t.submit('g/pause', { on: false }); t.submit('g/idle', { done: true }); }, back);
  const ask = page.locator('#tabledrawer [data-question] [data-decide="onward"]'); await expect(ask).toBeVisible({ timeout: 60000 }); await ask.getByRole('button', { name: 'Which way…' }).click(); await expect(ask).toContainText('Which way?'); await expect(ask.getByRole('button', { name: `${word}: Forest` })).toBeVisible(); await expect(ask.getByRole('button', { name: /: \?$/ }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/which-way-390x700.png' }); await expect.poll(() => ask.evaluate(q => [...q.querySelectorAll('button')].filter(e => e.offsetHeight < 44 || e.scrollWidth > e.clientWidth + 1).map(e => `${e.textContent} ${e.offsetHeight} ${e.scrollWidth}/${e.clientWidth}`))).toEqual([]);
  await ask.getByRole('button', { name: '‹ Back' }).click(); await expect(ask.getByRole('button', { name: 'Next place' })).toBeVisible(); await ask.getByRole('button', { name: 'Which way…' }).click(); await ask.getByRole('button', { name: `${word}: Forest` }).click();
  await expect.poll(async () => (await world(page)).here, { timeout: 60000 }).toBe('p1');
});
test('@quick new monsters move in only after a long rest, half the time, and not where old ones are left', () => {
  const rec = { local: { staged: { 'c:x': {} } }, longs: 2 }, at = (longs, resting, rule, roll) => movedIn(rec, longs, resting, rule, () => roll);
  expect(at(2, false, 'always', 0)).toBe(false); expect(at(3, false, 'half', 0.49)).toBe(true); expect(at(3, false, 'half', 0.5)).toBe(false); expect(at(2, true, 'half', 0)).toBe(true); expect(at(3, false, 'always', 0.99)).toBe(true); expect(at(3, true, 'never', 0)).toBe(false);
  expect(movedIn({ ...rec, local: { staged: { 'm:Orc 1': {} } } }, 9, true, 'always', () => 0)).toBe(false); expect(movedIn({ local: {} }, 1, false, 'half', () => 0)).toBe(true);
});
test('a long rest, and the tavern has new guests: hidden, on the same map, one level easier, with a lesser prize', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await page.evaluate(() => window.__pdTable.submit('g/allowset', { refill: 'always' })); await go(page, { place: 'tavern' }); const dir = (await world(page)).nodes.p1.ways[1].dir, back = { n: 's', s: 'n', e: 'w', w: 'e', up: 'down', down: 'up' }[dir];
  const clear = () => page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, g = t.view().game; M.leaveHidden(t); const l = M.loadLocal(t); for (const x of l.loot) M.dropHiddenLoot(t, x.id); for (const x of g.loot) t.submit('g/unloot', { id: x.id }); for (const k of Object.keys(g.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); });
  const monsters = async () => page.evaluate(async () => { const l = (await import('/src/map/mappane.js')).loadLocal(window.__pdTable), g = window.__pdTable.view().game; return [...Object.keys(l.staged), ...Object.keys(g.pos)].filter(k => k[0] === 'm').length; });
  await clear(); const was = await local(page);
  expect(await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), t = window.__pdTable, l = M.loadLocal(t), r = JSON.parse(M.rawLocal(t)), lit = l.cells.map((_, i) => `${i % l.w},${Math.floor(i / l.w)}`).filter(c => !l.unrevealed.includes(c)); M.reopenMap(t, { ...r, losSeen: lit }, { label: l.label }); return JSON.parse(M.rawLocal(t)).losSeen; })).toEqual([]);   // left before the fight's first look round: a place forgot what had been seen there
  await go(page, { dir }); await clear(); await go(page, { dir: back }); expect(await monsters()).toBe(0);   // no rest: quiet
  await go(page, { dir }); await clear(); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/pause', { on: false }); if (t.view().game.enc) t.submit('g/enc', { stop: true }); t.submit('g/rest', { kind: 'long' }); }); await expect.poll(async () => (await world(page)).longs | 0).toBe(1); await page.evaluate(() => { window.__pdTable.submit('g/rest', { stop: true }); window.__pdTable.submit('g/enc', {}); });
  await go(page, { dir: back }); expect((await world(page)).here).toBe('p1'); expect(await monsters()).toBeGreaterThan(0); const now = await local(page); expect(now.cells).toBe(was.cells); expect(now.unrevealed).toBeLessThanOrEqual(was.unrevealed); const prize = await page.evaluate(async () => { const { prizeOf, KINDS } = await import('/src/map/treasure.js'), T = await import('/src/table/tough.js'), levels = Object.values(window.__pdTable.view().game.cards).map(c => c.card.level), l = (await import('/src/map/mappane.js')).loadLocal(window.__pdTable), all = [...l.loot, ...window.__pdTable.view().game.loot].filter(x => x.id === 'reward'); return [all.length, KINDS.some(p => prizeOf(p, { levels, tough: T.toughNow(), less: true }) === l.chests.reward.holds) && all[0].label === 'a chest', JSON.stringify(window.__pdTable.view().game.loot).includes('moved')]; }); expect(prize).toEqual([1, true, false]);
});
test('@quick a place cleared before is one danger level easier', async () => {
  const { toughBelow } = await import('../src/table/tough.js'), { TOUGH } = await import('../src/map/scene.js'), ids = Object.keys(TOUGH);
  ids.slice(1).forEach((id, i) => expect(toughBelow(id), id).toBe(TOUGH[ids[i]])); expect(toughBelow(ids[0])).toBe(TOUGH[ids[0]] / 2);
});
for (const width of [320, 390]) test(`the scene card at ${width} px: a way on is picked there, to new ground and back to a place they know`, async ({ app, page }) => {
  test.setTimeout(60000); await table(app, page); await page.setViewportSize({ width, height: 700 }); await go(page, { place: 'forest' });
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'), pick = card.getByLabel('Way on'), open = async () => { await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll')); await expect(card).toBeVisible(); };
  const begin = async () => { await page.evaluate(() => { window.__was = window.__pdTable.view().game.map; window.__pdTable.submit('g/pause', { on: false }); }); await card.locator('[data-begin]').click(); await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map !== window.__was && g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length === 2; }, null, { timeout: 15000 }); await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); };
  await open(); await expect(pick).toHaveValue(''); const dirs = await pick.locator('option').evaluateAll(l => l.map(o => o.value).filter(Boolean)); expect(dirs.length).toBeGreaterThanOrEqual(4); const free = dirs.find(d => 'nsew'.includes(d)), back = { n: 's', s: 'n', e: 'w', w: 'e' }[free];   // under the open sky every side is a way
  await pick.selectOption(free); await expect(pick.locator('option:checked')).toContainText('unknown'); const place = await card.getByLabel('Place: pick by hand').locator('option:checked').textContent(); await expect(() => card.scrollIntoViewIfNeeded()).toPass(); await page.screenshot({ path: `test-results/shots/way-on-${width}.png` });
  expect(await card.evaluate(c => { const d = document.querySelector('#tabledrawer'); return [c.querySelector('[data-wayon] select').offsetHeight >= 44, d.scrollWidth <= d.clientWidth + 1]; })).toEqual([true, true]);
  await begin(); let w = await world(page); expect(w.here).toBe('p2'); expect(w.nodes.p2.at).toEqual(stepFrom([0, 0, 0], free)); expect(beyond(w.nodes.p1, free, 0)).toContain(w.nodes.p2.place); expect(w.nodes.p1.taken).toEqual([free]); expect(place).toBeTruthy();
  await open(); await expect(pick).toHaveValue(''); await pick.selectOption(back); await expect(pick.locator('option:checked')).toContainText('Forest, been there'); await expect(card.getByLabel('Place: pick by hand')).toHaveCount(0); await expect(card).toContainText('as you left it'); await begin(); w = await world(page); expect(w.here).toBe('p1'); expect(Object.keys(w.nodes)).toHaveLength(2);
  await open(); await begin(); w = await world(page); expect(w.nodes.p3.at[0]).toBeGreaterThan(3);   // a journey lies apart
});
test('the world goes to the next DM: every place, the last ones as they were left; a broken one is left out', async ({ app, page }) => {
  test.setTimeout(90000); await table(app, page); await go(page, { place: 'tavern' }); await go(page, { dir: (await world(page)).nodes.p1.ways[1].dir });
  const r = await page.evaluate(async () => { const J = await import('/src/table/journey.js'), out = J.exportWorld(window.__pdTable), t = { meta: { roomId: 'other' } }, bad = JSON.parse(JSON.stringify(out)); bad.nodes.p9 = { place: 'moon' }; bad.nodes['__x'] = bad.nodes.p1; bad.recs.p2 = { local: { enc: 'junk' } };
    J.importWorld(t, bad); const got = J.loadWorld(t), same = JSON.stringify(got.recs.p1) === JSON.stringify(out.recs.p1); J.importWorld(t, null); J.importWorld(t, { v: 1, key: '<b>' }); return { same, ids: Object.keys(got.nodes), recs: Object.keys(got.recs), here: got.here, key: got.key === out.key, kept: Object.keys(J.loadWorld(t).nodes).length, ways: JSON.stringify(got.nodes.p1.ways) === JSON.stringify(out.nodes.p1.ways) }; });
  expect(r).toEqual({ same: true, ids: ['p1', 'p2'], recs: ['p1'], here: 'p2', key: true, kept: 2, ways: true });
});
test('MD-156: two rooms with nothing new past either are not walked to and fro for ever: the party sets out for somewhere else', async ({ app, page }) => {
  test.setTimeout(90000); await table(app, page); await page.evaluate(async () => {
    const J = await import('/src/table/journey.js'), M = await import('/src/map/mappane.js'), { makeMap, encode } = await import('/src/map/grid.js'), t = window.__pdTable, room = (name, x) => ({ enc: encode(makeMap(8, 8)), unrevealed: [], secret: [], name, entries: [{ x, y: 4, name: 'Door', dir: x ? 'e' : 'w' }] }), seen = window.__seen = [];
    t.submit('g/mode', { pace: 'ludicrous' }); t.submit('g/allowset', { feats: 'off' }); for (const c of Object.values(t.view().game.cards)) t.submit('g/autoplay', { cid: c.card.cid, on: true });
    t.on('state', () => { const l = J.loadWorld(t).here; if (l && l !== seen.at(-1)) seen.push(l); });
    const put = () => Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 3, y: 2 + i })), a = room('Room A', 7), b = room('Room B', 0);
    const id = J.joinPlace(t, a, 'cellar'); M.loadMapRecord(t, a); await new Promise(r => setTimeout(r, 400)); put(); J.leavePlace(t, t.view().game); J.joinPlace(t, b, 'cellar', { from: id, dir: 'e' }); t.submit('g/leave', {}); M.loadMapRecord(t, b); await new Promise(r => setTimeout(r, 400)); put(); t.submit('g/enc', {}); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); });
  await expect.poll(() => page.evaluate(() => window.__seen), { timeout: 20000 }).toContain('p3'); expect(await page.evaluate(() => window.__seen)).toEqual(['p1', 'p2', 'p3']); expect(await page.evaluate(async () => (await import('/src/table/journey.js')).loadWorld(window.__pdTable).back)).toEqual([]);
});
test('MD-246: a party that runs does not run back to those it ran from while there is another way; when it must, they do not stand at the door', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await go(page, { place: 'street-market' }); let w = await world(page); const home = w.nodes[w.here], dir = home.ways.find(e => ['n', 'e', 's', 'w'].includes(e.dir) && e.dir !== home.ways[0].dir).dir, back = { n: 's', s: 'n', e: 'w', w: 'e' }[dir];
  const ran = () => page.evaluate(async () => [...(await import('/src/table/journey.js')).ranFrom(window.__pdTable)]); expect(await ran()).toEqual([]);
  // enemies at the way out, seen; the party gets away through it
  await page.evaluate(async dir => { const M = await import('/src/map/mappane.js'), { startSpots } = await import('/src/map/scene.js'), { wayDir } = await import('/src/map/entries.js'), t = window.__pdTable, l = M.loadLocal(t), way = l.entries.find(e => wayDir(l, e) === dir), [s] = startSpots(l, [1], [way.x, way.y], []); for (const k of Object.keys(t.view().game.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); window.__pd.bag.init = window.__pd.bag.init || { round: 1, turn: 0, rows: [] }; window.__pd.bag.init.rows.push({ name: 'Orc 71', total: 0, kind: 'npc', ac: 13, hp: { cur: 15, max: 15 } }); t.submit('g/place', { key: 'm:Orc 71', x: s.x, y: s.y, fog: true });
    const J = await import('/src/table/journey.js'), g = t.view().game, pos = { ...g.pos, 'm:Orc 71': { x: s.x, y: s.y, sz: 1, reach: 5 } }, ran = () => J.loadWorld(t).recs[J.loadWorld(t).here].ran; window.__seen = []; for (const o of [{ ...g, pos }, { ...g, pos, flight: { st: 'gone', quiet: true } }, { ...g, flight: { st: 'gone' } }, { ...g, pos, flight: { st: 'gone' } }]) { J.leavePlace(t, o); window.__seen.push(!!ran()); } t.submit('g/unplace', { key: 'm:Orc 71' }); }, dir);
  expect(await page.evaluate(() => window.__seen), 'left in peace, crept by, nobody there, ran').toEqual([false, false, false, true]); const rec = (await world(page)).recs[home.id];
  await go(page, { dir }); await page.evaluate(([id, rec]) => { const k = 'md.table.world.' + window.__pdTable.meta.roomId, w = JSON.parse(localStorage.getItem(k)); w.recs[id] = rec; localStorage.setItem(k, JSON.stringify(w)); }, [home.id, rec]);
  w = await world(page); expect(w.here).not.toBe(home.id); expect(w.recs[home.id].ran).toBe(true); expect(await ran(), 'one enemy was in sight there').toEqual([[back, 1]]);
  const door = await page.evaluate(async ([id, back, dir]) => { const J = await import('/src/table/journey.js'), t = window.__pdTable, r = J.openPlace(t, J.nextBy(t, back)), d = r.rec.entries[0], p = r.rec.staged['m:Orc 71'], { distances } = await import('/src/map/scene.js'), { decode } = await import('/src/map/grid.js'), m = decode(r.rec.enc); return distances(m, d).get(p.y * m.w + p.x); }, [home.id, back, dir]); expect(door, 'steps from the door').toBeGreaterThanOrEqual(8);
});
