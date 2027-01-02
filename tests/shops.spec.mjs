// MD-32 (owner, 2026-12-23): shops and taverns: places to meet people without a fight.
import { test, expect } from './helpers/app.mjs';
import { folkFor, innFor, tradePart, tradesAt, TRADES } from '../src/map/traders.js';
import { plainFeat, featPart } from '../src/map/features.js';
import { stockOf, dearest } from '../src/rulesets/5e/wares.js';
import { TROUBLES, TABLES, rollAll } from '../src/map/scenetables.js';
import { LAYOUTS, generate, reach } from '../src/map/gen.js';
import { makePacks } from '../src/packref.js';
import { mulberry32 } from '../src/rand.js';
import { game } from '../src/table/pd-game.js';
import { makeMap } from '../src/map/grid.js';
import { bedsAt } from '../src/table/trade.js';
import { coinWords } from '../src/map/traders.js';
import { offerFor, sellableOf, boughtItem } from '../src/selling.js';
import { shopping } from '../src/rulesets/shopping.js';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';

const ref = makePacks({ ops: () => ({}) }).packRef(), shop = n => ref.shop(n, 40).find(w => w.name === n) || null;
test('@quick wares: every kind has some, all priced, none too dear for the level, the healer always has a potion', () => {
  for (const kind of Object.keys(TRADES)) for (const L of [1, 3, 5, 9]) for (let i = 1; i <= 20; i++) {
    const l = stockOf(kind, L, mulberry32(i), shop), tag = `${kind} ${L} ${i}`; expect(l.length, tag).toBeGreaterThanOrEqual(kind === 'goods' || kind === 'arms' ? 6 : 4); expect(l.length, tag).toBeLessThanOrEqual(10); expect(new Set(l.map(w => w.name)).size, tag).toBe(l.length);
    for (const w of l) { expect(w.cp, tag + w.name).toBeGreaterThan(0); expect(w.cp, tag + w.name).toBeLessThanOrEqual(dearest(L)); expect(w.q).toBeGreaterThan(0); }
    if (kind === 'healer') expect(l[0]).toMatchObject({ name: 'Potion of healing', cp: 5000 }); expect(tradePart({ who: true, trade: kind, wares: l }).wares).toEqual(l);
  }
  expect(stockOf('fish', 1, Math.random, shop)).toEqual([]);
});
test('@quick the people of a stop: an innkeeper in a tavern, two or three traders at a market, on floor one can walk to, apart', () => {
  for (const place of ['tavern', 'street-market', 'forest']) for (const lay of LAYOUTS) for (let i = 1; i <= 4; i++) {
    const map = generate({ place, layout: lay, seed: i }), l = folkFor({ map, place, rng: mulberry32(i), stock: k => stockOf(k, 1, mulberry32(i), shop), newName: () => 'Marta' }), tag = `${place} ${lay} ${i}`, e = map.entries[0], ok = new Set(reach(map, e.x, e.y, map.secret || []));
    expect(l.length, tag).toBeGreaterThanOrEqual(2); const kinds = l.map(f => f.trade).filter(Boolean); if (place === 'tavern') expect(kinds[0], tag).toBe('inn'); if (place === 'street-market') expect(kinds.length, tag).toBeGreaterThanOrEqual(2); expect(kinds.length, tag).toBeGreaterThan(0);
    l.forEach((f, j) => { expect(ok.has(f.y * map.w + f.x), tag).toBe(true); expect(f.name.length).toBeLessThanOrEqual(40); for (const o of l.slice(0, j)) expect(Math.max(Math.abs(o.x - f.x), Math.abs(o.y - f.y)), tag).toBeGreaterThanOrEqual(2); });
    const pub = l.map(f => plainFeat(f, map)); for (const [j, p] of pub.entries()) { expect(JSON.stringify(p)).not.toContain(l[j].hides.text); expect(p.wants).toBeUndefined(); expect(p.dc).toBeUndefined(); expect(p.trade).toBe(l[j].trade); }
    expect(featPart({ feats: l }, map).feats).toEqual(l);
  }
});
test('@quick a trader is checked: no unknown trade, no free or odd wares, only somebody who can talk', () => {
  const w = { name: 'Rope', type: 'generic', cp: 100, q: 2 }; expect(tradePart({ who: true, trade: 'inn', wares: [w, w, { ...w, name: 'A', cp: 0 }, { ...w, name: 'B', q: -1 }, { ...w, name: 'C', cp: 1.5 }, null, 'x'], off: 10 })).toEqual({ trade: 'inn', wares: [w], off: 10 });
  expect(tradePart({ who: true, trade: 'constructor', wares: [w] })).toEqual({}); expect(tradePart({ trade: 'inn', wares: [w] })).toEqual({}); expect(tradePart({ who: true, trade: 'inn', wares: 5, off: 99 })).toEqual({ trade: 'inn', wares: [] });
  for (let i = 0; i < 50; i++) expect(tradesAt('street-market', Math.random).length).toBeGreaterThanOrEqual(2);
});
test('@quick Welcome is not on the die', () => { expect(TROUBLES[8].id).toBe('welcome'); expect(TABLES.find(t => t.id === 'trouble').die).toBe(8); for (let i = 0; i < 300; i++) expect(rollAll().trouble).toBeLessThan(9); });
test('a stop: people come into view with their wares, nobody to fight, and what they know is never sent', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'big'); S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 9, size: 1, layout: 1, place: 1 + T.tableOf('place').list.findIndex(p => p.id === 'tavern') }, (await import('/src/rand.js')).mulberry32(5)); });
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.feats || []).some(f => f.trade === 'inn')), { timeout: 20000 }).toBe(true);
  const r = await page.evaluate(async () => { const t = window.__pdTable, m = (await import('/src/map/mappane.js')).loadLocal(t); return { staged: Object.keys(m.staged), loot: m.loot, all: m.feats, on: t.view().game.feats, sent: JSON.stringify([...t.ops.values()].map(o => o.d)) }; });
  expect(r.staged).toEqual([]); expect(r.loot).toEqual([]); expect(r.on.find(f => f.trade === 'inn').wares.length).toBeGreaterThan(2); for (const f of r.all) { expect(r.sent).not.toContain(f.hides.text); if (!/^(f[06-9a]|b\d)$/.test(f.id)) expect(r.sent).not.toContain(f.wants); }   // f0, f6 to f9: somebody with a story, a fact or a quest wants nothing else; b: an animal (MD-253)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/stop-390.png` });
});

