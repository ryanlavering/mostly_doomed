// MD-236 (owner, 2026-12-31): "Secret doors: If the map has one, it should have a hint in a monument or dialogue that bots can detect to try more perception checks. Once a secret door is found the party definitely wants to get through. Inside should be a legitimately secret space with a guaranteed reward of high value."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, decode, makeMap } from '../src/map/grid.js';
import { reach, builderOf } from '../src/map/gen.js';
import { sceneMap } from '../src/map/scenemap.js';
import { rollAll, entryFor } from '../src/map/scenetables.js';
import { withVault, vaultOf, hinted, aboutThere } from '../src/map/vault.js';
import { vaultPrizes, richness } from '../src/map/treasure.js';
import { parseLoot } from '../src/table/loot.js';
import { lookFinds } from '../src/table/feats.js';
import { hunches, huntPlan, newHunt, watchWalls, TRIES } from '../src/table/secrets.js';
import { mulberry32 } from '../src/rand.js';

const open = rec => ({ ...decode(rec.enc), entries: rec.entries, secret: rec.secret }), floor = m => m.cells.filter(k => k !== 's').length;
test('@quick a hidden door always leads to a closed room, everything else can still be walked to, and no way out is in there', () => {
  const n = {}, bad = [];
  for (let i = 0; i < 700; i++) {
    const rng = mulberry32(i + 1), rolls = rollAll(rng), place = entryFor('place', rolls).id, rec = sceneMap(rolls, rng), had = open(rec), r = withVault(rec, place), m = open(r), v = vaultOf(m), b = builderOf(place), k = n[b] ||= [0, 0], say = w => bad.push(`${i} ${place}: ${w}`); k[0]++;
    expect(withVault(rec, place)).toEqual(r); if (!v) { if (m.secret.length) say('a hidden door to nowhere'); continue; }
    k[1]++; const e = m.entries[0], out = reach(m, e.x, e.y, m.secret), all = reach(m, e.x, e.y, []); if (b === 'open') say('under the sky');
    if (v.spots.length < 4) say(`${v.spots.length} squares`); if (v.spots.some(c => out.has(c.y * m.w + c.x) || !all.has(c.y * m.w + c.x))) say('not closed');
    for (const w of m.entries) if (!out.has(w.y * m.w + w.x)) say(`${w.name} is shut in`); if (floor(m) < floor(had) * .75) say('too much of the place is gone');
    const at = aboutThere(m, v.door, rng), [x, y] = v.door.split(',').map(Number); if (!at || Math.max(Math.abs(at[0] - x), Math.abs(at[1] - y)) > 2 || !out.has(at[1] * m.w + at[0])) say('nowhere to search from');
  }
  expect(bad.slice(0, 5)).toEqual([]); expect(n.rooms[1] / n.rooms[0]).toBeGreaterThan(.3); expect(n.rooms[1] / n.rooms[0]).toBeLessThan(.6); expect(n.caves[1]).toBeGreaterThan(5); expect(n.open[1]).toBe(0);
});
test('@quick one thing or one person hints at it, easily, without a word on which stone; stories, traders and prizes keep their own', () => {
  const feats = [{ id: 'a', x: 2, y: 5, name: 'an altar', text: 'x', dc: 15 }, { id: 'b', x: 1, y: 1, name: 'Bo', who: true, text: 'x', dc: 13, hides: { text: 'Hm.' } }, { id: 'c', x: 1, y: 1, name: 'Cy', who: true, trade: 'inn', dc: 13, hides: { text: 'Hm.' } }, { id: 'd', x: 3, y: 3, name: 'a box', dc: 12, hides: { text: 'y', loot: 'a cup' } }, { id: 's', x: 3, y: 3, name: 'a tale', who: true, dc: 12, hides: { text: 'z' } }], got = new Set();
  for (let i = 0; i < 60; i++) { const l = hinted(feats, '9,5', mulberry32(i), [feats[4]]), h = l.filter(f => f.hides && f.hides.clue); expect(h).toHaveLength(1); got.add(h[0].id); expect(h[0].dc).toBe(9); expect(h[0].hides.text).toMatch(/wall to the (east|south-east)\.$/); expect(h[0].hides.text.length).toBeLessThan(160); expect(h[0].hides.text).not.toContain('9,5'); }
  expect([...got].sort()).toEqual(['a', 'b']); const f = hinted([feats[0]], '9,5')[0]; expect(lookFinds(f, 9, ['9,5'])).toMatchObject({ clue: '9,5' }); expect(lookFinds(f, 9, ['9,5']).door).toBeUndefined(); expect(lookFinds(f, 8, ['9,5'])).toEqual({}); expect(lookFinds(f, 9, []).clue).toBeUndefined();
});
test('@quick what lies in there is worth it, at any level; now and then something for the end of the game', () => {
  let relics = 0; for (const lv of [1, 5, 11, 17]) for (let i = 0; i < 400; i++) {
    const [a, b] = vaultPrizes({ levels: [lv] }, mulberry32(i * 31 + lv)), gp = +(/(\d+) gp/.exec(b) || [])[1]; expect(gp, b).toBeGreaterThanOrEqual(200 * richness([lv])); expect(parseLoot(a)).toBeTruthy(); expect(a).not.toMatch(/^a (silvered )?dagger$/); if (/\+3|crown|egg/.test(a) && lv < 5) relics++; }
  expect(relics / 400).toBeGreaterThan(.07); expect(relics / 400).toBeLessThan(.2); expect(parseLoot('a +3 longsword')).toEqual({ item: { name: '+3 Longsword', type: 'melee', uses: null } });
});
let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const WELL = { id: 'f1', x: 3, y: 1, name: 'an old well', text: 'Deep.' };
function room() {
  const m = makeMap(16, 7, 'o'); for (let y = 0; y < 7; y++) m.cells[y * 16 + 11] = 's';
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(m), label: 'T' });
  g = { ...g, cards: Object.fromEntries(['a', 'b'].map(c => [c, { seat: true, bot: true, card: { cid: c, name: c, cls: 'Fighter', level: 3, hp: { cur: 20, max: 20 }, speed: 30, conds: [] } }])) };
  return red(red(red(red(g, 'g/place', { key: 'c:a', x: 3, y: 2 }), 'g/place', { key: 'c:b', x: 1, y: 5 }), 'g/enc', {}), 'g/feats', { list: [WELL] });
}
const told = (g, d) => { const a = red(g, 'g/featlook', { id: 'f1', key: 'c:a', total: 12 }); return red(a, 'g/feattold', { id: 'f1', req: a.feats[0].ask.id, text: 'A draft.', ...d }); };
test('@quick the hint is a square to search around, only from the DM; a door found near it settles it, one far off does not', () => {
  const g = told(room(), { hunch: [9, 3] }); expect(hunches(g)).toEqual([{ id: 'f1', x: 9, y: 3 }]); for (const bad of [[99, 3], [1.5, 2], '9,3', [9], null]) expect(hunches(told(room(), { hunch: bad }))).toEqual([]);
  const at = (x, found) => { const o = red(red(g, 'g/place', { key: 'c:a', x, y: 3 }), 'g/dreq', { key: 'c:a', act: 'search' }); return red(o, 'g/dres', { id: o.dreq[0].id, msg: 'a looks', ...(found ? { found } : {}) }); };
  expect(hunches(at(9, true))).toEqual([]); expect(hunches(at(9, false))).toHaveLength(1); expect(hunches(at(2, true))).toHaveLength(1);
});
test('@quick the bots walk to the hint, search until they find or have tried enough, then open the door and step in', () => {
  let g = told(room(), { hunch: [9, 3] }); const s = newHunt('x'), me = () => ({ speed: 30 }), go = () => { watchWalls(s, g.map); return huntPlan(g, ['c:a', 'c:b'], me, s); }; let searched = 0;
  for (let i = 0; i < 40; i++) { const p = go(); if (!p) break; if (p.search) { searched++; expect(p.search.every(k => Math.abs(g.pos[k].x - 9) <= 1 && Math.abs(g.pos[k].y - 3) <= 1)).toBe(true); } for (const w of p.walks || []) g = { ...g, pos: { ...g.pos, [w.key]: { ...g.pos[w.key], ...w.path.at(-1) } } }; }
  expect(searched).toBe(TRIES); expect(go()).toBeNull();
  const put = k => { const cells = [...g.map.cells]; cells[3 * 16 + 11] = k; g = { ...g, map: { ...g.map, cells } }; }; put('D'); let p; for (let i = 0; i < 5 && !(p = go()).door; i++) for (const w of p.walks) g = { ...g, pos: { ...g.pos, [w.key]: { ...g.pos[w.key], ...w.path.at(-1) } } };
  expect(p.door).toMatchObject({ x: 11, y: 3 }); put('O'); p = go(); expect(p.walks[0].path.at(-1)).toMatchObject({ x: 11, y: 3 }); g = { ...g, pos: { ...g.pos, [p.walks[0].key]: { ...g.pos[p.walks[0].key], x: 11, y: 3 } } }; expect(go()).toBeNull();
});

