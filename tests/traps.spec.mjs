// MD-238 (owner, 2026-12-31): "Traps: Sprung monsters, pits (...)". One that rings: noticed in time it harms nobody; walked into, monsters come.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { featPart } from '../src/map/features.js';
import { TRAPS, HOMES, ODDS, trapsFor, trapPart, stepsOn, asFeat } from '../src/map/traps.js';
import { PLACES } from '../src/map/scenetables.js';
import { comesFrom } from '../src/table/traps.js';
import { lineText } from '../src/table/events.js';
import { mulberry32 } from '../src/rand.js';

const field = () => ({ ...makeMap(20, 9), entries: [{ x: 0, y: 4 }, { x: 19, y: 4 }] }), trap = (more = {}) => ({ id: 'trap1', x: 8, y: 4, kind: 'wire', dc: 14, foes: ['Goblin', 'Goblin'], ...more });
test('@quick a trap lies on the way to a way out, away from both ends and from other things, in one place in four of those that have them', () => {
  expect(HOMES.filter(h => !PLACES.some(p => p.id === h))).toEqual([]); const m = field(), o = { map: m, place: 'crypt', start: { x: 0, y: 4 }, foes: ['Goblin'] }; let n = 0; const kinds = new Set();
  for (let i = 0; i < 1000; i++) { const [q] = trapsFor({ ...o, rng: mulberry32(i + 1), taken: [{ x: 9, y: 4 }] }); if (!q) continue; n++; kinds.add(q.kind); expect(q.x).toBeGreaterThanOrEqual(5); expect(q.x).toBeLessThanOrEqual(17); expect([q.x, q.y]).not.toEqual([9, 4]); expect(q.dc).toBeGreaterThanOrEqual(10); expect(q.dc).toBeLessThanOrEqual(15); expect(trapPart({ traps: [q] }).traps).toEqual([q]); }
  expect(n / 1000).toBeGreaterThan(ODDS - .05); expect(n / 1000).toBeLessThan(ODDS + .05); expect(kinds.size).toBe(3); expect(trapsFor({ ...o, place: 'street-market', rng: () => 0 })).toEqual([]); expect(trapsFor({ ...o, foes: [], rng: () => 0 })).toEqual([]);
  expect(trapPart({ traps: [trap({ kind: 'toString' }), trap({ dc: 99 }), 3, null] })).toEqual({}); expect(stepsOn([trap()], [[8, 4], [9, 4]])).toBeNull(); expect(stepsOn([trap()], [[6, 4], [7, 4], [8, 4], [9, 4]]).id).toBe('trap1');
  for (const kind of Object.keys(TRAPS)) for (const s of [true, false]) { const f = asFeat(trap({ kind }), s); expect(featPart({ feats: [f] }, m).feats[0]).toMatchObject(f); }
});