const INN = { id: 'p1', x: 3, y: 2, who: true, name: 'Marta, the innkeeper', text: 'Ink.', trade: 'inn', bed: 50, wares: [{ name: 'Torch', type: 'generic', cp: 1, q: 1 }] }, SMITH = { id: 'p2', x: 3, y: 4, who: true, name: 'Odo, the armorer', text: 'Hands.', trade: 'arms', wares: [{ name: 'Shield', type: 'shield', cp: 1000, q: 1 }] };
const card = (cid, name) => ({ card: { cid, name, hp: { cur: 9, max: 9 }, level: 1 } }), table = (o = {}) => ({ ...game.init(), dm: 'dm', cards: { pa: card('a', 'Ada'), pb: card('b', 'Bo') }, map: makeMap(12, 10), pos: { 'c:a': { x: 3, y: 3, sz: 1 }, 'c:b': { x: 9, y: 8, sz: 1 } }, enc: { phase: 'free', queue: [], down: {}, order: [], acts: {} }, feats: [INN, SMITH], ...o });
let seq = 0; const red = (g, k, d, a = 'pa') => game.reduce(g, { k, d, a, s: ++seq }, { host: 'dm' }), T = (g, d, a) => red(g, 'g/trade', { id: 'p2', key: 'c:a', act: 'buy', name: 'Shield', cp: 1000, ...d }, a);
test('@quick a deal: next to the trader, at the trader\'s price, while there is one left, not in a fight, only for oneself', () => {
  const g = table(), o = T(g, {}); expect(o.feats[1].wares[0].q).toBe(0); expect(o.events.at(-1)).toMatchObject({ k: 'loot', a: 'c:a', w: 'buys Shield from Odo for 10 gp' }); expect(T(o, {})).toBe(o);   // sold out
  for (const d of [{ cp: 999 }, { cp: 0 }, { cp: 1000.5 }, { name: 'Plate' }, { id: 'p9' }, { act: 'steal' }, { key: 'c:b' }]) expect(T(g, d), JSON.stringify(d)).toBe(g); expect(T(g, {}, 'pb')).toBe(g); expect(T(g, {}, 'dm')).not.toBe(g);
  expect(T(table({ enc: { ...g.enc, phase: 'combat', order: ['c:a'], turn: 0, round: 1 } }), {}).feats[1].wares[0].q).toBe(1); expect(T(table({ halt: true }), {}).feats[1].wares[0].q).toBe(1); expect(T(table({ allow: { feats: 'off' } }), {}).feats[1].wares[0].q).toBe(1); expect(T(table({ dying: { 'c:a': { st: 'dying' } } }), {}).feats[1].wares[0].q).toBe(1);
  const s = T(g, { act: 'sell', name: 'Old boots', cp: 25 }); expect(s.events.at(-1).w).toBe('sells Old boots to Odo for 2 sp 5 cp'); expect(T(g, { id: 'p1', act: 'sell', name: 'Old boots', cp: 25 })).toBe(g);   // an innkeeper buys nothing
  const off = table({ feats: [INN, { ...SMITH, off: 10 }] }); expect(T(off, {})).toBe(off); expect(T(off, { cp: 900 }).feats[1].wares[0].q).toBe(0);
});
test('@quick a night at the inn: the price is for everybody alive, and a long rest is offered to all of them', () => {
  const g = table({ clock: { t: 20 * 3600, moon: -14 } }), bed = (g, cp, a) => red(g, 'g/trade', { id: 'p1', key: 'c:a', act: 'bed', cp }, a); expect(bedsAt(g, INN)).toBe(100); expect(bedsAt(g, SMITH)).toBe(0); expect(bed(g, 50)).toBe(g);
  const o = bed(g, 100); expect(o.rest).toMatchObject({ kind: 'long' }); expect(o.rest.rows.map(r => r.st)).toEqual(['ask', 'ask']); expect(o.fx.filter(f => f.kind === 'rest').length).toBe(2); expect(o.clock.t).toBeGreaterThan(g.clock.t); expect(o.events.map(e => e.w)).toContain("pays Marta 1 gp for beds upstairs");
  expect(bedsAt(table({ dying: { 'c:b': { st: 'dead' } } }), INN)).toBe(50); expect(red({ ...g, dm: 'dm' }, 'g/rest', { kind: 'long' })).not.toMatchObject({ rest: { kind: 'long' } });   // paying is the only way for a player
});
test('@quick what a trader gives: half the list price, all of what treasure is worth, nothing for what is in use or has no price', () => {
  expect(offerFor({ name: 'Longsword', type: 'melee' }, shop)).toBe(750); expect(offerFor({ name: 'A jeweled cup worth 100 gp', type: 'generic' }, shop)).toBe(10000); expect(offerFor({ name: 'Healing potion', type: 'potion', uses: 2 }, shop)).toBe(5000); expect(offerFor({ name: 'Healing potion', type: 'potion', uses: 0 }, shop)).toBe(0); expect(offerFor({ name: 'A letter', type: 'generic' }, shop)).toBe(0);
  expect(sellableOf({ items: [{ id: '1', name: 'Longsword', equipped: true }, { id: '2', name: 'Dagger' }, { id: '3', name: 'A letter' }] }, shop)).toEqual([{ id: '2', name: 'Dagger', cp: 100 }]); expect(boughtItem({ name: 'Potion of healing', type: 'generic' })).toMatchObject({ name: 'Healing potion', type: 'potion', uses: 1 });
  expect([coinWords(1), coinWords(1234), coinWords(150000), coinWords(0)]).toEqual(['1 cp', '12 gp 3 sp 4 cp', '1,500 gp', '0 cp']);
});
for (const [w, h] of [[390, 800], [320, 640]]) test(`the trader's sheet at ${w} px: buy, sell and Undo change purse, pack and wares together`, async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async ([INN, SMITH]) => { const { encode, makeMap } = await import('/src/map/grid.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, pd = window.__pd, cid = window.__cid = Object.values(t.view().game.cards)[0].card.cid; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual');
    pd.charOps.edit(cid, { purse: { gp: 12, sp: 5 }, items: [{ id: 'i1', name: 'Dagger', type: 'melee' }] }); M.loadMapRecord(t, { enc: encode(makeMap(12, 10)), name: 'Market' }); t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'Market' }); t.submit('g/place', { key: 'c:' + cid, x: 3, y: 3 }); M.hideInScene(t, { feats: [{ ...INN, dc: 10 }, { ...SMITH, dc: 10 }] }); t.submit('g/feats', { list: [INN, SMITH] }); (await import('/src/table/sheets.js')).openSheet('trade', 'p2'); }, [INN, SMITH]);
  const sh = page.locator('[data-sheet="trade"]'), buy = sh.getByRole('button', { name: 'Buy Shield' }), state = () => page.evaluate(async () => { const c = window.__pd.charOps.find(window.__cid); return [window.__pd.purseOf(window.__cid).cp, c.items.map(i => i.name).sort().join(), window.__pdTable.view().game.feats.find(f => f.id === 'p2').wares[0].q]; });
  await expect(sh.locator('[data-purse]')).toHaveText('12 gp 5 sp'); await expect.poll(() => buy.evaluate(b => b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);   /* asked again: the sheet may be drawn anew at that moment */ expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/trade-${w}.png` });
  await page.waitForTimeout(900);   // MD-208: a page shows nothing of what was there before its first look (every half second)
  await buy.click(); await expect(page.locator('.cointoss.onpurse')).toHaveCount(1); expect(await page.evaluate(() => { const c = document.querySelector('.cointoss').style.left, r = document.querySelector('[data-till]').getBoundingClientRect(); return Math.abs(parseFloat(c) - r.left - r.width / 2); }), 'MD-223: over the trader').toBeLessThan(2); if (process.env.SHOTS) { await page.waitForTimeout(430); await page.screenshot({ path: `${process.env.SHOTS}/coin-${w}.png` }); } await expect(page.locator('.cointoss')).toHaveCount(0);   /* MD-208 */ await expect.poll(state).toEqual([250, 'Dagger,Shield', 0]); await expect(sh.getByText('Bought: Shield.')).toBeVisible(); await expect(sh.getByRole('button', { name: 'Buy Shield' })).toBeDisabled();
  await expect.poll(() => page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable).feats.find(f => f.id === 'p2').wares[0].q)).toBe(0);
  await sh.getByRole('button', { name: 'Sell', exact: true }).click(); await page.evaluate(() => { const n = Date.now(); Date.now = () => n; });   // MD-165: the snapshot and the sale within the same millisecond
  await sh.getByRole('button', { name: 'Sell Dagger' }).click(); await expect.poll(state).toEqual([350, 'Shield', 0]);
  await page.evaluate(async () => { (await import('/src/table/sheets.js')).homeSheets(); }); const undo = page.getByRole('button', { name: /^Undo/ }).first(); await undo.click(); await expect.poll(state).toEqual([250, 'Dagger,Shield', 0]);
});

test('@quick what a bot does there: treasure and spare arms go, then a potion, then something better for part of the purse; the rest stays', () => {
  const smith = { trade: 'arms', wares: [{ name: 'Chain shirt', type: 'armor', cp: 5000, q: 1 }, { name: 'Shield', type: 'shield', cp: 1000, q: 1 }] }, healer = { trade: 'healer', wares: [{ name: 'Potion of healing', type: 'generic', cp: 5000, q: 1 }] };
  const h = (items, purse, gain = {}) => ({ purse, sellable: sellableOf({ items }, shop), price: cp => cp, gain: w => gain[w.name] || 0 }), at = (items, f, purse, gain) => shopping({ items }, f, h(items, purse, gain));
  const cup = { id: 'c', name: 'A silver cup worth 40 gp', type: 'generic' }, sword = { id: 's', name: 'Longsword', type: 'melee', equipped: true }, mace = { id: 'm', name: 'Mace', type: 'melee' }, jav = { id: 'j', name: 'Javelin', type: 'melee' }, rope = { id: 'r', name: 'Rope, hempen (50 feet)', type: 'generic' }, magic = { id: 'x', name: '+1 Dagger', type: 'melee' };
  expect(at([cup, sword, mace], smith, 0)).toEqual({ act: 'sell', item: 'c', name: cup.name, cp: 4000 }); expect(at([sword, mace], smith, 0)).toMatchObject({ act: 'sell', item: 'm' }); expect(at([sword, jav, rope, magic], smith, 0)).toBeNull(); expect(at([mace], smith, 0), 'nothing better in hand').toBeNull(); expect(at([cup], { ...healer, trade: 'inn', wares: [] }, 0), 'an inn buys nothing').toBeNull();
  expect(at([sword], healer, 5000)).toMatchObject({ act: 'buy', name: 'Potion of healing' }); expect(at([sword], healer, 4999)).toBeNull(); expect(at([{ id: 'p', name: 'Healing potion', type: 'potion', uses: 1 }], healer, 9999)).toBeNull(); expect(at([{ id: 'p', name: 'Healing potion', type: 'potion', uses: 0 }], healer, 9999)).toMatchObject({ act: 'buy' });
  expect(at([sword], smith, 9000, { 'Chain shirt': 2, Shield: 2 })).toMatchObject({ name: 'Shield', wear: true }); expect(at([sword], smith, 9000, { 'Chain shirt': 3, Shield: 2 })).toMatchObject({ name: 'Chain shirt' }); expect(at([sword], smith, 8000, { 'Chain shirt': 3 }), 'more than six tenths of the purse').toBeNull(); expect(at([sword], smith, 99999)).toBeNull();
});
test('@quick MD-288: a pack full of finds goes in one deal; what helps, potions, a few throwables and keys stay; better potions are bought, never for more than a tenth of the purse', async () => {
  const { worthOf } = await import('../src/rulesets/5e/goods.js'), { listName } = await import('../src/selling.js'), { stockOf } = await import('../src/rulesets/5e/wares.js'), { PACK_SRD51: P } = await import('../src/pack-srd51.js'), { parseCost } = await import('../src/economy.js');
  const std = n => { const k = listName(n).toLowerCase(), f = (l, t) => l.filter(w => w.name.toLowerCase() === k).map(w => ({ name: w.name, type: /shield/i.test(w.name) ? 'shield' : t, cp: parseCost(w.cost), weight: w.weight }))[0]; return f(P.weapons, 'melee') || f(P.armor, 'armor') || f(P.gear, 'generic') || null; }, list = n => worthOf(n, std);
  const mk = (name, type = 'generic', o = {}) => ({ name, type, uses: null, ...o }), raw = [mk('+3 Shield', 'shield', { equipped: true }), mk('+3 Shield', 'shield'), mk('+3 Shield', 'shield'), mk('Leather Armor', 'armor'), mk('Giant rat hide'), mk('Mimic fang'), mk('Smooth black stone'), mk('Bronze key (level 2)'), mk('Bronze key (level 2)'), mk('+1 Mace', 'melee'), mk('Mace', 'melee', { equipped: true }), ...Array(5).fill(mk('Javelin', 'melee')), ...Array(3).fill(mk('Scroll of Bless', 'scroll', { uses: 1 })), mk('Coil of rope'), mk('Coil of rope'), mk('Healing potion', 'potion', { uses: 1 }), mk('A letter')];
  const items = raw.map((i, n) => ({ ...i, id: 'i' + n })), sell = shopping({ items }, { trade: 'goods', wares: [] }, { purse: 0, sellable: sellableOf({ items }, list), price: cp => cp, gain: w => w.name === '+1 Mace' ? 1 : 0 });
  const gone = new Set(sell.items.map(x => x.id)), left = items.filter(i => !gone.has(i.id)).map(i => i.name); expect(sell).toMatchObject({ act: 'sell', name: '10 things' }); expect(sell.cp).toBe(sell.items.reduce((n, x) => n + x.cp, 0));
  expect(left).toEqual(['+3 Shield', 'Bronze key (level 2)', 'Bronze key (level 2)', '+1 Mace', 'Mace', 'Javelin', 'Javelin', 'Javelin', 'Scroll of Bless', 'Scroll of Bless', 'Coil of rope', 'Healing potion', 'A letter']);
  expect([list('+1 Dagger').cp, list('+1 Dagger').sell, list('+3 Shield').sell, list('Silvered Dagger').cp, list('+1 Nonsense')]).toEqual([40200, 4000, 400000, 10200, null]);
  for (const lv of [1, 5, 11, 17]) for (const k of ['arms', 'healer']) for (let i = 0; i < 20; i++) { const l = stockOf(k, lv, mulberry32(i), list); expect(l.length).toBeLessThanOrEqual(10); expect(l.every(w => Number.isInteger(w.cp) && w.cp > 0 && w.cp <= 1e7)).toBe(true); expect(l.some(w => /^\+|greater/.test(w.name)), `${k} ${lv}`).toBe(lv >= 5); }
  const healer = { trade: 'healer', wares: [{ name: 'Potion of healing', type: 'generic', cp: 5000, q: 3 }, { name: 'Potion of greater healing', type: 'potion', cp: 15000, q: 3 }] }, at = (purse, n) => shopping({ items: Array(n).fill({ name: 'Healing potion', type: 'potion', uses: 1 }) }, healer, { purse, sellable: [], price: cp => cp, gain: () => 0 });
  expect(at(200000, 1)).toMatchObject({ name: 'Potion of greater healing' }); expect(at(60000, 1)).toMatchObject({ name: 'Potion of healing' }); expect(at(40000, 1)).toBeNull(); expect(at(9e6, 3)).toBeNull(); expect(boughtItem({ name: 'Potion of greater healing', type: 'potion' })).toMatchObject({ type: 'potion', uses: 1 });
});
test('MD-288: on the table, used up potions go from every pack, and a bot leaves the least useful of what it cannot carry; a sale of many things changes purse and pack', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const pd = window.__pd, add = pd.charOps.addItem.bind(pd.charOps); window.__put = id => pd.charOps.edit(id, { items: [{ id: 'p0', name: 'Healing potion', type: 'potion', uses: 0, equipped: false }, { id: 'p1', name: 'Healing potion', type: 'potion', uses: 1, equipped: false }, { id: 'e', name: 'Plate', type: 'armor', uses: null, equipped: true }, ...[...Array(40)].map((_, n) => ({ id: 'h' + n, name: 'Boar hide', type: 'generic', uses: null, equipped: false }))] }); });
  await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const r = await page.evaluate(() => { const pd = window.__pd, cid = Object.values(window.__pdTable.view().game.cards)[0].card.cid; pd.charOps.edit(cid, { stats: { ...pd.charOps.find(cid).stats, str: { base: 8 } } }); window.__put(cid); const left = pd.tidyPack(cid, true), c = pd.charOps.find(cid), kept = c.items.map(i => i.id), cp0 = pd.purseOf(cid).cp, hides = c.items.filter(i => i.type === 'generic');
    const again = pd.tidyPack(cid, true).length, sold = hides.length ? pd.trade(cid, { act: 'sell', items: hides.map(i => ({ id: i.id, cp: 200 })) }).ok : true; return { left: left.length, kept, again, sold, n: hides.length, more: pd.purseOf(cid).cp - cp0, end: pd.charOps.find(cid).items.length }; });
  expect(r.n, 'Strength 8: 120 lb, 65 of them armor').toBe(5); expect(r.left).toBe(35); expect(r.kept).toContain('p1'); expect(r.kept).toContain('e'); expect(r.kept).not.toContain('p0'); expect(r.again).toBe(0); expect(r.sold).toBe(true); expect(r.more).toBe(r.n * 200); expect(r.end).toBe(2);
});
test('@quick a stop comes from the third fought scene on, at the latest after the fifth; the house rule leaves it to a pick by hand', async () => {
  const { stopDue } = await import('../src/table/scenepane.js'), g = {}; expect([0, 2].map(n => stopDue(g, n, () => 0))).toEqual([false, false]); expect([3, 4].map(n => stopDue(g, n, () => .4))).toEqual([true, true]); expect(stopDue(g, 4, () => .6)).toBe(false); expect(stopDue(g, 5, () => .99)).toBe(true);
  expect(stopDue({ allow: { stops: 'hand' } }, 9, () => 0)).toBe(false); expect(stopDue({ allow: { feats: 'off' } }, 9, () => 0)).toBe(false);
});
test('Full auto: after enough fights the party comes to a stop, shops, sleeps, and goes on to the next scene', async ({ app, page }) => {
  test.setTimeout(100000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), S = await import('/src/table/scenepane.js'), t = window.__pdTable, pd = window.__pd, room = t.meta.roomId, cids = window.__cids = Object.values(t.view().game.cards).map(c => c.card.cid); localStorage.setItem('md.table.decide.' + room, 'auto'); t.submit('g/mode', { pace: 'ludicrous' });
    pd.charOps.edit(cids[0], { purse: { gp: 60 } }); pd.charOps.addItem(cids[0], { name: 'A silver cup worth 40 gp', type: 'generic' });
    t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'Old' }); cids.forEach((c, i) => t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 + i })); const k = 'md.table.scene.' + room; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), fought: 5 })); S.beginNext(t, t.view().game); for (const c of cids) pd.charOps.hp(c, 'damage', 5); });
  const log = () => page.evaluate(() => (window.__pdTable.view().game.events || []).map(e => e.w || '').join(' | ')), label = () => page.evaluate(() => ((window.__pdTable.view().game.map || {}).label) || '');
  await expect.poll(label, { timeout: 15000 }).toMatch(/^(Tavern|Street market)/); const here = await label(); await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.feats || []).filter(f => f.trade).length), { timeout: 15000 }).toBeGreaterThan(0);
  let seen = ''; await expect.poll(async () => { seen += await log(); return (await label()) !== here; }, { timeout: 70000, intervals: [300] }).toBe(true);
  if (/Street market/.test(here)) expect(seen).toMatch(/sells A silver cup worth 40 gp to \S+ for 40 gp/); else expect(seen).toMatch(/pays \S+ .* for beds upstairs/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('md.table.scene.' + window.__pdTable.meta.roomId)).fought)).toBeLessThan(2);
});

/* MD-227 (owner, 2026-12-30): "A tavern should always have an inn upstairs, which provides private (usually monster free) rooms with beds that give the party access to a long rest at any time. The party must pay for their beds from the innkeep, who always is availble in the tavern." */
test('@quick every tavern has stairs up and room for its innkeeper, at every size; upstairs is mostly quiet', async () => {
  const { quietUp } = await import('../src/table/scenepane.js'), { wayDir } = await import('../src/map/entries.js');
  for (const layout of LAYOUTS) for (const [w, h] of [[12, 12], [16, 13], [24, 18], [40, 30]]) for (const arrive of [null, 'n', 'e', 'up', 'down']) for (let seed = 1; seed <= 6; seed++) {
    const map = generate({ place: 'tavern', layout, w, h, seed, arrive }), tag = `${layout} ${w}x${h} ${arrive} ${seed}`, e = map.entries[0], ok = new Set(reach(map, e.x, e.y, map.secret || [])), ups = map.entries.filter(x => wayDir(map, x) === 'up');
    expect(ups.length, tag).toBe(1); expect(ok.has(ups[0].y * map.w + ups[0].x), tag).toBe(true); expect(new Set(map.entries.map(x => x.name)).size, tag).toBe(map.entries.length);
    const l = innFor({ map, rng: mulberry32(seed), bed: 50, newName: () => 'Marta' }); expect(l, tag).toHaveLength(1); expect(l[0], tag).toMatchObject({ id: 'inn', name: 'Marta, the innkeeper', trade: 'inn', bed: 50 }); expect(ok.has(l[0].y * map.w + l[0].x), tag).toBe(true);
  }
  expect([quietUp('tavern', 'up', 'upper-floor', () => .74), quietUp('tavern', 'up', 'upper-floor', () => .76), quietUp('ruined-keep', 'up', 'upper-floor', () => 0), quietUp('tavern', 'down', 'cellar', () => 0)]).toEqual([true, false, false, false]);
});
test('a tavern with a fight in it has its innkeeper too, one left without gets one, and bots pay for beds at noon', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 1, size: 1, layout: 1, place: 1 + T.tableOf('place').list.findIndex(p => p.id === 'tavern') }, (await import('/src/rand.js')).mulberry32(5)); });
  const inns = () => page.evaluate(async () => ((await import('/src/map/mappane.js')).loadLocal(window.__pdTable).feats || []).filter(f => f.trade === 'inn').map(f => [f.id, f.bed > 0])); await expect.poll(inns, { timeout: 20000 }).toEqual([['inn', true]]);
  expect(await page.evaluate(async () => Object.keys((await import('/src/map/mappane.js')).loadLocal(window.__pdTable).staged).length + (window.__pd.bag.init.rows || []).filter(r => r.kind !== 'pc' && !r.cid).length)).toBeGreaterThan(0);
  await page.evaluate(async () => { const M = await import('/src/map/mappane.js'), E = await import('/src/table/encpane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; M.hideInScene(t, { feats: [] }); const m = M.loadLocal(t), rec = JSON.parse(M.rawLocal(t)); E.enterMap(t, t.view().game, { ...rec, feats: [], name: 'Tavern again', entries: m.entries, staged: {} }, T.rollAll(), null, { place: 'tavern', rows: [], bodies: [], quiet: true }); });
  await expect.poll(inns, { timeout: 20000 }).toEqual([['inn', true]]);
  // at noon: the wounded sleep
  const t0 = await page.evaluate(async ([INN]) => { const { encode, makeMap } = await import('/src/map/grid.js'), M = await import('/src/map/mappane.js'), { shopAbout } = await import('/src/table/shopbots.js'), t = window.__pdTable, pd = window.__pd, cid = Object.values(t.view().game.cards)[0].card.cid, day = o => ({ ...t.view().game, clock: { t: 12 * 3600, moon: 0 }, feats: [INN], map: { ...t.view().game.map, label: 'Noon' }, enc: { phase: 'free', queue: [], down: {}, order: [], acts: {} }, rest: null, pos: { ['c:' + cid]: { x: 3, y: 3, sz: 1 } }, ...o });
    pd.charOps.edit(cid, { purse: { gp: 12 } }); const sent = [], fake = { meta: t.meta, view: () => t.view(), submit: (k, d) => { sent.push([k, d.act]); return null; } }, run = hp => { const g = day({}); g.cards = Object.fromEntries(Object.entries(g.cards).map(([a, c]) => [a, { ...c, card: { ...c.card, hp } }])); shopAbout(fake, g, pd, {}, ['c:' + cid], () => ({}), Date.now()); return sent.splice(0).filter(x => x[1] === 'bed').length; };
    return [run({ cur: 10, max: 10 }), run({ cur: 3, max: 10 })]; }, [INN]);
  expect(t0).toEqual([0, 1]);
});
