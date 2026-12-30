// MD-146 (owner, 2026-12-28): two hurt fighters behind a shut door and a monster that could not get to them: 28 rounds of nothing. And a newcomer shot arrows through walls nobody had seen yet.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { whyNot } from '../src/table/range.js';
import { plan, doorWay, opensDoors } from '../src/table/bots.js';
import { monsterInfo } from '../src/hooks.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { standoff } from '../src/table/standoff.js';

const bow = { key: 'b', label: 'Shortbow', reach: 5, ranged: true, range: 80 }, claw = { key: 'm0', label: 'Claw', reach: 5, bonus: 3 };
/** Two rooms, a wall between them at x 6 with a door of kind `k` at y 3. */
const rooms = (k, wall = 's') => ({ w: 14, h: 7, cells: Array.from({ length: 98 }, (_, i) => i % 14 === 6 ? (Math.floor(i / 14) === 3 ? k : wall) : 'o') });
const g0 = (k, x = 5) => ({ map: rooms(k), mode: { diag: '555', move: 'turn' }, pos: { 'm:Ooze': { x, y: 3, sz: 1 }, 'c:a': { x: 12, y: 3, sz: 1 } }, enc: { down: {}, acts: {} } });
const ooze = { key: 'm:Ooze', hp: 20, maxHp: 20, speed: 20, role: 'melee', doors: true, attacks: [claw] };

