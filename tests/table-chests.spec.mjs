// MD-175 (owner, 2026-12-29): "Chests for treasure that occasionally activate as a mimic when interacted with would be great."
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { lineParts } from '../src/table/events.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { boxed, bearable, chestPart, A_CHEST } from '../src/map/chests.js';
import { mulberry32 } from '../src/rand.js';
import * as five from '../src/rulesets/5e/threat.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function room() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 12, h: 7, cells: Array.from({ length: 84 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { ann: { card: { cid: 'a', name: 'Ann', cls: 'Fighter', level: 3, hp: { cur: 20, max: 20 }, ac: 12, speed: 30, conds: [] } } } };
  return red(red(g, 'g/place', { key: 'c:a', x: 4, y: 3 }), 'g/loot', { id: 'reward', x: 5, y: 3, kind: 'loot', label: A_CHEST, chest: true, holds: 'x', mimic: true });
}
test('@quick a chest is opened by whoever is next to it, and only the DM says what was in it', () => {
  const g = room(); expect(g.loot).toEqual([{ id: 'reward', x: 5, y: 3, kind: 'loot', label: A_CHEST, chest: true }]);
  expect(red(g, 'g/chest', { id: 'reward', label: '40 gp' }), 'nobody opens it').toBe(g); expect(red(g, 'g/take', { id: 'reward', key: 'c:a' }, 'bob')).toBe(g);
  const o = red(g, 'g/take', { id: 'reward', key: 'c:a' }, 'ann'); expect(o.loot[0].opening).toBe('c:a'); expect(o.found).toEqual([]); expect(o.fx).toEqual([]); expect(red(o, 'g/take', { id: 'reward', key: 'c:a' }, 'ann')).toBe(o);
  expect(red(o, 'g/chest', { id: 'reward', label: '40 gp' }, 'ann')).toBe(o);
  const f = red(o, 'g/chest', { id: 'reward', label: 'a pouch of 40 gp' }); expect(f.loot).toEqual([]); expect(f.found[0]).toMatchObject({ id: 'reward', label: 'a pouch of 40 gp', by: 'Ann' }); expect(f.fx[0]).toMatchObject({ key: 'c:a', kind: 'item', label: 'a pouch of 40 gp' }); expect(JSON.stringify(f.events)).toContain('opens a chest: a pouch of 40 gp');
  const m = red(o, 'g/chest', { id: 'reward', mimic: true }); expect([m.loot, m.found, m.fx]).toEqual([[], [], []]); expect(JSON.stringify(m.events)).toContain('a mimic!'); expect(lineParts(m.events.at(-1))[0]).toEqual({ key: 'c:a' });   // MD-242: it said "The DM opens a chest"
  expect(JSON.stringify(red(o, 'g/chest', { id: 'reward' }).events)).toContain('it is empty');
});
test('@quick one chest in ten is a mimic, one at most in a scene, and only where the party can bear it', () => {
  const loot = [{ id: 'reward', kind: 'loot', label: '40 gp', x: 1, y: 1 }, { id: 'reward2', kind: 'loot', label: 'a gem', x: 2, y: 1 }, { id: 'captive', kind: 'npc', label: 'Bo', x: 3, y: 1 }], rng = mulberry32(5); let some = 0;
  for (let i = 0; i < 2000; i++) { const r = boxed(loot, true, rng), k = Object.values(r.chests).filter(c => c.mimic).length; expect(k).toBeLessThanOrEqual(1); some += k; expect(JSON.stringify(r.loot)).not.toMatch(/40 gp|a gem|mimic|treasure/); expect(r.loot[2]).toEqual(loot[2]); }
  expect(some / 2000).toBeGreaterThan(.15); expect(some / 2000).toBeLessThan(.23); expect(Object.values(boxed(loot, false, () => 0).chests).some(c => c.mimic)).toBe(false);
  const M = { name: 'Mimic' }; expect([[1, 1, 1, 1], [2, 2, 2], [2, 2, 2, 2], [3], [4, 4]].map(l => bearable(five, M, 2, l))).toEqual([false, true, true, false, true]); expect(bearable(five, undefined, 2, [5, 5, 5, 5])).toBe(false);
  const p = { chests: { reward: { holds: '40 gp', tid: 'treasure-a', mimic: true, key: 'm:Mimic 1', x: 1, y: 2 } } }; expect(chestPart(p)).toEqual(p); expect(chestPart({ chests: { '<b>': { holds: 'x' }, a: 3 } })).toEqual({});
});