let seq = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq }, { host: 'dm', players: [] });
const POOL = [{ name: 'Goblin', cr: '1/4', hp: 7, ac: 15, size: 'Small', type: 'humanoid', initMod: 2 }];
async function hall(name, q, pp, mood) {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; const M = await import('../src/map/mappane.js'), T = await import('../src/table/traps.js');
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(20, 9)), label: name, ...(mood ? { mood } : {}) }); g = { ...g, cards: { a: { seat: true, bot: true, card: { cid: 'a', name: 'Ann', cls: 'Fighter', level: 3, pp, hp: { cur: 20, max: 20 }, speed: 30, conds: [] } } } }; g = red(red(g, 'g/place', { key: 'c:a', x: 1, y: 4 }), 'g/enc', {});
  const pd = { bag: { characters: [], init: { round: 1, turn: 0, rows: [] } }, save() {}, monsterPool: () => POOL }, t = { meta: { roomId: name }, view: () => ({ game: g, me: 'dm', host: 'dm', players: [] }), submit: (k, d) => { const n = red(g, k, d); if (n === g) return false; g = n; return true; } };
  M.putRawLocal(t, JSON.stringify({ enc: encode(makeMap(20, 9)), unrevealed: [], secret: [], label: name, traps: [q] })); const w = { t, M, T, pd, g: () => g, set: n => { g = n; }, tick: (rng = () => .5) => T.tickTraps(t, g, pd, rng), left: () => M.trapsOf(t).length, said: () => lineText(g.events.at(-1), () => 'Ann') };
  w.walk = (...xs) => { const p = g.pos['c:a']; g = { ...g, pos: { ...g.pos, 'c:a': { ...p, x: xs.at(-1) } }, walks: [...(g.walks || []), { n: ++seq, key: 'c:a', path: [[p.x, 4], ...xs.map(x => [x, 4])], spd: 30 }] }; }; expect(w.tick()).toBe(false); return w;
}
test('@quick who has sharp eyes sees it from 10 ft, or at the last step; then it is a thing in the place, and walking over it does nothing', async () => {
  const w = await hall('keen', trap(), 14); w.walk(2, 3, 4, 5); expect(w.tick()).toBe(false); w.walk(6); expect(w.tick()).toBe(true); expect(w.said()).toBe('Ann spots a trip wire. Everybody steps around it'); expect(w.g().feats).toMatchObject([{ id: 'trap1', x: 8, y: 4, name: 'a trip wire' }]); expect(w.left()).toBe(0); expect(w.M.loadLocal(w.t).feats).toHaveLength(1);
  w.walk(7, 8, 9); expect(w.tick()).toBe(false); expect(w.g().enc.phase).toBe('free'); const far = await hall('last step', trap(), 14); far.walk(2, 3, 4, 5, 6, 7, 8, 9, 10, 11); expect(far.tick()).toBe(true); expect(far.said()).toContain('spots a trip wire'); expect(Object.keys(far.g().pos)).toEqual(['c:a']);
  const two = async x => { const p = await hall('friend' + x, trap(), 10); p.set({ ...p.g(), cards: { ...p.g().cards, b: { seat: true, bot: true, card: { ...p.g().cards.a.card, cid: 'b', name: 'Bo', pp: 15 } } }, pos: { ...p.g().pos, 'c:b': { ...p.g().pos['c:a'], x, y: 5 } } }); p.walk(7, 8, 9); p.tick(); return JSON.stringify(p.g().events); }; expect(await two(4)).toContain('spots a trip wire'); expect(await two(2)).toContain('walks into a trip wire');   // a friend close by calls out
});
test('@quick who has not walks into it: the bell rings, its monsters come into view some way off, once; the trap is known then', async () => {
  const w = await hall('dull', trap(), 10), rec = JSON.stringify(w.g()); expect(rec).not.toMatch(/trip wire|trap1|Goblin/); w.walk(2, 3, 4, 5, 6, 7); expect(w.tick()).toBe(false); w.walk(8, 9); expect(w.tick()).toBe(true); expect(JSON.stringify(w.g().events)).toContain('walks into a trip wire, and a bell rings. Somebody has heard it');
  const foes = Object.entries(w.g().pos).filter(([k]) => k[0] === 'm'); expect(foes.map(([k]) => k).sort()).toEqual(['m:Goblin 1', 'm:Goblin 2']); for (const [, p] of foes) expect(Math.abs(p.x - 9)).toBeGreaterThanOrEqual(3); expect(w.pd.bag.init.rows.map(r => r.name)).toEqual(['Goblin 1', 'Goblin 2']); expect(w.g().enc.phase).toBe('rolling'); expect(w.g().feats[0].told).toBe(TRAPS.wire.done); expect(w.left()).toBe(0); w.walk(8); expect(w.tick()).toBe(false);
  const red0 = w.g(); expect(red(red0, 'g/trap', { act: 'sprung', kind: 'wire', key: 'c:a' }, 'p')).toBe(red0); expect(red(red0, 'g/trap', { act: 'sprung', kind: 'constructor', key: 'c:a' })).toBe(red0);
  const none = await hall('empty', trap({ foes: ['Nobody'] }), 10); none.walk(7, 8); expect(none.tick()).toBe(true); expect(JSON.stringify(none.g().events)).toContain('Nobody comes'); expect(none.g().enc.phase).toBe('free');
  const off = await hall('off', trap(), 10); off.t.submit('g/allowset', { traps: 'off' }); off.walk(7, 8); expect(off.tick()).toBe(false);
});
test('@quick in the dark one sees less; a search nearby finds it; they come only from where the party can see', async () => {
  const { resolveDoors } = await import('../src/map/mappane.js'); let w = await hall('dark', trap(), 16, { far: 'here', time: 'noon', sky: 'clear', dark: true }); w.walk(2, 3, 4, 5, 6); const blind = w.g().map.mood && w.g().map.mood.dark; expect(blind).toBe(true); expect(w.tick()).toBe(false);
  w = await hall('search', trap(), 10); w.walk(6); expect(w.tick()).toBe(false); expect(w.t.submit('g/dreq', { key: 'c:a', act: 'search', x: 6, y: 4 })).toBe(true); resolveDoors(w.t, w.g(), () => .99); expect(w.tick()).toBe(true); expect(w.said()).toContain('spots a trip wire');
  const g = w.g(), cells = g.map.cells.map((c, i) => i % 20 > 12 ? 'u' : c); for (let i = 0; i < 20; i++) expect(comesFrom({ ...g, map: { ...g.map, cells } }, 'c:a', mulberry32(i + 1)).x).toBeLessThanOrEqual(12);
});
test('in play: a hero who sees nothing rings the bell, the monsters stand there and the fight begins', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=7' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async q => { const M = await import('/src/map/mappane.js'), { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); localStorage.setItem('md.table.automon', '0'); M.setSight(true); for (const c of Object.values(t.view().game.cards)) t.submit('g/autoplay', { cid: c.card.cid, on: false }); M.loadMapRecord(t, { enc: encode(makeMap(16, 12)), name: 'Bells', unrevealed: [], secret: [], entries: [{ x: 1, y: 4, name: 'In' }] }); M.hideInScene(t, { traps: [q] }); t.emit('state'); }, trap({ x: 5, dc: 30 }));
  await until(page, () => (window.__pdTable.view().game.map || {}).label === 'Bells'); const key = await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: k, x: 2, y: 4 }); t.submit('g/enc', {}); return k; }); await page.waitForTimeout(600);
  expect(await page.evaluate(() => { const { allow: _a, ...g } = window.__pdTable.view().game; return JSON.stringify(g); })).not.toMatch(/trap|Goblin|trip wire/); await page.evaluate(k => { const t = window.__pdTable; t.submit('g/queue', { key: k, path: [3, 4, 5, 6].map(x => ({ x, y: 4 })) }); const q = t.view().game.enc.queue[0]; if (q) t.submit('g/qgo', { id: q.id }); }, key);
  await until(page, () => { const g = window.__pdTable.view().game; return !!g.pos['m:Goblin 1'] && !!g.pos['m:Goblin 2'] && g.enc.phase === 'rolling'; }); expect(await page.evaluate(() => window.__pdTable.view().game.feats.map(f => f.name))).toEqual(['a trip wire']); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/trap-390.png` });
});
