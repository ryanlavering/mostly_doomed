// MD-170 (owner, 2026-12-29): hard rooms: far more enemies, super loot, and the party votes whether to run at once.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { layScene, TOUGH } from '../src/map/scene.js';
import { sampleMap, SAMPLES } from '../src/map/samples.js';
import * as S from '../src/map/scenetables.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { mulberry32 } from '../src/rand.js';
import { crNum } from '../src/map/scene.js';
import { hardDue, hardShare, HARD_LEAST, HARD_MOST } from '../src/table/hard.js';
import { voteOpen } from '../src/table/flight.js';
import { standChance } from '../src/table/fleebot.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 7, cells: Array.from({ length: 168 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries('abcd'.split('').map(c => ['s' + c, { seat: true, bot: true, card: { cid: c, name: c.toUpperCase(), cls: 'Fighter', level: 1, hp: { cur: 10, max: 10 }, ac: 12, speed: 30, conds: [] } }])) };
  'abcd'.split('').forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c, x: 5 + i, y: 3 }); }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 14, y: 3 });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...'abcd'].map((c, i) => ({ key: 'c:' + c, total: 30 - i })).concat([{ key: 'm:Orc 1', total: 5 }]) });
}
const down = (g, ...l) => l.reduce((x, c) => red(x, 'g/down', { key: 'c:' + c }), g), way = g => red(g, 'g/flightway', { x: 1, y: 3, dir: 'w' }), all = (g, v) => red(g, 'g/flightvote', { v, keys: ['c:a', 'c:b', 'c:c', 'c:d'] });

test('@quick a hard room comes after three fights, one in eight, three fights apart, and the house rule turns it off', () => {
  const at = (combats, o = {}) => ({ combats, ...o }), yes = () => 0; let drawn = 0;
  expect(hardDue(at(2), null, () => { drawn++; return 0; })).toBe(false); expect(drawn).toBe(0);
  expect(hardDue(at(3), null, yes)).toBe(true); expect(hardDue(at(3), null, () => .2)).toBe(false); expect(hardDue(at(5), 3, yes)).toBe(false); expect(hardDue(at(6), 3, yes)).toBe(true); expect(hardDue(at(9, { allow: { hard: 'off' } }), null, yes)).toBe(false);
  expect(Object.values(TOUGH).map(hardShare)).toEqual([1, 2, 3, 3.5, 4.5]);
});
test('@quick a hard room holds more of them, whatever goes on there', () => {
  const map = sampleMap(SAMPLES[0]), start = { x: SAMPLES[0].start[0], y: SAMPLES[0].start[1] }, l = [3, 3, 3, 3], near = S.poolFor(pool, 'cave', m => crNum(m.cr) <= 4);
  for (const t of S.TROUBLES.filter(x => x.id !== 'welcome')) {
    let some = 0, many = 0; for (let i = 1; i <= 12; i++) {
      some += layScene(map, start, near, l, mulberry32(i), t.id, { taken: [start], tough: TOUGH.hard }).picks.length;
      const h = layScene(map, start, near, l, mulberry32(i), t.id, { taken: [start], tough: hardShare(TOUGH.hard), least: HARD_LEAST, most: HARD_MOST }); many += h.picks.length; expect(h.picks.length, t.id).toBeGreaterThanOrEqual(4); expect(h.picks.length, t.id).toBeLessThanOrEqual(HARD_MOST); expect(h.spots.filter(Boolean).length, t.id).toBeGreaterThanOrEqual(4);
    }
    expect(many, t.id).toBeGreaterThan(some * 1.3);
  }
});
test('@quick the vote opens with nobody down, once; only the DM opens it; half down later is a new question', () => {
  const g0 = fight(); expect(red(g0, 'g/overwhelm', {}, 'ann')).toBe(g0); expect(red({ ...g0, enc: null }, 'g/overwhelm', {}).flight).toBe(null);
  const off = red(g0, 'g/allowset', { hard: 'off' }); expect(red(off, 'g/overwhelm', {})).toBe(off);
  const g = red(g0, 'g/overwhelm', {}); expect(voteOpen(g)).toBe(true); expect(g.flight).toMatchObject({ st: 'ask', big: true, downs: 0 }); expect(red(g, 'g/overwhelm', {})).toBe(g); const w = way(g); expect(voteOpen(w), 'the next op does not drop it').toBe(true);
  expect(all(w, 'flee').flight).toMatchObject({ st: 'flee', at: { x: 1, y: 3 } }); const stay = all(w, 'stand'); expect(stay.flight.st).toBe('stand'); expect(red(stay, 'g/overwhelm', {})).toBe(stay);
  const half = down(stay, 'c', 'd'); expect(half.flight).toMatchObject({ st: 'ask', downs: 2 }); expect(half.flight.big).toBeUndefined();
  const shut = red(g, 'g/flightway', { none: true }); expect(shut.flight.st).toBe('stand'); expect(JSON.stringify(shut.elog)).toContain('far more enemies than usual, and there is no way out');
  expect(voteOpen(red(red(g0, 'g/allowset', { flee: 'off' }), 'g/overwhelm', {}))).toBe(true);
  expect(standChance(g, 'c:a', 0, 1)).toBeLessThan(standChance(g0, 'c:a', 0, 1));
});