async function hall(page, app) {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.automon', '0'); });
}
const lay = (page, mimic) => page.evaluate(async mimic => { const t = window.__pdTable, mp = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js');
  mp.loadMapRecord(t, { enc: G.encode({ w: 12, h: 8, cells: Array.from({ length: 96 }, (_, i) => i < 12 || i > 83 || i % 12 === 0 || i % 12 === 11 ? 's' : 'o') }), name: 'Vault' }); t.emit('state'); for (let i = 0; i < 50 && !t.view().game.map; i++) await new Promise(r => setTimeout(r, 100));
  const k = Object.values(t.view().game.cards).map(c => 'c:' + c.card.cid); k.forEach((key, i) => t.submit('g/place', { key, x: 3, y: 3 + i })); t.submit('g/enc', {});
  mp.hideInScene(t, { loot: [{ id: 'reward', x: 4, y: 3, kind: 'loot', label: 'a chest', chest: true }], chests: { reward: { holds: 'a pouch of 40 gp', tid: 'treasure-q', ...(mimic ? { mimic: true } : {}) } } }); t.emit('state'); return k; }, mimic);
test('a chest in play: what it holds is nowhere to be read until it is open; then it is on the sheet', async ({ app, page }) => {
  test.setTimeout(60000); await hall(page, app); const [k] = await lay(page, false); await until(page, () => window.__pdTable.view().game.loot.length === 1);
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toMatch(/40 gp|treasure-q/); await page.locator('#tabledrawer canvas[data-map]').first().screenshot({ path: 'test-results/shots/chest.png' });
  await page.evaluate(k => window.__pdTable.submit('g/take', { id: 'reward', key: k }), k); await until(page, () => window.__pdTable.view().game.found.some(f => f.label === 'a pouch of 40 gp')); expect(await page.evaluate(() => window.__pdTable.view().game.loot)).toEqual([]);
});
for (const how of ['opened', 'looked over']) test(`a mimic, ${how}: it stands there, the fight begins, and its treasure lies there once it is dead`, async ({ app, page }) => {
  test.setTimeout(60000); await hall(page, app); const [k] = await lay(page, true); await until(page, () => window.__pdTable.view().game.loot.length === 1); expect(await page.evaluate(() => { const has = (v, at) => v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [.../mimic/i.test(k) ? [at + '.' + k] : [], ...has(x, at + '.' + k)]) : /mimic/i.test(String(v)) ? [at] : []; return has(window.__pdTable.view().game, ''); }), 'only the name of the house rule').toEqual(['.allow.mimic']);
  await page.evaluate(([k, open]) => { const t = window.__pdTable; if (open) { t.submit('g/take', { id: 'reward', key: k }); return; } t.submit('g/exam', { id: 'reward', key: k }); const x = t.view().game.exams[0]; t.submit('g/check', { id: x.id, skill: 'perception', dc: 10 }); t.submit('g/checkres', { id: x.id, total: 15 }); }, [k, how === 'opened']);
  await until(page, () => { const g = window.__pdTable.view().game; return !!g.pos['m:Mimic 1'] && g.enc.phase === 'rolling'; });   // at this table a person says when the fight begins
  await page.evaluate(async () => { const t = window.__pdTable, { rollInitiative } = await import('/src/table/encpane.js'); t.submit('g/init', { rolls: rollInitiative(t.view().game) }); }); await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  const r = await page.evaluate(() => { const g = window.__pdTable.view().game; return { loot: g.loot, exams: g.exams, at: g.pos['m:Mimic 1'], first: g.enc.order[0], row: window.__pd.bag.init.rows.find(x => x.name === 'Mimic 1') }; });
  expect(r.loot).toEqual([]); expect(r.exams).toEqual([]); expect(r.at).toMatchObject({ x: 4, y: 3 }); expect(r.row.hp.cur).toBe(r.row.hp.max); expect(r.row.hp.max).toBeGreaterThanOrEqual(27); expect(r.row.hp.max).toBeLessThanOrEqual(90); if (how === 'opened') expect(r.row.total).toBe(21);
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Mimic 1' })); await until(page, () => window.__pdTable.view().game.loot.some(l => l.id === 'treasure-q' && l.label === 'a pouch of 40 gp' && !l.chest));
  await page.evaluate(k => window.__pdTable.submit('g/take', { id: 'treasure-q', key: k }), k); await until(page, () => window.__pdTable.view().game.found.some(f => f.id === 'treasure-q')); await page.waitForTimeout(2500); expect(await page.evaluate(() => window.__pdTable.view().game.loot)).toEqual([]);
});