test('@quick whoever searches at the spot of a hint can find that door, also from its far side; without the hint 10 ft are 10 ft', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; const { resolveDoors, putRawLocal, loadLocal } = await import('../src/map/mappane.js');
  const go = (hint, x) => { let g = told(room(), hint ? { hunch: [9, 3] } : {}); g = red(red(g, 'g/place', { key: 'c:a', x, y: 3 }), 'g/dreq', { key: 'c:a', act: 'search' }); const t = { meta: { roomId: 'h' + hint + x }, view: () => ({ game: g }), submit: (k, d) => { g = red(g, k, d); return true; } }, cells = [...g.map.cells]; cells[3 * 16 + 11] = 'D';
    putRawLocal(t, JSON.stringify({ enc: encode({ w: 16, h: 7, cells }), unrevealed: [], secret: ['11,3'], label: 'T', feats: [{ ...WELL, dc: 9, told: 'A draft.', ...(hint ? { hunch: [9, 3] } : {}) }] })); resolveDoors(t, g, () => .9); const m = loadLocal(t); return [m.secret.length === 0, hunches(m).length, hunches(g).length]; };
  expect(go(true, 8)).toEqual([true, 0, 0]); expect(go(false, 8)).toEqual([false, 0, 0]); expect(go(false, 9)).toEqual([true, 0, 0]); expect(go(true, 5)).toEqual([false, 1, 1]);
});

