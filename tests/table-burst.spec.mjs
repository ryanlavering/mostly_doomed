// PD-371: a monster with a death effect: the area is laid by itself and resolves like a spell's; only a person's own save is asked for.
import { test, expect } from './helpers/app.mjs';
import { DEATHS, areaFor, newDeaths, sentence, takes, deathOf } from '../src/table/burst.js';
import { targets, clean } from '../src/map/template.js';
import { gap } from '../src/table/range.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { until, randomIntoParty } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';

test('@quick every listed monster is in the pack, and numbered copies are found', () => {
  for (const n of Object.keys(DEATHS)) expect(P.monsters.some(m => m.name === n), n).toBe(true);
  expect(deathOf('Magmin 2').dc).toBe(11); expect(deathOf('Goblin 1')).toBeNull();
  expect(sentence(DEATHS.Magmin)).toBe('Each creature within 10 ft makes a DC 11 Dexterity save: 2d6 fire damage on a failure, half on a success.');
  expect(sentence(DEATHS['Dust Mephit'])).toMatch(/DC 10 Constitution save: blinded/);
});
test('@quick the area is every cell within the distance, for each size and at the map edges', () => {
  for (const [p, e] of [[{ x: 9, y: 9, sz: 1 }, DEATHS.Magmin], [{ x: 0, y: 0, sz: 1 }, DEATHS.Magmin], [{ x: 19, y: 19, sz: 1 }, DEATHS.Magmin], [{ x: 1, y: 7, sz: 1 }, DEATHS['Ice Mephit']], [{ x: 8, y: 8, sz: 3 }, DEATHS.Balor], [{ x: 0, y: 9, sz: 3 }, DEATHS.Balor], [{ x: 9, y: 9, sz: 2 }, DEATHS.Magmin]]) {
    const pos = {}, want = []; for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const c = { x, y, sz: 1 }, k = `m:${x},${y}`; pos[k] = c; const inside = x >= p.x && x < p.x + p.sz && y >= p.y && y < p.y + p.sz; if (inside || gap(c, p) <= e.r) want.push(k); }
    const t = clean(areaFor(p, e), 20, 20); expect(t, JSON.stringify(p)).not.toBeNull(); expect(targets(t, pos)).toEqual(want.sort());
  }
});
test('@quick a death is announced once, not for one already dead at first sight, and again after a restore', () => {
  const seen = {}, row = (n, cur) => ({ name: n, hp: { cur, max: 9 } });
  expect(newDeaths([row('Magmin 1', 9), row('Magmin 2', 0), row('Goblin', 0)], seen)).toEqual([]);
  expect(newDeaths([row('Magmin 1', 0), row('Magmin 2', 0)], seen)).toEqual(['Magmin 1']); expect(newDeaths([row('Magmin 1', 0)], seen)).toEqual([]);
  newDeaths([row('Magmin 1', 9)], seen); expect(newDeaths([row('Magmin 1', 0)], seen)).toEqual(['Magmin 1']);
  expect([takes(DEATHS.Magmin, 7, true), takes(DEATHS.Magmin, 7, false), takes(DEATHS['Steam Mephit'], 7, true)]).toEqual([3, 7, 0]);
});
const LAND = `async rows => { const pd = window.__pd, t = window.__pdTable, { encode, makeMap } = await import('/src/map/grid.js'); pd.bag.init = { round: 1, turn: 0, rows: rows.map(([name, , , hp]) => ({ name, ac: 12, hp: { cur: hp, max: hp } })) };
  t.submit('g/map', { enc: encode(makeMap(20, 12)) }); for (const [name, x, y] of rows) t.submit('g/place', { key: 'm:' + name, x, y, sz: 1 }); }`;
const land = (page, rows) => page.evaluate(`(${LAND})(${JSON.stringify(rows)})`);
test('a Magmin dies: who is near rolls and is hurt, once, with nothing to tap', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible(); await until(page, () => window.__pdTable);
  await page.evaluate(() => window.__pdTable.start('Dana')); await until(page, () => window.__pdTable.view().ready && window.__pdTable.view().game.dm);
  await land(page, [['Magmin 1', 5, 5, 9], ['Ogre 1', 7, 5, 59], ['Goblin 1', 12, 5, 7]]);
  await until(page, () => window.__pdTable.view().game.pos['m:Goblin 1']); await page.waitForTimeout(1500);   // the poll has to see it alive
  await page.evaluate(() => { window.__laid = 0; const t = window.__pdTable, was = t.submit.bind(t); t.submit = (k, d) => { if (k === 'g/tpl') window.__laid++; return was(k, d); }; window.__pd.bag.init.rows[0].hp.cur = 0; });
  await until(page, () => window.__pd.bag.init.rows[1].hp.cur < 59 && !window.__pdTable.view().game.tpl.length); await page.waitForTimeout(3000);
  const hp = await page.evaluate(() => window.__pd.bag.init.rows.map(r => r.hp.cur)); expect(hp[1]).toBeGreaterThanOrEqual(47); expect(hp[1]).toBeLessThanOrEqual(58); expect(hp[2]).toBe(7); expect(await page.evaluate(() => window.__laid)).toBe(1);
});

