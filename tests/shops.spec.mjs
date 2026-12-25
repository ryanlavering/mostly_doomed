// MD-32 (owner, 2026-12-23): shops and taverns: places to meet people without a fight.
import { test, expect } from './helpers/app.mjs';
import { folkFor, tradePart, tradesAt, TRADES } from '../src/map/traders.js';
import { plainFeat, featPart } from '../src/map/features.js';
import { stockOf, dearest } from '../src/rulesets/5e/wares.js';
import { TROUBLES, TABLES, rollAll } from '../src/map/scenetables.js';
import { LAYOUTS, generate, reach } from '../src/map/gen.js';
import { makePacks } from '../src/packref.js';
import { mulberry32 } from '../src/rand.js';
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
  expect(r.staged).toEqual([]); expect(r.loot).toEqual([]); expect(r.on.find(f => f.trade === 'inn').wares.length).toBeGreaterThan(2); for (const f of r.all) { expect(r.sent).not.toContain(f.hides.text); expect(r.sent).not.toContain(f.wants); }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/stop-390.png` });
});
