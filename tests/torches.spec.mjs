// MD-108 (owner, 2026-12-26): on Doomed torches run out and are bought from merchants; the party remembers which shop has some and goes back.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { fuelCounts, lampChoices } from '../src/table/lamps.js';
import { countOf, lessOne } from '../src/table/lamppane.js';
import { nearestPlace, emptyWorld } from '../src/map/world.js';
import { shopping } from '../src/rulesets/5e/shopping.js';
import { stockOf } from '../src/rulesets/5e/wares.js';
import { boughtItem } from '../src/selling.js';
import { makePacks } from '../src/packref.js';
import { mulberry32 } from '../src/rand.js';

const at = (torch, fuel) => ({ map: { mood: { dark: true, ...(fuel ? { fuel: true } : {}) } }, allow: { torch } });
test('@quick MD-108: torches are counted on Doomed, always, or never, as the house rule says', () => {
  expect([at('doom', true), at('doom', false), at('count', false), at('free', true), { allow: {} }].map(fuelCounts)).toEqual([true, false, true, false, false]);
  const has = n => ({ spell: () => false, hand: true, fuel: () => n }), why = (g, n) => lampChoices(g, 'c:a', has(n)).find(x => x.kind === 'torch').why;
  expect(why(at('count'), 0)).toMatch(/^No torch left/); expect(why(at('count'), 1)).toBe(''); expect(why(at('free'), 0)).toBe(''); expect(lampChoices(at('count'), 'c:a', has(0)).find(x => x.kind === 'belt').why).toBe('');
});
test('@quick MD-108: torches on a sheet: stacks and single ones, one less at a time', () => {
  let l = [{ name: 'Rope' }, { name: 'Torch', uses: 2 }, { name: 'Torches', uses: 1 }, { name: 'torch' }]; const n = []; for (let i = 0; i < 5; i++) { n.push(countOf({ items: l }, 'Torch')); l = lessOne(l, 'Torch'); }
  expect(n).toEqual([4, 3, 2, 1, 0]); expect(l).toEqual([{ name: 'Rope' }]); expect(countOf(null, 'Torch')).toBe(0);
});
test('@quick MD-108: a merchant always has torches, and a bot buys what it is short of, only where they are counted', () => {
  const ref = makePacks({ ops: () => ({}) }).packRef(), shop = n => ref.shop(n, 40).find(w => w.name === n) || null;
  for (let i = 1; i <= 40; i++) { const w = stockOf('goods', 1, mulberry32(i), shop).find(x => x.name === 'Torch'); expect(w && w.q).toBeGreaterThanOrEqual(6); }
  const f = { trade: 'goods', wares: [{ name: 'Torch', type: 'generic', cp: 1, q: 6 }] }, h = { purse: 50, sellable: [], gain: () => 0, price: x => x, torches: 2 }, c = { items: [{ name: 'Potion', type: 'potion' }, boughtItem({ name: 'Torch' })] };
  expect(shopping(c, f, h)).toMatchObject({ act: 'buy', name: 'Torch', cp: 1 }); expect(shopping(c, f, { ...h, torches: 0 })).toBe(null); expect(shopping(c, f, { ...h, purse: 0 })).toBe(null); expect(shopping({ items: [...c.items, boughtItem({ name: 'Torch' })] }, f, h)).toBe(null);
});
test('@quick MD-108: the nearest place by the ways walked', () => {
  const w = { ...emptyWorld(), nodes: { p1: { id: 'p1', at: [0, 0, 0], taken: ['e', 's'] }, p2: { id: 'p2', at: [1, 0, 0], taken: ['w', 'e'] }, p3: { id: 'p3', at: [2, 0, 0], taken: ['w'] }, p4: { id: 'p4', at: [0, 1, 0], taken: ['n'] }, p5: { id: 'p5', at: [5, 5, 0], taken: [] } } }, near = (...l) => nearestPlace(w, 'p1', id => l.includes(id));
  expect(near('p3')).toEqual({ id: 'p3', path: ['e', 'e'] }); expect(near('p3', 'p4')).toEqual({ id: 'p4', path: ['s'] }); expect(near('p5')).toBe(null); expect(near('p1')).toEqual({ id: 'p1', path: [] }); expect(nearestPlace(w, 'zz', () => true)).toBe(null);
});