// The owner, 2026-12-23: "When a steam mephit died 3 of the party were in its range, but i couldn't figure out how to do the save rolls."
test('Just me, a Steam Mephit among three of the party: bots roll by themselves, the one played by hand is asked, and the fight ends', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click(); await until(page, () => window.__pdTable.view().ready);
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, n => Object.keys(window.__pdTable.view().game.cards).length === n, i + 1); }
  const cids = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).map(c => c.card.cid));
  await page.evaluate(c => { for (const id of c) window.__pd.charOps.edit(id, { hp: { max: 60, cur: 60 } }); window.__pd.save(); }, cids);
  await land(page, [['Steam Mephit 1', 5, 5, 21]]);
  await page.evaluate(c => { const t = window.__pdTable; c.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 4 + i, y: 6 })); t.submit('g/autoplay', { cid: c[0], on: false }); }, cids);
  await until(page, () => Object.keys(window.__pdTable.view().game.pos).length === 4); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await page.evaluate(c => window.__pdTable.submit('g/init', { rolls: [...c.map((id, i) => ({ key: 'c:' + id, total: 20 - i })), { key: 'm:Steam Mephit 1', total: 5 }] }), cids);
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  await page.evaluate(async () => { const { changeHp } = await import('/src/table/hppane.js'), t = window.__pdTable; changeHp(t, t.view().game, 'm:Steam Mephit 1', 'damage', 99, window.__pd, true); });
  const card = page.locator('#tabledrawer [data-key^="tpl:"]'), saves = () => page.evaluate(() => { const x = window.__pdTable.view().game.tpl[0]; return x ? Object.keys(x.saves).length : -1; });
  await expect(card).toContainText('Steam Mephit 1 bursts', { timeout: 15000 }); await expect(card.getByRole('button', { name: 'Roll save' })).toHaveCount(1); await expect(card.getByRole('button', { name: 'Roll save' })).toBeInViewport();
  await expect.poll(saves).toBe(2); await page.screenshot({ path: 'test-results/shots/burst-390x700.png' });
  await card.getByRole('button', { name: 'Roll save' }).click(); await until(page, () => !window.__pdTable.view().game.tpl.length && !(window.__pdTable.view().game.enc.burst || []).length);
  const told = await page.evaluate(() => window.__pdTable.view().game.events.filter(e => ['save', 'burn'].includes(e.k)).map(e => [e.t, Number.isInteger(e.d)])); expect(told.map(x => x[0]).sort()).toEqual(cids.map(c => 'c:' + c).sort()); expect(told.every(x => x[1]), 'each save says what was rolled').toBe(true);
  await expect(page.locator('#tabledrawer [data-decide="fight"]')).toContainText('The fight is over', { timeout: 15000 });   // only now, with who is hurt
});

