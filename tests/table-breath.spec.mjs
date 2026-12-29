// MD-150: monsters use their breath weapons: where it does the most, never over their own, and only when the die has brought it back. Which are spent stays on the DM's device.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { cleanRow } from '../src/dmkit.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { playTurn } from '../src/table/botrun.js';
import { regain, areasOf } from '../src/table/breath.js';
import { bestArea } from '../src/table/castplan.js';
import { targets } from '../src/map/template.js';

const M = Object.fromEntries(normalizePack(PACK_SRD51).pack.monsters.map(m => [m.name, m])), HOUND = 'm:Hell Hound 1';
/** Foes and heroes where told; the first foe's turn. */
function world(foes, heroes, map = makeMap(24, 12)) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, ops: [], emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) t.ops.push([k, d]); return t.g !== was; } };
  t.submit('g/map', { enc: encode(map), label: 'Yard' });
  for (const [id, p] of Object.entries(heroes)) { t.submit('g/seat', { bot: true, card: { cid: id, name: id, cls: 'Fighter', level: 5, hp: { cur: 40, max: 40 }, ac: 16, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, ...p }); }
  for (const [key, p] of Object.entries(foes)) t.submit('g/place', { key, ...p }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...Object.keys(foes), ...Object.keys(heroes).map(k => 'c:' + k)].map((key, i) => ({ key, total: 30 - i })) });
  const rows = Object.keys(foes).map(k => ({ name: k.slice(2), total: 9, hp: { cur: 45, max: 45 } })), pd = { bag: { characters: [], init: { rows } }, save() {}, monsterInfo: n => monsterInfo(M[n]) };
  return { t, pd, rows, turn: () => playTurn(t, t.g, Object.keys(foes)[0], pd, { rng: () => .5 }), did: k => t.ops.filter(o => o[0] === k).map(o => o[1]) };
}
const next = w => { const n = w.t.g.enc.order.length; for (let i = 0; i < n; i++) w.t.submit('g/endturn', {}); };

