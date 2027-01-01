// MD-270: a place the party knows, more than three places away: a quick trip past the places between, with a chance for each of them to be held up there.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { trip, tripRisk } from '../src/map/world.js';
import { between } from '../src/map/isoworld.js';
import { isTrip, tripOdds } from '../src/table/journey.js';

const chain = n => ({ v: 1, n, here: 'p1', nodes: Object.fromEntries([...Array(n).keys()].map(i => ['p' + (i + 1), { id: 'p' + (i + 1), place: 'forest', land: 'forest', at: [i, 0, 0], name: 'Forest', ways: [], taken: [...(i ? ['w'] : []), ...(i < n - 1 ? ['e'] : [])] }])) });
test('@quick MD-270: a trip goes past the places between; the same chance for each of them; enemies still there stop it; a way not walked breaks it', () => {
  const w = chain(6), e = ['e', 'e', 'e', 'e', 'e'], no = () => .99; expect(trip(w, 'p1', e, { rng: no })).toEqual({ end: 'p6', from: 'p5', dir: 'e', met: false, held: false, past: 4 });
  let n = 0; expect(trip(w, 'p1', e, { each: .1, rng: () => ++n === 3 ? .05 : .5 })).toMatchObject({ end: 'p4', from: 'p3', met: true, past: 2 }); n = 0; trip(w, 'p1', e, { rng: () => { n++; return .5; } }); expect(n).toBe(4);   // four places between, the goal itself is none
  expect(trip(w, 'p1', e, { rng: no, busy: id => id === 'p3' })).toMatchObject({ end: 'p3', met: false, held: true }); expect(trip(w, 'p1', e, { rng: no, busy: id => id === 'p6' }).end).toBe('p6'); expect(trip(w, 'p1', ['e', 'n'], { rng: no })).toBeNull(); expect(trip(w, 'p1', e, { each: 0, rng: () => 0 }).end).toBe('p6');
  expect([1, 3, 6].map(k => Math.round(tripRisk(k, .1) * 100))).toEqual([10, 27, 47]); let hit = 0, seed = 7; const rng = () => (seed = seed * 48271 % 2147483647) / 2147483647; for (let i = 0; i < 4000; i++) if (trip(w, 'p1', e, { rng }).met) hit++; expect(Math.abs(hit / 4000 - tripRisk(4, .1))).toBeLessThan(.03);
  const g = r => ({ allow: { trips: r } }); expect(isTrip({}, ['e', 'e', 'e'])).toBe(false); expect(isTrip({}, ['e', 'e', 'e', 'e'])).toBe(true); expect(isTrip(g('walk'), e)).toBe(false); expect([tripOdds({}), tripOdds(g('five')), tripOdds(g('safe'))]).toEqual([.1, .2, 0]);
});
test('@quick MD-270: the line on the world map follows the ways of a quick trip', () => {
  const w = chain(5), world = { places: Object.fromEntries(Object.values(w.nodes).map(n => [n.id, { id: n.id, at: n.at, ways: n.taken.map(dir => ({ dir, taken: true })) }])) };
  expect(between([{ id: 'p1' }, { id: 'p2' }, { id: 'p5', i: 9 }, { id: 'p4' }], world).map(s => s.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p4']); expect(between([], world)).toEqual([]);
});

/** A party at the east end of five places in a row, all known and quiet; they stand still until something is asked. */
const table = async (app, page, w = 390) => {
  await page.setViewportSize({ width: w, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async () => {
    const t = window.__pdTable, S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), E = await import('/src/table/encpane.js'), no = (id, x) => T.tableOf(id).list.findIndex(e => e.id === x) + 1, wait = f => new Promise(r => { const i = setInterval(() => { if (f()) { clearInterval(i); r(); } }, 30); });
    localStorage.setItem('md.table.decide.' + t.meta.roomId, 'manual'); t.submit('g/allowset', { refill: 'never', feats: 'off', story: 'off' }); t.submit('g/mode', { pace: 'ludicrous' });
    for (let i = 0; i < 5; i++) { const was = t.view().game.map, J = await import('/src/table/journey.js'), by = i ? { dir: 'e' } : null; if (by) J.edgeWay(t, 'e'); const from = by && J.nextBy(t, 'e'), rolls = { ...T.rollAll(), size: 1, place: no('place', 'forest'), trouble: no('trouble', 'welcome'), arrive: by ? 'w' : null, via: by ? { from: from.from, dir: 'e' } : null };
      S.beginScene(t, t.view().game, rolls); await wait(() => t.view().game.map && t.view().game.map !== was && !E.arriving() && t.view().game.enc && t.view().game.world && Object.keys(t.view().game.world.places).length === i + 1); }
    window.__told = []; t.on('state', () => { for (const e of t.view().game.events || []) if (e.w && !window.__told.includes(e.w)) window.__told.push(e.w); });
  });
};
const here = page => page.evaluate(async () => (await import('/src/table/journey.js')).loadWorld(window.__pdTable).here), told = page => page.evaluate(() => window.__told.join('|'));
const sheet = page => page.locator('[data-sheet="world"]'), look = async (page, id) => { await page.locator('[data-worldbtn]').click(); await sheet(page).locator(`[data-place="${id}"]`).click(); };
test('MD-270: "Travel here" says what it skips and what it risks; they are there in one go; three places away it is still a walk', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page, 320); expect(await here(page)).toBe('p5'); await page.evaluate(() => window.__pdTable.submit('g/allowset', { trips: 'safe', refill: 'never', feats: 'off', story: 'off' }));
  await look(page, 'p2'); await expect(sheet(page).locator('[data-send]')).toHaveText(/Go here/); await expect(sheet(page).locator('[data-trip]')).toHaveCount(0); await sheet(page).locator('[data-wmback]').click();
  await sheet(page).locator('[data-place="p1"]').click(); await expect(sheet(page).locator('[data-trip]')).toHaveText('It skips the 3 places between.'); await page.evaluate(() => window.__pdTable.submit('g/allowset', { trips: 'ten', refill: 'never', feats: 'off', story: 'off' })); await expect(sheet(page).locator('[data-trip]')).toContainText('About 1 chance in 4'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/travel-320.png` });
  for (const b of ['[data-send]', '[data-sendwalk]']) expect((await sheet(page).locator(b).boundingBox()).height).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { trips: 'safe', refill: 'never', feats: 'off', story: 'off' })); await sheet(page).locator('[data-send]').click(); await expect.poll(() => here(page), { timeout: 40000 }).toBe('p1');
  const t = await told(page); expect(t).toContain('They pass 3 places they know'); await expect.poll(() => told(page)).toContain('The party has come to the forest'); expect(t.match(/The party moves on/g)).toHaveLength(1);
});
test('MD-270: held up on the way: they stand in that place with enemies about, and the order still holds', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); await page.evaluate(async () => { const t = window.__pdTable, was = Math.random; window.__rand = was; const J = await import('/src/table/journey.js'), M = await import('/src/map/mappane.js'); window.__seen = 0;
    const sub = t.submit; t.submit = (k, d) => { const r = sub.call(t, k, d); if (k === 'g/elog' && /moves on/.test(d.text || '')) { const key = Object.keys(localStorage).find(x => x.startsWith('md.table.world.')), w = JSON.parse(localStorage.getItem(key)); w.recs.p3.local.staged = { 'm:Goblin 1': { x: 6, y: 6, sz: 1, auto: true } }; localStorage.setItem(key, JSON.stringify(w)); } return r; }; });   // somebody was left standing there
  await look(page, 'p1'); await sheet(page).locator('[data-send]').click(); await expect.poll(() => told(page), { timeout: 40000 }).toContain('They are held up on the way, here: forest'); await expect.poll(async () => (await page.evaluate(() => window.__told)).some(x => x.includes('held up'))).toBe(true);
  const r = await page.evaluate(() => ((window.__pdTable.view().game.orders || {}).place || {}).id); expect(r).toBe('p1');
});
test('MD-270: a meeting on the way: the place they are pulled into has new enemies, whatever the rule for places left behind', async ({ app, page }) => {
  test.setTimeout(120000); await table(app, page); const r = await page.evaluate(async () => {
    const t = window.__pdTable, J = await import('/src/table/journey.js'), S = await import('/src/table/scenepane.js'), E = await import('/src/table/encpane.js'), M = await import('/src/map/mappane.js'); const far = J.takeTrip(t, ['w', 'w', 'w', 'w'], () => .05);
    S.beginNext(t, t.view().game, null, 'e', true, far); const end = Date.now() + 15000; while (Date.now() < end && (E.arriving() || !t.view().game.enc)) await new Promise(r => setTimeout(r, 30)); return { far: [far.end, far.met, far.past], here: J.loadWorld(t).here, foes: M.hiddenLeft(t) + Object.keys(t.view().game.pos).filter(k => k[0] === 'm').length }; });
  expect(r.far).toEqual(['p4', true, 0]); expect(r.here).toBe('p4'); expect(r.foes).toBeGreaterThan(0);
});