/** tickBurst against a table that only writes down what is sent. */
const desk = async (roomId, g0, rows = []) => {
  const { tickBurst } = await import('../src/table/burstpane.js'), sent = [], d = { g: g0, sent, pd: { bag: { init: { rows } } } };
  d.t = { meta: { roomId }, emit() {}, submit: (k, x) => { sent.push([k, x]); return true; }, view: () => ({ game: d.g }) }; d.tick = () => tickBurst(d.t, d.g, true, d.pd); d.laid = () => sent.filter(x => x[0] === 'g/tpl').map(x => x[1]); d.done = () => sent.filter(x => x[0] === 'g/burst').map(x => x[1].name); return d;
};
const map = { w: 20, h: 20, cells: [] };
test('the last foe to die still bursts, though its token has left the map (a lone Magmin, run 10)', async () => {
  const row = { name: 'Magmin 1', hp: { cur: 9, max: 9 } }, d = await desk('lone', { map, pos: { 'm:Magmin 1': { x: 4, y: 4, sz: 1 } }, tpl: [] }, [row]);
  d.tick(); row.hp.cur = 0; d.g = { ...d.g, pos: {} }; d.tick(); d.tick(); expect(d.laid()).toHaveLength(1); expect(d.laid()[0]).toMatchObject({ ...areaFor({ x: 4, y: 4, sz: 1 }, DEATHS.Magmin), burst: 'Magmin 1', auto: true, save: 'dex', dc: 11, dmg: '2d6', half: true });
  const other = await desk('other', { map, pos: {}, tpl: [] }, [{ name: 'Magmin 2', hp: { cur: 0, max: 9 } }]); other.tick(); expect(other.laid()).toEqual([]);   // another table starts clean
});
test('a reload never lays a burst twice: one laid is only reported done, one not yet laid is laid', async () => {
  const at = { name: 'Magmin 3', x: 4, y: 4, sz: 1 }, enc = burst => ({ phase: 'free', down: { 'm:Magmin 3': true }, burst });
  const a = await desk('reload', { map, pos: {}, tpl: [], enc: enc([{ ...at, laid: true }]) }); a.tick(); expect(a.laid()).toEqual([]); expect(a.done()).toEqual(['Magmin 3']); a.tick(); expect(a.done()).toHaveLength(1);   // the table has not answered yet
  const b = await desk('reload2', { map, pos: {}, tpl: [], enc: enc([at]) }); b.tick(); expect(b.laid()).toHaveLength(1); b.g = { ...b.g, tpl: [{ id: 'x', burst: 'Magmin 3', hits: ['c:a'] }], enc: enc([{ ...at, laid: true }]) }; b.tick(); expect(b.done()).toEqual([]);   // still being rolled
  b.g = { ...b.g, tpl: [] }; b.tick(); expect(b.done()).toEqual(['Magmin 3']); b.g = { ...b.g, enc: enc([]) }; b.tick(); expect([b.laid().length, b.done().length]).toEqual([1, 1]);
});
// Run 12, friction 027: a restore had brought the Magmin back, and its real death would have used the old square.
test('a restore takes the death back, and the next death bursts on its own square', async () => {
  const row = { name: 'Magmin 4', hp: { cur: 5, max: 9 } }, fight = (x, y, dead) => ({ map, tpl: [], pos: { 'm:Magmin 4': { x, y, sz: 1 } }, enc: { phase: 'combat', down: dead ? { 'm:Magmin 4': true } : {}, burst: dead ? [{ name: 'Magmin 4', x, y, sz: 1 }] : [] } }), d = await desk('back', fight(9, 2), [row]);
  d.tick(); row.hp.cur = 0; d.g = fight(9, 2, true); d.tick(); expect(d.laid()).toHaveLength(1);
  row.hp.cur = 1; d.g = { ...fight(5, 4), restored: { at: 77 } }; d.tick(); d.tick(); expect(d.laid()).toHaveLength(1);
  row.hp.cur = 0; d.g = { ...fight(5, 4, true), restored: { at: 77 } }; d.tick(); expect(d.laid()).toHaveLength(2); expect(d.laid()[1]).toMatchObject(areaFor({ x: 5, y: 4, sz: 1 }, DEATHS.Magmin));
});
test('@quick a Dust Mephit blinds each one that fails, and only the DM can lay a burst', () => {
  let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 8)) }); for (const [cid, x] of [['a', 3], ['b', 5]]) { g = red(g, 'g/seat', { card: { cid, name: cid, cls: 'Fighter', hp: { cur: 9, max: 9 } } }); g = red(g, 'g/place', { key: 'c:' + cid, x, y: 3 }); }
  g = red(g, 'g/place', { key: 'm:Dust Mephit 1', x: 4, y: 3 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 10, y: 6 }); g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: ['c:a', 'c:b', 'm:Dust Mephit 1', 'm:Orc 1'].map((key, i) => ({ key, total: 20 - i })) });
  g = red(g, 'g/down', { key: 'm:Dust Mephit 1' }); expect(g.enc.burst).toHaveLength(1); const e = DEATHS['Dust Mephit'], area = { ...areaFor({ x: 4, y: 3, sz: 1 }, e), spell: 'Death Burst (Dust Mephit 1)', save: e.save, dc: e.dc, burst: 'Dust Mephit 1', auto: true, cond: e.mark, again: true };
  expect(red(g, 'g/tpl', { ...area, by: 'c:a' }, 'p1')).toBe(g);
  g = red(g, 'g/tpl', area); expect(g.enc.burst[0].laid).toBe(true); const id = g.tpl[0].id; expect(g.tpl[0].hits).toEqual(['c:a', 'c:b']);
  g = red(g, 'g/tplsave', { id, key: 'c:a', ok: false, n: 4 }); g = red(g, 'g/tplsave', { id, key: 'c:b', ok: true, n: 15 }); expect(Object.keys(g.enc.stance['c:a'].conds)).toEqual(['blinded']); expect(((g.enc.stance['c:b'] || {}).conds || {}).blinded).toBeUndefined();
});

test('@quick a captive in the area is named', async () => {
  const { captivesIn } = await import('../src/table/burstpane.js'), a = clean(areaFor({ x: 9, y: 3, sz: 1 }, DEATHS.Magmin), 20, 20), l = (x, y, kind = 'npc') => ({ id: 'q', x, y, kind, label: 'Odalys (bound)' });
  expect(captivesIn({ loot: [l(9, 5)] }, a)).toEqual(['Odalys']); expect(captivesIn({ loot: [l(9, 6)] }, a)).toEqual([]); expect(captivesIn({ loot: [l(9, 5, 'loot')] }, a)).toEqual([]);
});
