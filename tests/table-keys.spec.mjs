// MD-237 (owner, 2026-12-31): "Do we have locks, keys and lock picking anywhere in our mechanics? I'd like that. Keys would go to doors within some XYZ taxi radius, based on key level. Lock level maps to its skill DC."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { keyWords, keyLevel, keyNote, keyFor, keyRoll, lockLevel, levelOfDc, steps, REACH, LOCK_DCS } from '../src/table/keys.js';
import { parseLoot } from '../src/table/loot.js';
import { legalActions } from '../src/table/palette.js';
import { pubOf } from '../src/table/snapshot.js';
import { mulberry32 } from '../src/rand.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const enc = () => { const m = makeMap(10, 5, 'o'); for (let y = 0; y < 5; y++) m.cells[y * 10 + 5] = 's'; m.cells[2 * 10 + 5] = 'L'; return encode(m); };
const be = (g, i, at) => red(g, 'g/world', { w: 'w1', here: 'p' + i, place: { id: 'p' + i, place: 'crypt', name: 'P' + i, at, enc: enc(), ways: [] } });
function room() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: enc(), label: 'P1' });
  g = { ...g, cards: { a: { card: { cid: 'a', name: 'Ann', cls: 'Rogue', level: 3, hp: { cur: 20, max: 20 }, speed: 30, conds: [] } } } }; return be(red(g, 'g/place', { key: 'c:a', x: 4, y: 2 }), 1, [0, 0, 0]);
}
const find = (g, lv) => { const l = red(g, 'g/loot', { id: 'key' + lv, x: 4, y: 3, kind: 'loot', label: keyWords(lv) }); return red(l, 'g/take', { id: 'key' + lv, key: 'c:a' }, 'a'); };
test('@quick a key found opens doors as many steps away as its level says, floors counted, and no others', () => {
  for (let lv = 1; lv <= 5; lv++) {
    expect(keyLevel(keyWords(lv))).toBe(lv); const g = find(room(), lv); expect(g.keys).toHaveLength(1); expect(g.keys[0]).toMatchObject({ lv, at: [0, 0, 0], by: 'c:a' }); expect(keyFor(g).lv).toBe(lv); let i = 2;
    for (const at of [[1, 0, 0], [0, 1, -1], [2, 1, -1], [-1, 0, 1], [3, -1, 0], [4, -2, -2], [5, 3, -1]]) expect(!!keyFor(be(g, i++, at)), `${lv} ${at}`).toBe(steps(at, [0, 0, 0]) <= REACH[lv - 1]);
  }
  const g = find(find(room(), 4), 1); expect(keyFor(g).lv).toBe(1); expect(keyFor(be(g, 2, [1, 0, 0])).lv).toBe(4); expect(keyFor({ ...g, allow: { ...g.allow, keys: 'off' } })).toBeNull();
  for (const no of ['a jeweled cup worth 40 gp', 'a keyboard', 'a silver cup', 'a dagger', '']) expect(keyLevel(no)).toBe(0); expect(keyLevel('an iron key'), 'off a body').toBe(1);
  expect(parseLoot(keyWords(3))).toEqual({ item: { name: 'Silver key (level 3)', type: 'generic', uses: null, notes: keyNote(3) } }); expect(keyNote(3)).toContain('one locked door up to 2 places');
});
test('@quick MD-301: a key opens one door and is used up: off the ring, and out of the bag of whoever carries it; only the DM can say so', () => {
  let g = find(find(room(), 1), 1), ask = red(g, 'g/dreq', { key: 'c:a', act: 'unlock', x: 5, y: 2 }, 'a'); const k = keyFor(g); expect(g.keys).toHaveLength(2); expect(keyFor(g, [k.id]).id).not.toBe(k.id); expect(keyFor(g, g.keys.map(x => x.id))).toBeNull();
  expect(red(ask, 'g/dres', { id: ask.dreq[0].id, msg: 'x', used: k.id }, 'a')).toBe(ask); const n = red(ask, 'g/dres', { id: ask.dreq[0].id, msg: 'Ann opens the locked door with the iron key. It is used up.', used: k.id });
  expect(n.keys.map(x => x.id)).toEqual(g.keys.filter(x => x !== k).map(x => x.id)); expect(n.fx.at(-1)).toMatchObject({ key: 'c:a', kind: 'item', gone: true, label: keyWords(1) }); expect(n.dreq).toHaveLength(0);
});
test('@quick the ring is in a snapshot, comes back with it, and a new game empties it', () => {
  const g = find(room(), 2), p = pubOf(g); expect(p.keys).toEqual(g.keys); expect(pubOf(room()).keys).toBeUndefined(); expect(red(g, 'g/world', { clear: true }).keys).toBeUndefined();
  const more = find(g, 3), back = red(more, 'g/restore', { pub: p, label: 'x' }); expect(back).not.toBe(more); expect(back.keys).toEqual(g.keys);
});
test('@quick with a key the door is no action and no roll, on one\'s own turn; without one it is', () => {
  const door = g => legalActions(g, 'c:a', { bag: { characters: [] }, attacksOf: () => [] }).find(a => a.id === 'door:5,2'), fight = g => ({ ...g, enc: { ...red(g, 'g/enc', {}).enc, phase: 'combat', round: 1, turn: 0, order: ['c:a', 'm:Rat'], acts: { 'c:a': { action: true, bonus: false } } }, pos: { ...g.pos, 'm:Rat': { x: 0, y: 0, sz: 1 } } });
  const a = fight(room()), b = fight(find(room(), 1)), ask = g => red(g, 'g/dreq', { key: 'c:a', act: 'unlock', x: 5, y: 2 }, 'a'); expect(door(a).label).toContain('Try the lock'); expect(door(a).why).toBeTruthy(); expect(door(b).label).toContain('Use the iron key'); expect(door(b).why).toBe('');
  expect(ask(a)).toBe(a); expect(ask(b).dreq).toHaveLength(1); const other = { ...b, enc: { ...b.enc, turn: 1 } }; expect(ask(other)).toBe(other);
  const fresh = { ...b, enc: { ...b.enc, acts: {} } }; expect((ask(fresh).enc.acts['c:a'] || {}).action || false).toBe(false);
});
test('@quick locks go with the party\'s level; a key turns up in half the places with a lock, and elsewhere only one that reaches further', () => {
  const rng = mulberry32(4), many = f => Array.from({ length: 2000 }, f), mean = l => l.reduce((a, b) => a + b, 0) / l.length, at = lv => many(() => lockLevel([lv], rng));
  expect(LOCK_DCS.map(levelOfDc)).toEqual([1, 2, 3, 4, 5]); expect([5, 12, 13, 30].map(levelOfDc)).toEqual([1, 1, 2, 5]); for (const lv of [1, 9, 20]) expect(at(lv).every(l => l >= 1 && l <= 5)).toBe(true); expect(mean(at(1))).toBeLessThan(2.1); expect(mean(at(17))).toBeGreaterThan(4);
  const here = many(() => keyRoll(true, rng)), none = many(() => keyRoll(false, rng)); expect(mean(here.map(k => +!!k))).toBeCloseTo(.5, 1); expect(mean(none.map(k => +!!k))).toBeCloseTo(.12, 1); expect(none.includes(1)).toBe(false); expect(new Set(here).size).toBe(6);
});