test('MD-108: two torches each on Doomed, one goes when it is lit, and with none left the party knows the way back to the shop', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page);
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.tough', 'doomed'); }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { species: 'Human', items: [], spells: [], purse: { ...c.purse, gp: 5 } }); window.__pd.save(); });
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  const go = (place, trouble) => page.evaluate(async ({ place, trouble }) => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; window.__was = t.view().game.map; S.beginScene(t, t.view().game, { ...T.rollAll(), trouble, size: 1, place: T.PLACES.findIndex(p => p.id === place) + 1 }); t.emit('state'); }, { place, trouble });
  const torches = () => page.evaluate(async () => { const L = await import('/src/table/lamppane.js'); return window.__pd.charOps.list().map(c => L.countOf(c, 'Torch')); });
  await go('cave', 8); await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.mood && g.map.mood.fuel && Object.values(g.lamps).some(l => l.kind === 'torch'); }, null, { timeout: 15000 });
  await expect.poll(torches).toEqual([1]); expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.elog))).toMatch(/has 1 more torch\./);
  /* a shop next door that they have seen: the way there is wanted, it is said, and only when they are short */
  const r = await page.evaluate(async () => {
    const J = await import('/src/table/journey.js'), L = await import('/src/table/lamppane.js'), W = await import('/src/table/worldpane.js'), X = await import('/src/map/world.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, o = window.__pd.charOps, key = 'md.table.world.' + t.meta.roomId, g = () => t.view().game;
    const w = J.loadWorld(t), n = J.hereIn(w, M.loadLocal(t)), at = X.stepFrom(n.at, 'w'), feat = { id: 'f1', name: 'Marta', trade: 'goods', out: true, wares: [{ name: 'Torch', type: 'generic', cp: 1, q: 6 }] };
    w.nodes.p99 = { id: 'p99', place: 'street-market', land: n.land, at, name: 'Market', ways: [], taken: ['e'], w: 5, h: 5 }; n.taken = [...n.taken, 'w']; w.recs.p99 = { local: { feats: [feat] } };
    const put = f => { w.recs.p99.local.feats = [{ ...feat, ...f }]; localStorage.setItem(key, JSON.stringify(w)); }, want = () => J.wantedSides(t, J.errand(t)); put({});
    const out = { stocked: L.shortOf(g()), line: W.shopLine(t, g()) }; for (const c of o.list()) o.edit(c.id, { items: [] });
    out.short = L.shortOf(g()); out.want = want(); put({ out: false }); out.unseen = [J.shopFor(t, 'Torch'), W.shopLine(t, g())]; put({ wares: [{ ...feat.wares[0], q: 0 }] }); out.sold = J.shopFor(t, 'Torch'); put({}); for (let i = 0; i < 4; i++) J.shopTrip(t, 'p99'); out.often = J.shopFor(t, 'Torch');
    t.submit('g/allowset', { ...g().allow, torch: 'free' }); out.free = [L.shortOf(g()), W.shopLine(t, g())]; out.sent = JSON.stringify([...t.ops.values()].map(x => x.d)).includes('Marta'); return out; });
  expect(r).toEqual({ stocked: [], line: 'Torches: Marta in Market, 1 place away.', short: ['Torch'], want: ['w'], unseen: [null, ''], sold: null, often: null, free: [[], ''], sent: false });
});
test('MD-108: off Doomed nobody is given torches and none are spent', async ({ app, page }) => {
  test.setTimeout(60000); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.tough', 'fair'); }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { species: 'Human', items: [], spells: [] }); window.__pd.save(); }); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, size: 1, place: T.PLACES.findIndex(p => p.id === 'cave') + 1 }); });
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.lamps || {}).some(l => l.kind === 'torch'), null, { timeout: 15000 }); expect(await page.evaluate(() => window.__pd.charOps.list().map(c => c.items.length))).toEqual([0]);
});
test('MD-108: from a real market into the dark next door: out of torches, the party in Full auto walks back to it and buys', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page);
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'big'); localStorage.setItem('md.table.tough', 'doomed'); }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { species: 'Human', items: [], spells: [], purse: { ...c.purse, gp: 5 } }); window.__pd.save(); }); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  const here = () => page.evaluate(async () => { const w = (await import('/src/table/journey.js')).loadWorld(window.__pdTable); return w.here; }), torches = () => page.evaluate(async () => { const L = await import('/src/table/lamppane.js'); return L.countOf(window.__pd.charOps.list()[0], 'Torch'); });
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 9, size: 1, layout: 1, place: T.PLACES.findIndex(p => p.id === 'street-market') + 1 }); });
  await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.feats || []).some(f => f.trade && (f.wares || []).some(w => w.name === 'Torch'))), { timeout: 30000 }).toBe(true); const shop = await here(); await page.waitForTimeout(500);
  /* on to the next place, by hand, and there the torches are gone */
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), t = window.__pdTable; window.__was = t.view().game.map; S.beginNext(t, t.view().game, null, 'w'); }); await expect.poll(here, { timeout: 20000 }).not.toBe(shop); await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map !== window.__was && g.map.mood && g.enc && Object.keys(g.pos).some(k => k[0] === 'c'); }, null, { timeout: 20000 });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { items: [] }); window.__pd.save(); });
  expect(await page.evaluate(async () => { const J = await import('/src/table/journey.js'), L = await import('/src/table/lamppane.js'), t = window.__pdTable; return J.wantedSides(t, J.errand(t)); })).toEqual(['w']);
  expect(await page.evaluate(async () => (await import('/src/table/journey.js')).waysFrom(window.__pdTable).find(w => w.dir === 'w').to)).toMatch(/, for torches$/);
  await page.evaluate(() => { const t = window.__pdTable, g = t.view().game; for (const k of Object.keys(g.pos)) if (k[0] === 'm') t.submit('g/unplace', { key: k }); }); await page.evaluate(async () => { const M = await import('/src/map/mappane.js'); M.leaveHidden(window.__pdTable); });
  await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'full'); window.__pdTable.submit('g/order', { k: 'way', dir: 'w' }); });
  await expect.poll(here, { timeout: 60000 }).toBe(shop); await expect.poll(torches, { timeout: 40000 }).toBeGreaterThan(0);
});
test('@quick MD-110: a shop the party is not at is asked only for what a bot would buy there', () => {
  const f = { trade: 'healer', wares: [{ name: 'Potion of healing', type: 'generic', cp: 5000, q: 1 }] }, cup = { id: 'c', name: 'A silver cup worth 40 gp', type: 'generic' }, h = { purse: 5000, sellable: [{ id: 'c', name: cup.name, cp: 4000 }], gain: () => 0, price: x => x, torches: 0 };
  expect(shopping({ items: [cup] }, f, h)).toMatchObject({ act: 'sell' }); expect(shopping({ items: [cup] }, f, { ...h, buys: true })).toMatchObject({ act: 'buy', name: 'Potion of healing' }); expect(shopping({ items: [cup] }, f, { ...h, buys: true, purse: 10 })).toBe(null);
});
test('MD-110: the party goes back for a healing potion or better gear it can pay for, near by, as the house rule says; torches come first', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); await page.evaluate(() => { localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'manual'); localStorage.setItem('md.table.tough', 'doomed'); }); await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable; S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 8, size: 1, place: T.PLACES.findIndex(p => p.id === 'cave') + 1 }); });
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.mood && g.map.mood.fuel && Object.keys(g.pos).some(k => k[0] === 'c'); }, null, { timeout: 20000 }); await page.waitForTimeout(500);
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of o.list()) o.edit(c.id, { species: 'Human', spells: [] }); window.__pd.save(); }); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).every(c => !c.card.dv), null, { timeout: 8000 });
  const r = await page.evaluate(async () => {
    const J = await import('/src/table/journey.js'), W = await import('/src/table/worldpane.js'), X = await import('/src/map/world.js'), M = await import('/src/map/mappane.js'), t = window.__pdTable, o = window.__pd.charOps, key = 'md.table.world.' + t.meta.roomId, out = {};
    const ware = (name, type, cp) => ({ name, type, cp, q: 2 }), potion = ware('Potion of healing', 'generic', 5000), mail = ware('Chain mail', 'armor', 7500), torch = ware('Torch', 'generic', 1);
    /* a row of places to the west: p91 next door, p92 behind it, p93 behind that */
    const lay = shops => { const w = J.loadWorld(t), n = J.hereIn(w, M.loadLocal(t)); let at = n.at, last = n; n.taken = [...new Set([...n.taken, 'w'])]; w.trips = {}; for (const i of [1, 2, 3]) { at = X.stepFrom(at, 'w'); const id = 'p9' + i; w.nodes[id] = { id, place: 'street-market', land: n.land, at, name: 'Market ' + i, ways: [], taken: i < 3 ? ['e', 'w'] : ['e'], w: 5, h: 5 }; w.recs[id] = { local: { feats: shops[i] ? [{ id: 'f1', name: 'Marta', trade: 'goods', out: true, ...shops[i] }] : [] } }; } localStorage.setItem(key, JSON.stringify(w)); };
    const has = (items, gp) => { for (const c of o.list()) o.edit(c.id, { species: 'Human', cls: 'Fighter', klass: 'Fighter', spells: [], items, purse: { cp: 0, sp: 0, ep: 0, pp: 0, gp } }); }, say = () => { const e = J.errand(t); return e && [e.what, e.id, e.who]; }, two = [{ id: 't1', name: 'Torch', type: 'tool', uses: 2 }], heal = { id: 'h1', name: 'Healing potion', type: 'potion', uses: 1 };
    lay({ 2: { wares: [potion] } }); has(two, 60); out.potion = say(); out.want = J.wantedSides(t, J.errand(t)); out.line = W.shopLine(t, t.view().game); has(two, 40); out.poor = say(); has([...two, heal], 60); out.has = say();
    has(two, 60); lay({ 2: { wares: [potion], out: false } }); out.unseen = say(); lay({ 3: { wares: [potion] } }); out.far = say(); lay({ 3: { wares: [torch] }, 1: { wares: [potion] } }); out.stocked = say(); has([], 60); out.torches = say();
    lay({ 1: { wares: [mail] } }); has([...two, heal], 1000); out.gain = window.__pd.gearGain(o.list()[0].id, { name: 'Chain mail', type: 'armor' }) > 0; out.gear = say(); has([...two, heal], 80); out.dear = say();
    lay({ 1: { wares: [potion] } }); has(two, 60); const rule = back => t.submit('g/allowset', { ...t.view().game.allow, back }); rule('torch'); out.only = say(); rule('never'); has([], 60); lay({ 1: { wares: [torch] } }); out.never = say(); rule('all'); for (let i = 0; i < 4; i++) J.shopTrip(t, 'p91'); out.often = say();
    out.sent = JSON.stringify([...t.ops.values()].map(x => x.d)).includes('Marta'); return out; });
  expect(r).toEqual({ potion: ['a potion of healing', 'p92', 'Marta'], want: ['w'], line: 'Healing potions: Marta in Market 2, 2 places away.', poor: null, has: null, unseen: null, far: null, stocked: ['a potion of healing', 'p91', 'Marta'], torches: ['torches', 'p93', 'Marta'], gain: true, gear: ['better gear', 'p91', 'Marta'], dear: null, only: null, never: null, often: null, sent: false });
});