test('@quick MD-150: the pack holds them as the stat blocks say', () => {
  expect(M['Hell Hound'].areas).toEqual([{ name: 'Fire Breath', shape: 'cone', size: 15, save: 'dex', dc: 12, damage: '6d6', type: 'fire', half: true, back: 5 }]);
  expect(M['Ankheg'].areas[0]).toMatchObject({ shape: 'line', size: 30, w: 5, back: 6 }); expect(M['Dust Mephit'].areas[0]).toMatchObject({ cond: 'blinded', again: true, back: 6 }); expect(M['Silver Dragon Wyrmling'].areas.map(a => [a.name, a.pool])).toEqual([['Cold Breath', 'Breath Weapons'], ['Paralyzing Breath', 'Breath Weapons']]);
  expect(Object.values(M).filter(m => m.areas).length).toBe(51); expect(M['Goblin'].areas).toBeUndefined();
});
test('@quick MD-150: a hell hound breathes on two at once, for its action, and the table is told', async () => {
  const w = world({ [HOUND]: { x: 5, y: 5 } }, { ada: { x: 7, y: 5 }, bo: { x: 7, y: 6 } }); await w.turn();
  const [x] = w.did('g/tpl'); expect(x).toMatchObject({ by: HOUND, spell: 'Fire Breath', shape: 'cone', size: 15, save: 'dex', dc: 12, dmg: '6d6', type: 'fire', half: true, n: 24, auto: true }); expect(w.t.g.tpl[0].hits).toEqual(['c:ada', 'c:bo']);
  expect(w.t.g.events.some(e => e.k === 'power' && e.a === HOUND && e.w === 'uses Fire Breath')).toBe(true); expect(w.t.g.elog.join(' ')).not.toContain('casts'); expect(w.did('g/endturn').length).toBe(1);
});
test('@quick MD-150: used up until the die says so: once a turn, 5 or 6; a new fight finds it ready; nothing of it is in the shared state', async () => {
  const w = world({ [HOUND]: { x: 5, y: 5 } }, { ada: { x: 7, y: 5 }, bo: { x: 7, y: 6 } }); await w.turn(); expect(areasOf(HOUND, w.pd)).toEqual([]); expect(w.rows[0].used).toEqual({ 'Fire Breath': expect.any(String) }); expect(JSON.stringify(w.t.g)).not.toContain('"used"');
  next(w); let rolls = 0; const low = () => { rolls++; return .5; }; regain(w.t.g, HOUND, w.pd, low); regain(w.t.g, HOUND, w.pd, () => .99); expect([rolls, areasOf(HOUND, w.pd).length], 'the second asking of the same turn rolls nothing').toEqual([1, 0]);
  next(w); regain(w.t.g, HOUND, w.pd, () => .7); expect(areasOf(HOUND, w.pd)).toHaveLength(1);
  w.rows[0].used = { 'Fire Breath': '0|1' }; regain({ ...w.t.g, combats: 9 }, HOUND, w.pd, () => 0); expect(w.rows[0].used).toBeUndefined();
  expect(cleanRow({ name: 'x', total: 1, used: { 'Fire Breath': '3|104', bad: 5, worse: '<b>' } }).used).toEqual({ 'Fire Breath': '3|104' });
  const S = 'm:Silver Dragon Wyrmling 1', d = world({ [S]: { x: 5, y: 5 } }, { ada: { x: 7, y: 5 }, bo: { x: 7, y: 6 } }); expect(areasOf(S, d.pd)).toHaveLength(2); await d.turn(); expect(areasOf(S, d.pd), 'the two share one use').toHaveLength(0);
});
test('@quick MD-150: never over one of its own, over somebody dying, or through a wall; it walks up when that is what it takes', async () => {
  const S = areasOf(HOUND, world({ [HOUND]: { x: 1, y: 1 } }, {}).pd), g = (pos, more = {}) => ({ map: makeMap(12, 12), pos, enc: { phase: 'combat', down: {}, stance: {} }, npcs: {}, ...more }), at = (x, y) => ({ x, y, sz: 1 });
  expect(bestArea(g({ [HOUND]: at(5, 5), 'c:a': at(7, 5) }), HOUND, S).on).toEqual(['c:a']);
  const own = bestArea(g({ [HOUND]: at(5, 5), 'c:a': at(7, 5), 'm:Goblin 1': at(6, 5) }), HOUND, S); if (own) expect(own.on).toEqual(['c:a']);   // round its friend, or not at all
  const pos = { [HOUND]: at(5, 5), 'c:a': at(7, 5), 'm:Goblin 1': at(7, 6), 'm:Goblin 2': at(7, 4), 'm:Goblin 3': at(6, 5) }, gap = bestArea(g(pos), HOUND, S); if (gap) expect(targets(gap.area, pos)).toEqual(['c:a']);
  expect(bestArea(g({ [HOUND]: at(5, 5), 'c:a': at(7, 5), 'c:b': at(7, 5) }, { dying: { 'c:b': { st: 'dying' } }, enc: { phase: 'combat', stance: {}, down: { 'c:b': true } } }), HOUND, S)?.on ?? ['c:a']).toEqual(['c:a']);
  const m = makeMap(12, 12); for (let y = 0; y < 12; y++) m.cells[y * 12 + 6] = 's'; expect(bestArea({ ...g({ [HOUND]: at(5, 5), 'c:a': at(7, 5) }), map: m }, HOUND, S)).toBeNull();
  expect(bestArea(g({ [HOUND]: at(5, 5), 'c:a': at(7, 5) }), HOUND, S, { immune: (k, type) => type === 'fire' })).toBeNull();
  const far = world({ [HOUND]: { x: 2, y: 5 } }, { ada: { x: 12, y: 5 }, bo: { x: 12, y: 6 } }); await far.turn(); expect(far.t.ops.map(o => o[0]).filter(k => ['g/move', 'g/cast', 'g/tpl'].includes(k))).toEqual(['g/move', 'g/cast', 'g/tpl']); expect(far.t.g.tpl[0].hits).toEqual(['c:ada', 'c:bo']);
});
test('@quick MD-150: a breath that blinds leaves the condition with a save each turn; nobody but the DM can lay one', () => {
  const w = world({ 'm:Dust Mephit 1': { x: 5, y: 5 } }, { ada: { x: 7, y: 5 } }), d = { shape: 'cone', x: 6, y: 5, dir: 0, size: 15, by: 'm:Dust Mephit 1', spell: 'Blinding Breath', save: 'dex', dc: 10, cond: 'blinded', again: true, auto: true };
  expect(w.t.submit('g/tpl', d)).toBe(true); const x = w.t.g.tpl[0]; expect(x).toMatchObject({ cond: 'blinded', again: true, hits: ['c:ada'] }); w.t.submit('g/tplsave', { id: x.id, key: 'c:ada', ok: false, n: 5 }); expect(w.t.g.enc.stance['c:ada'].conds.blinded).toMatchObject({ save: 'dex', dc: 10, again: true });
  const own = game.reduce(w.t.g, { k: 'g/tpl', d: { ...d, by: 'c:ada' }, a: 'dm', s: 99 }, { host: 'dm', isActive: () => true }).tpl.at(-1); expect(own.cond).toBeUndefined();
});
for (const width of [390, 320]) test(`MD-150: the DM points a breath weapon on the map by hand, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0');
    pd.bag.init = { rows: [{ name: 'Hell Hound 1', total: 25, ac: 15, hp: { cur: 45, max: 45 } }] }; pd.bag.characters.push({ ...newCharacter('Ada'), id: 'a', class: 'Fighter', species: 'Human', level: 5, hp: { cur: 90, max: 90 }, items: [] }); t.submit('g/seat', { bot: true, card: { cid: 'a', name: 'Ada', cls: 'Fighter', level: 5, hp: { cur: 90, max: 90 }, ac: 16, speed: 30, conds: [] } });
    t.submit('g/place', { key: 'c:a', x: 6, y: 3 }); t.submit('g/place', { key: 'm:Hell Hound 1', x: 4, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Hell Hound 1', total: 25 }, { key: 'c:a', total: 5 }] }); t.emit('state'); });
  const d = page.locator('#tabledrawer'), b = d.getByRole('button', { name: 'Fire Breath', exact: true }); await expect(b).toBeInViewport({ ratio: 1 }); await expect.poll(async () => ((await b.boundingBox()) || { height: 0 }).height, 'the panel may be drawn anew in between').toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/shots/breath-${width}.png` }); await b.click(); const form = d.locator('[data-spellform]'); await expect(form).toContainText('15 ft cone, DC 12'); const cv = d.locator('canvas[data-map]'), at = await cv.evaluate(c => ({ x: 6.5 * c.clientWidth / +c.dataset.w, y: 3.5 * c.clientWidth / +c.dataset.w })); await cv.click({ position: at });
  await expect(form).toContainText('Hits Ada'); await form.getByRole('button', { name: 'Use it' }).click();
  await expect.poll(() => page.evaluate(() => window.__pd.bag.characters.find(c => c.id === 'a').hp.cur)).toBeLessThan(90); await expect(b).toHaveCount(0); expect(await page.evaluate(() => Object.keys(window.__pd.bag.init.rows[0].used || {}))).toEqual(['Fire Breath']);
});