test('Full auto: from the hint to the chest behind the wall, and nothing about it is sent before', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { loadMapRecord, hideInScene, setSight } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; setSight(true); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto');
    const w = 16, h = 9, cells = Array.from({ length: w * h }, (_, i) => { const x = i % w, y = Math.floor(i / w); return y === 0 || y === h - 1 || x === 0 || x === w - 1 || x === 11 ? 's' : 'o'; }); cells[4 * w + 11] = 'D';
    const all = cells.map((_, i) => i % w + ',' + Math.floor(i / w)); loadMapRecord(t, { enc: encode({ w, h, cells }), unrevealed: all.filter(s => +s.split(',')[0] > 11), secret: ['11,4'], name: 'Hall', entries: [{ x: 1, y: 4, name: 'In' }] });
    hideInScene(t, { feats: [{ id: 'f1', x: 4, y: 2, name: 'an old altar', text: 'It is cold.', dc: 5, hides: { text: 'A cold draft blows here. Something is odd about the wall to the east.', clue: '11,4' } }], loot: [{ id: 'vault1', x: 14, y: 4, kind: 'loot', label: 'a chest', chest: true }], chests: { vault1: { holds: 'a jeweled cup worth 600 gp', tid: 'treasure-v' } } }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map); const sent = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game)); expect(sent).not.toMatch(/11,4|vault1|cold draft|600 gp/);
  await page.evaluate(() => { const real = Math.random; Math.random = () => .6 + real() * .35; const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2 + i, y: 4 })); t.submit('g/enc', {}); });
  await page.waitForFunction(() => window.__pdTable.view().game.feats.some(f => f.hunch), null, { timeout: 40000 }); await page.screenshot({ path: 'test-results/shots/hunch.png' });
  await page.waitForFunction(() => window.__pdTable.view().game.found.some(f => f.label === 'a jeweled cup worth 600 gp'), null, { timeout: 60000 });
  const r = await page.evaluate(() => { const g = window.__pdTable.view().game; return { hunch: g.feats.some(f => f.hunch), door: g.map.cells[4 * 16 + 11] }; }); expect(r).toEqual({ hunch: false, door: 'O' });
});
test('MD-262: the ring about where a hint says to search is drawn in the DM\'s view only, not in the party\'s or a character\'s', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; loadMapRecord(t, { enc: encode({ w: 9, h: 7, cells: Array(63).fill('o') }), unrevealed: [], secret: [], name: 'Hall' }); t.emit('state'); }); await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => { const t = window.__pdTable, real = t.view.bind(t), id = Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: 'c:' + id, x: 2, y: 2 }); t.view = () => { const v = real(); return { ...v, game: { ...v.game, feats: [{ id: 'f1', x: 4, y: 2, name: 'an old altar', text: 'It is cold.', told: 'A draft.', hunch: [6, 4] }] } }; }; return id; });
  const cv = page.locator('#tabledrawer canvas[data-map]'); for (const [eyes, n] of [['party', '0'], ['dm', '1'], [cid, '0'], ['mode', '0']]) { await page.evaluate(e => { const t = window.__pdTable; localStorage.setItem('md.table.eyes.' + t.meta.roomId, e); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.emit('state'); }, eyes); await expect(cv, eyes).toHaveAttribute('data-rings', n); }
});
