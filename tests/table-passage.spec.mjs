// MD-302 (owner, 2027-01-02): locked doors "to provide 'shortcut' paths directly to story point destinations … The locked door would lead to the nearest unreached story destination, with a max radius based on its level."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { aimFrom, levelFor, withPassage, hiddenPassage, SHORT } from '../src/map/passage.js';
import { vaultOf, pocketOf } from '../src/map/vault.js';
import { addPlace, cleanPlace, emptyWorld, past, placePast, publicPlace, towards, walked, waysOf } from '../src/map/world.js';
import { cleanEntries, seenWays } from '../src/map/entries.js';
import { isoLayout } from '../src/map/isoworld.js';
import { decode, kindAt } from '../src/map/grid.js';
import { sceneMap } from '../src/map/scenemap.js';
import { rollAll, tableOf } from '../src/map/scenetables.js';
import { LOCK_DCS, lockLevel, lockMost } from '../src/table/keys.js';
import { mulberry32 } from '../src/rand.js';

test('@quick the nearest place they have heard of, as far as the level of the lock reaches, and never next door', () => {
  expect([2, 3, 4, 5, 8, 9].map(levelFor)).toEqual([3, 4, 4, 5, 5, 0]); const goals = [{ id: 'p1', at: [1, 0, 0] }, { id: 'p2', at: [2, 2, 0] }, { id: 'p3', at: [0, 2, 0] }, { id: 'p4', at: [0, -9, 0] }];
  expect(aimFrom([0, 0, 0], goals, 5)).toEqual({ id: 'p3', lv: 3 }); expect(aimFrom([0, 0, 0], goals.slice(0, 2), 5)).toEqual({ id: 'p2', lv: 4 }); expect(aimFrom([0, 0, 0], goals.slice(0, 2), 3)).toBeNull(); expect(aimFrom([0, 0, 0], [goals[0], goals[3]], 5)).toBeNull();
  const rng = mulberry32(3); for (const lv of [1, 5, 9, 20]) expect(Math.max(...Array.from({ length: 800 }, () => lockLevel([lv], rng)))).toBe(lockMost([lv]));
});
const maps = (n, seed = 7) => { const rng = mulberry32(seed); return ['crypt', 'cave', 'cellar', 'sewer', 'ruined-keep', 'mine'].flatMap(id => Array.from({ length: n }, () => sceneMap({ ...rollAll(rng), place: 1 + tableOf('place').list.findIndex(p => p.id === id) }, rng))); };
test('@quick the passage is no part of the way through the map: behind one locked door, with a way out of its own; secret rooms stay as they were', () => {
  let made = 0, hidden = 0; const all = maps(12);
  for (const rec of all) {
    const r = withPassage(rec, { id: 'p9', lv: 4 }); if (r === rec) continue; made++; const m = { ...decode(r.enc), entries: r.entries, secret: r.secret || [] }, was = decode(rec.enc), e = r.entries.at(-1), [door] = Object.keys(r.lockDcs), [x, y] = door.split(',').map(Number);
    expect(r.entries.slice(0, -1)).toEqual(cleanEntries(rec.entries)); expect(e).toMatchObject({ dir: SHORT, to: 'p9' }); expect(r.lockDcs[door]).toBe(LOCK_DCS[3]); expect(kindAt(m, x, y)).toBe('L'); const floor = pocketOf(m, door); expect(floor.some(c => c.x === e.x && c.y === e.y)).toBe(true);
    const cut = new Set([door, ...floor.map(c => c.x + ',' + c.y)]); was.cells.forEach((k, i) => { const c = i % was.w + ',' + Math.floor(i / was.w); if (!cut.has(c) && m.cells[i] !== k) expect(m.cells[i]).toBe('s'); });
    const open = pocketOf({ ...m, entries: rec.entries, secret: m.secret }, door); expect(open).toEqual(floor); for (const d of rec.secret || []) expect(pocketOf(m, d)).toEqual(pocketOf({ ...was, entries: rec.entries, secret: rec.secret }, d));
    if (hiddenPassage(m)) { hidden++; expect(hiddenPassage(m)).toBe(door); } const v = vaultOf(m); if (v) expect(v.door).not.toBe(door); expect(withPassage(r, { id: 'p9', lv: 4 })).toBe(r);
  }
  expect(made).toBeGreaterThan(all.length / 2); expect(hidden).toBeGreaterThan(0); expect(hidden).toBeLessThan(made / 2);
});
test('@quick where it leads: straight there and back, on the world map too, and nobody is told before they have gone it', () => {
  let w = emptyWorld(), a, b, c; [w, a] = addPlace(w, { place: 'crypt', at: [0, 0, -1], land: 'town', name: 'A', ways: [{ x: 4, y: 4, name: 'Passage', dir: SHORT, to: 'p3' }, { x: 9, y: 4, name: 'E', dir: 'e' }] }); [w, b] = addPlace(w, { place: 'crypt', at: [1, 0, -1], land: 'town', name: 'B' }); [w, c] = addPlace(w, { place: 'cave', at: [3, 1, -1], land: 'town', name: 'C', ways: [{ x: 1, y: 1, name: 'Passage', dir: SHORT, to: 'p1' }] });
  expect(past(w, a, SHORT).node.id).toBe(c); expect(past(w, c, SHORT).node.id).toBe(a); expect(towards(w, a, c)).toEqual([SHORT]); expect(towards(w, a, c, n => n.ways.filter(e => e.dir !== SHORT))).toEqual(['e']);
  const m = { w: 10, h: 10, cells: Array(100).fill('o') }, pub = id => cleanPlace(JSON.parse(JSON.stringify(publicPlace(w.nodes[id], m)))), places = () => Object.fromEntries([a, b, c].map(id => [id, pub(id)]));
  expect(JSON.stringify(pub(a))).not.toContain('"to"'); expect(JSON.stringify(seenWays(m, w.nodes[a].ways))).not.toContain('p3'); { const p = places(), by = new Map(Object.values(p).map(q => [q.at.join(), q])); expect(placePast(p, by, p[a], p[a].ways[0])).toBeUndefined(); expect(isoLayout({ places: p }).lines).toHaveLength(0); }
  w = walked(w, a, SHORT, c); expect(w.nodes[a].taken).toEqual([SHORT]); expect(w.nodes[c].taken).toEqual([SHORT]); const p = places(), by = new Map(Object.values(p).map(q => [q.at.join(), q])); expect(placePast(p, by, p[a], p[a].ways[0]).id).toBe(c); expect(placePast(p, by, p[c], p[c].ways[0]).id).toBe(a); expect(isoLayout({ places: p }).lines).toHaveLength(1);
  expect(waysOf(m, [{ x: 1, y: 1, name: 'P', dir: SHORT, to: 'p3' }])[0].to).toBe('p3'); expect(cleanEntries([{ x: 1, y: 1, dir: SHORT, to: '<b>' }, { x: 1, y: 1, dir: 'n', to: 'p3' }]).some(e => e.to)).toBe(false);
});
test('Full auto: told to go to a place they have heard of, they open the locked door and come out there, and the way back leads here', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const r = await page.evaluate(async () => {
    const J = await import('/src/table/journey.js'), M = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable, w = 14, h = 7; t.submit('g/allowset', { feats: 'off', quests: 'off' });
    const cells = Array.from({ length: w * h }, (_, i) => { const x = i % w, y = Math.floor(i / w); return y === 0 || y === h - 1 || x === 0 || x === w - 1 || x === 8 ? 's' : 'o'; }); cells[3 * w + 8] = 'L';
    const rec = { enc: encode({ w, h, cells }), unrevealed: cells.map((_, i) => i % w + ',' + Math.floor(i / w)).filter(s => +s.split(',')[0] > 8), secret: [], name: 'Hall', lockDcs: { '8,3': 30 }, entries: [{ x: 1, y: 3, name: 'In' }] }, id = J.joinPlace(t, rec, 'cellar'); M.loadMapRecord(t, rec); t.emit('state'); while (!t.view().game.map) await new Promise(r => setTimeout(r, 50));
    Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 2 + i })); let goal = ''; for (let i = 0; i < 50 && !goal; i++) { goal = J.hearOf(t, t.view().game, { quest: 'qq', heard: 'a far place', place: 'cellar' }); await new Promise(r => setTimeout(r, 50)); }
    M.setEntries(t, [...rec.entries, { x: 11, y: 3, name: 'Passage', dir: 'short', to: goal }]); { const k = Object.keys(localStorage).find(k => k.startsWith('md.table.world.')), W = JSON.parse(localStorage.getItem(k)); W.nodes[id].ways.push({ x: 11, y: 3, name: 'Passage', dir: 'short', to: goal }); localStorage.setItem(k, JSON.stringify(W)); }
    M.hideInScene(t, { loot: [{ id: 'key', x: 5, y: 2, kind: 'loot', label: 'an iron key (level 1)' }] }); M.setSight(true); t.submit('g/mode', { pace: 'ludicrous' }); t.submit('g/enc', {}); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); t.emit('state'); window.__told = ''; window.__seen = [];
    t.on('state', () => { const l = J.loadWorld(t).here; if (l !== window.__seen.at(-1)) window.__seen.push(l); for (const x of t.view().game.events || []) if (x.w && !window.__told.includes(x.w)) window.__told += x.w + '|'; }); return { id, goal }; });
  await expect.poll(() => page.evaluate(() => window.__told), { timeout: 45000 }).toContain('opens the locked door with the iron key'); await page.evaluate(goal => { const t = window.__pdTable; if (t.view().game.map.label === 'Hall') t.submit('g/order', { k: 'place', id: goal }); }, r.goal);
  await expect.poll(() => page.evaluate(() => window.__seen.length), { timeout: 30000 }).toBeGreaterThan(1); expect(await page.evaluate(() => window.__seen.slice(0, 2))).toEqual([r.id, r.goal]); expect(await page.evaluate(() => window.__told)).toContain('through the passage');
  const n = await page.evaluate(async id => (await import('/src/table/journey.js')).loadWorld(window.__pdTable).nodes[id], r.goal); expect(n.taken).toEqual(['short']); expect(n.ways.find(e => e.dir === 'short').to).toBe(r.id);
});