const pool = PACK_SRD51.monsters;
async function hall(page, app, w, mode, many = 3) {
  await page.setViewportSize({ width: w, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < many; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(m => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, m), mode);
}
test('a hard room is laid out: two prizes, many hidden monsters, not a word to the players; an ordinary scene after it forgets it', async ({ app, page }) => {
  test.setTimeout(90000); await hall(page, app, 390, 'manual');
  const r = await page.evaluate(async () => {
    const E = await import('/src/table/encpane.js'), T = await import('/src/map/scenetables.js'), M = await import('/src/map/mappane.js'), P = await import('/src/table/scenepane.js'), { mulberry32 } = await import('/src/rand.js'), t = window.__pdTable, key = 'md.table.hard.' + t.meta.roomId, wait = ms => new Promise(f => setTimeout(f, ms));
    const row = (id, x) => 1 + T.tableOf(id).list.findIndex(p => p.id === x), scene = { ...T.rollAll(), size: 5, layout: 4, place: row('place', 'crypt'), trouble: row('trouble', 'guards'), prize: row('prize', 'coins') };
    P.beginScene(t, t.view().game, scene, mulberry32(3)); for (let i = 0; i < 60 && !t.view().game.enc; i++) await wait(200); t.submit('g/enc', { end: true }); const from = t.ops.size, read = () => JSON.parse(localStorage.getItem(key) || '{}');
    let note = '', got = null; for (let i = 1; i < 200 && !got; i++) { note = E.populate(t, { ...t.view().game, combats: 4 }, window.__pd, mulberry32(i), scene); if (read().map) got = i; }
    const m = M.loadLocal(t), out = { got, note, kept: read(), label: t.view().game.map.label, monsters: Object.keys(m.staged).filter(k => k[0] === 'm').length, loot: m.loot.filter(l => l.kind === 'loot' && l.id !== 'key').map(l => [l.id, m.chests[l.id].holds, l.label]), sent: JSON.stringify([...t.ops.values()].slice(from).map(o => o.d)) };
    E.populate(t, { ...t.view().game, combats: 4 }, window.__pd, mulberry32(1), scene); const m2 = M.loadLocal(t); return { ...out, after: read(), loot2: m2.loot.map(l => l.id).filter(i => i.startsWith('reward')) };
  });
  expect(r.got).toBeTruthy(); expect(r.note).toContain('This is a hard room'); expect(r.kept).toEqual({ last: 4, map: r.label }); expect(r.monsters).toBeGreaterThanOrEqual(4); expect(r.loot.map(l => l[0])).toEqual(['reward', 'reward2']); expect(r.loot[1][1]).not.toContain('pouch'); expect(r.loot.map(l => l[2])).toEqual(['a chest', 'a chest']); expect(r.sent).not.toMatch(/hard room|overwhelm|reward2/); expect(r.after).toEqual({ last: 4 }); expect(r.loot2).toEqual(['reward']);
});
for (const w of [390, 320]) test(`Full auto: Overwhelmed? is asked as the fight there begins, and a tie is for whoever watches, with the clock (${w} px)`, async ({ app, page }) => {
  test.setTimeout(120000); await hall(page, app, w, 'auto', 4);
  await page.evaluate(async () => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable; { const seen = []; window.__pd.nerve = id => { if (!seen.includes(id)) seen.push(id); return seen.indexOf(id) % 2 ? -50 : 50; }; } Math.random = () => .4;
    loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(144).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 2, name: 'In' }, { x: 22, y: 2, name: 'Out' }] }); t.emit('state'); });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.hard.' + t.meta.roomId, JSON.stringify({ last: 0, map: t.view().game.map.label }));
    pd.bag.init = { round: 1, turn: 0, rows: [1, 2].map(i => ({ name: 'Goblin ' + i, hp: { cur: 60, max: 60 }, ac: 15, total: 1 })) }; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 5 + i, y: 2 })); [1, 2].forEach(i => t.submit('g/place', { key: 'm:Goblin ' + i, x: 15, y: 1 + i })); t.submit('g/enc', {}); });
  const card = page.locator('#tabledrawer [data-question] [data-flight]'); await expect(card).toContainText('Overwhelmed? There are far more enemies here than usual.', { timeout: 15000 }); await expect(card.locator('[data-tie]')).toHaveText(/^Moving on in \d+: $/, { timeout: 20000 }); expect(await page.evaluate(() => Object.entries(window.__pdTable.view().game.pos).filter(([k]) => k[0] === 'c').map(([, p]) => p.x).sort()), 'nobody moves before the vote').toEqual([5, 6, 7, 8]);
  for (const b of await card.getByRole('button').all()) await expect.poll(async () => { const r = await b.boundingBox(); return !!r && r.height >= 44 && r.x >= 0 && r.x + r.width <= w; }).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `test-results/shots/hard-${w}.png` });
  await card.getByRole('button', { name: 'Run' }).click(); await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.flight || {}).st)).toMatch(/flee|gone/); expect(await page.evaluate(() => JSON.parse(localStorage.getItem('md.table.hard.' + window.__pdTable.meta.roomId)))).toEqual({ last: 0 });
});