test('Full auto: they pick up the key and open the locked door with it, without a roll', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { loadMapRecord, hideInScene, setSight } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; setSight(true); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto');
    const w = 14, h = 7, cells = Array.from({ length: w * h }, (_, i) => { const x = i % w, y = Math.floor(i / w); return y === 0 || y === h - 1 || x === 0 || x === w - 1 || x === 8 ? 's' : 'o'; }); cells[3 * w + 8] = 'L';
    loadMapRecord(t, { enc: encode({ w, h, cells }), unrevealed: cells.map((_, i) => i % w + ',' + Math.floor(i / w)).filter(s => +s.split(',')[0] > 8), secret: [], name: 'Hall', lockDcs: { '8,3': 30 }, entries: [{ x: 1, y: 3, name: 'In' }] });
    hideInScene(t, { loot: [{ id: 'key', x: 5, y: 2, kind: 'loot', label: 'an iron key (level 1)' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map); await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 2 + i })); t.submit('g/enc', {}); });
  await page.waitForFunction(() => window.__pdTable.view().game.map.cells[3 * 14 + 8] === 'O', null, { timeout: 45000 });
  const bags = () => page.evaluate(() => JSON.stringify(window.__pd.bag.characters.map(c => c.items))), log = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.events)); expect(log).toContain('opens the locked door with the iron key. It is used up.'); expect(log).not.toContain('fails to pick');
  await expect.poll(bags).not.toContain('Iron key'); expect(await page.evaluate(() => (window.__pdTable.view().game.keys || []).length)).toBe(0);   // MD-301
});