test('@quick MD-146: nobody shoots through a wall, seen or not; an unseen target square is no wall', () => {
  const a = { x: 3, y: 1, sz: 1 }, b = { x: 9, y: 1, sz: 1 };
  expect(whyNot(rooms('D'), a, b, bow)).toMatch(/wall/); expect(whyNot(rooms('D', 'u'), a, b, bow)).toMatch(/wall/);
  expect(whyNot(rooms('O'), { x: 3, y: 3 }, { x: 9, y: 3 }, bow)).toBeNull();
  const m = rooms('O'); m.cells[3 * 14 + 9] = 'u'; expect(whyNot(m, { x: 3, y: 3 }, { x: 9, y: 3 }, bow)).toBeNull();
});
test('@quick MD-146: a shot needs a straight line: what is allowed never crosses a wall anywhere between the two squares', () => {
  let seed = 7, open = 0; const R = () => (seed = seed * 48271 % 2147483647) / 2147483647, pts = p => [.02, .1, .3, .5, .7, .9, .98].flatMap(i => [.02, .1, .3, .5, .7, .9, .98].map(j => [p.x + i, p.y + j]));
  for (let n = 0; n < 120; n++) {
    const m = { w: 14, h: 14, cells: Array.from({ length: 196 }, () => R() < .25 ? 's' : 'o') }, wall = (x, y) => m.cells[y * 14 + x] === 's';
    for (let j = 0; j < 12; j++) {
      const a = { x: R() * 14 | 0, y: R() * 14 | 0 }, b = { x: R() * 14 | 0, y: R() * 14 | 0 }; if (wall(a.x, a.y) || wall(b.x, b.y) || whyNot(m, a, b, bow)) continue; open++;
      expect(pts(a).some(([px, py]) => pts(b).some(([qx, qy]) => { for (let i = 0; i <= 200; i++) if (wall(Math.floor(px + (qx - px) * i / 200), Math.floor(py + (qy - py) * i / 200))) return false; return true; })), JSON.stringify([a, b])).toBe(true);
    }
  }
  expect(open).toBeGreaterThan(100);
});
test('@quick MD-146: whoever can get at nobody walks to the shut door and opens it; a locked one holds', () => {
  expect(plan(g0('D', 3), ooze)).toEqual([{ t: 'move', path: [{ x: 4, y: 3 }, { x: 5, y: 3 }] }, { t: 'door', x: 6, y: 3 }, { t: 'on', x: 6, y: 3 }, { t: 'endturn' }].map(s => s.path ? { ...s, path: s.path.map(c => expect.objectContaining(c)) } : s));
  expect(plan(g0('D'), ooze).map(s => s.t)).toEqual(['door', 'on', 'endturn']);
  expect(plan(g0('L'), ooze).some(s => s.t === 'door')).toBe(false); expect(doorWay(g0('L'), 'm:Ooze', ['c:a'], 20, '555')).toBeNull();
  const h = { key: 'c:a', hp: 20, maxHp: 20, speed: 30, role: 'ranged', attacks: [bow] }; expect(plan({ ...g0('D'), pos: { 'c:a': { x: 5, y: 3, sz: 1 }, 'm:Ooze': { x: 12, y: 3, sz: 1 } } }, h).map(s => s.t)).toEqual(['door', 'on', 'endturn']);
});
test('@quick MD-146: oozes, beasts and the mindless leave doors shut', () => {
  const by = n => opensDoors(monsterInfo(PACK_SRD51.monsters.find(m => m.name === n))); for (const n of ['Goblin', 'Ogre', 'Skeleton', 'Minotaur', 'Steam Mephit']) expect(by(n), n).toBe(true);
  for (const n of ['Gray Ooze', 'Wolf', 'Zombie', 'Hell Hound', 'Owlbear', 'Shrieker', 'Animated Armor']) expect(by(n), n).toBe(false);
  expect(plan(g0('D'), { ...ooze, doors: false }).some(s => s.t === 'door')).toBe(false);
});
function fight(k = 'L') {
  let n = 0, g = { ...game.init(), dm: 'dm' }; const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (op, d = {}, a = 'dm') => { const o = g; g = game.reduce(g, { k: op, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return g !== o; } };
  t.submit('g/map', { enc: encode(rooms(k)), label: 'T' }); g = { ...g, cards: { p1: { bot: true, seat: true, card: { cid: 'a', name: 'Vex', ac: 12, hp: { cur: 1, max: 9 }, conds: [] } } } };
  t.submit('g/place', { key: 'c:a', x: 12, y: 3 }); t.submit('g/place', { key: 'm:Ooze', x: 5, y: 3 });
  g = { ...g, enc: { ...g.enc, phase: 'combat', queue: [], order: ['m:Ooze', 'c:a'], init: { 'm:Ooze': 15, 'c:a': 5 }, turn: 0, round: 1, acts: {}, down: {} } };
  return { t, g: () => g };
}
test('@quick MD-146: a monster may ask for a door only on its own turn and only by the DM\'s device', () => {
  const T = fight('D'), d = { key: 'm:Ooze', act: 'open', x: 6, y: 3 }; expect(T.t.submit('g/dreq', d, 'p1')).toBe(false); expect(T.t.submit('g/dreq', { ...d, act: 'search' })).toBe(false);
  expect(T.t.submit('g/dreq', d)).toBe(true); expect(T.g().dreq).toHaveLength(1); T.t.submit('g/dres', { id: T.g().dreq[0].id, msg: 'Ooze gets the door open.' }); T.t.submit('g/endturn', {}); expect(T.t.submit('g/dreq', d)).toBe(false);
});
test('@quick MD-146: four rounds of nothing, or eight of walking, are a standoff; somebody who joins does not start the count again, a blow does', () => {
  const at = (r, ...ks) => ({ enc: { phase: 'combat', n: 1, round: r }, events: ks.map((k, i) => ({ k, id: k + i + ':' + r })) }), run = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((m, g) => standoff(m, g), null).due;
  expect(run(5, r => at(r, 'talk'))).toBe(true); expect(run(8, r => at(r, 'move'))).toBe(false); expect(run(9, r => at(r, 'move'))).toBe(true); expect(run(9, r => at(r, r === 5 ? 'join' : 'move'))).toBe(true); expect(run(9, r => at(r, 'move', r === 5 ? 'miss' : 'move'))).toBe(false);
});
// MD-205: hurt as they are, with nobody to heal them, they may vote to run before the ooze gives up: either way it ends
for (const [foe, words] of [['Goblin 3', /gets the door open/], ['Gray Ooze 3', /has had enough|got away/]]) test(`MD-146: in the running game a shut door between the hurt and a ${foe.slice(0, -2)} is no stalemate`, async ({ page, app }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(String(e))); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async enc => { const { loadMapRecord } = await import('/src/map/mappane.js'); localStorage.setItem('md.table.los', '0'); loadMapRecord(window.__pdTable, { enc, name: 'Cellar', entries: [{ x: 13, y: 0 }] }); }, encode(rooms(foe[1] === 'r' ? 'L' : 'D'))); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(async foe => { const { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; pd.bag.init = { rows: [{ name: foe, ac: 8, hp: { cur: 22, max: 22 } }] };
    for (const [id, name, y] of [['e', 'Emen', 5], ['p', 'Pip', 1]]) { pd.bag.characters.push({ ...newCharacter(name, '5e'), id, class: 'Fighter', species: 'Human', level: 2, hp: { cur: 1, max: 23 }, items: [] }); t.submit('g/seat', { bot: true, card: { cid: id, name, cls: 'Fighter', level: 2, hp: { cur: 1, max: 23 }, ac: 14, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, x: 11, y }); }
    t.submit('g/place', { key: 'm:' + foe, x: 4, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:' + foe, total: 20 }, { key: 'c:e', total: 10 }, { key: 'c:p', total: 5 }] }); }, foe);
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.events || []).map(e => `${e.a || ''} ${e.w || ''} ${e.x || ''}`).join('|') + (window.__pdTable.view().game.elog || []).join('|')), { timeout: 80000 }).toMatch(words); expect(errors).toEqual([]);
});
test('MD-146: the turn of a foe nobody sees passes at once and without its name', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async enc => { const { loadMapRecord } = await import('/src/map/mappane.js'); localStorage.setItem('md.table.los', '0'); loadMapRecord(window.__pdTable, { enc, name: 'Cellar' }); }, encode(rooms('L'))); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const out = await page.evaluate(async () => { const { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd, wait = ms => new Promise(r => setTimeout(r, ms)); pd.bag.init = { rows: ['Goblin 1', 'Goblin 2'].map(name => ({ name, ac: 30, hp: { cur: 22, max: 22 } })) };
    pd.bag.characters.push({ ...newCharacter('Pip', '5e'), id: 'p', class: 'Fighter', species: 'Human', level: 2, hp: { cur: 20, max: 23 }, items: [] }); t.submit('g/seat', { bot: false, card: { cid: 'p', name: 'Pip', cls: 'Fighter', level: 2, hp: { cur: 20, max: 23 }, ac: 14, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:p', x: 11, y: 1 });
    t.submit('g/place', { key: 'm:Goblin 1', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin 2', x: 1, y: 5 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:p', total: 20 }, { key: 'm:Goblin 1', total: 10 }, { key: 'm:Goblin 2', total: 5 }] });
    t.submit('g/veil', { key: 'm:Goblin 1', go: true }); const lost = !!(t.view().game.enc.lost || {})['m:Goblin 1'], seen = []; const look = new MutationObserver(() => { const b = document.querySelector('.hturn b'); if (b) seen.push(b.textContent); }); look.observe(document.body, { subtree: true, childList: true, characterData: true });
    const t0 = performance.now(); t.submit('g/endturn', {}); while (t.view().game.enc.order[t.view().game.enc.turn] === 'm:Goblin 1' && performance.now() - t0 < 5000) await wait(10); return { lost, ms: performance.now() - t0, seen }; });
  expect(out.lost).toBe(true); expect(out.ms).toBeLessThan(1200); expect(out.seen.join()).not.toContain('Goblin 1');
});
