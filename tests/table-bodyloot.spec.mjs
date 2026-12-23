// PD-469: search the body. What is found by kind of monster, who may search, once each, nothing about it before the search; bots search after a fight.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { bodyLoot, kindOf, NOTHING } from '../src/table/bodyloot.js';
import { parseLoot } from '../src/table/loot.js';
import { cleanAllow } from '../src/table/allow.js';
import { capture, restoreOp } from '../src/table/snapshot.js';
import { makeMap, encode } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { twoPlayers, until, createMap, openSheet, closeSheet, fullAuto, randomIntoParty } from './helpers/table.mjs';

const seeded = n => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const mon = name => P.monsters.find(m => m.name === name);
const many = (m, o = {}) => Array.from({ length: 400 }, (_, i) => bodyLoot(m, seeded(i + 7), o));

test('@quick PD-469 what is found goes with the kind of monster and its challenge rating', () => {
  const gob = many(mon('Goblin')), all = gob.flatMap(r => r.found);
  expect(all.some(x => / (cp|sp|gp|pp)$/.test(x))).toBe(true); expect(all).toContain('a scimitar'); expect(all).toContain('a shortbow'); expect(all.some(x => /potion of healing/.test(x))).toBe(true);
  expect(gob.filter(r => !r.found.length).length).toBeGreaterThan(20);
  const wolf = many(mon('Wolf')); expect(wolf.filter(r => !r.found.length).length).toBeGreaterThan(150); expect(wolf.flatMap(r => r.found).every(x => !/\b\d+ (cp|sp|gp|pp)\b/.test(x))).toBe(true); expect(wolf.some(r => r.found.length)).toBe(true);
  for (const n of ['Skeleton', 'Animated Armor', 'Gray Ooze']) expect(many(mon(n)).filter(r => !r.found.length).length, n).toBeGreaterThan(220);
  for (const [m, o] of [[mon('Adult Red Dragon'), {}], [mon('Goblin'), { leader: true }]]) expect(many(m, o).every(r => r.found.length >= 1), m.name).toBe(true);
  const coin = (l, u) => l.flatMap(r => r.found).map(x => new RegExp(`^(\\d+) ${u}$`).exec(x)).filter(Boolean).map(x => +x[1]);
  expect(Math.max(...coin(gob, 'gp'))).toBeLessThanOrEqual(20); expect(Math.min(...coin(many(mon('Adult Red Dragon')), 'gp'))).toBeGreaterThanOrEqual(1000);
  for (const r of [...gob, ...wolf]) for (const x of r.found) expect(parseLoot(x), x).toBeTruthy();
  expect(many(mon('Adult Red Dragon'))[0].found[0]).toMatch(/^an adult red dragon (scale|tooth)$/);
  expect(NOTHING.length).toBeGreaterThanOrEqual(8); expect(new Set(gob.filter(r => !r.found.length).map(r => r.line)).size).toBeGreaterThan(4);
  expect(bodyLoot(null, seeded(1)).found.length).toBeLessThanOrEqual(1); expect(kindOf({ type: 'swarm of Tiny beasts' })).toBe('beast'); expect(kindOf({ type: 'humanoid (orc)' })).toBe('humanoid');
});

/* ---- the reducer ---- */
const map = makeMap(10, 8), enc = encode(map), ctx = { host: 'dm', isActive: () => true };
let seq = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq }, ctx);
function fight(rule) {
  let g = red(game.init(), 'g/map', { enc, label: 'One' });
  for (const [uid, cid] of [['u1', 'a'], ['u2', 'b']]) g = red(g, 'g/card', { card: { cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30 } }, uid);
  if (rule) g = red(g, 'g/allowset', { on: false, body: rule });
  g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'c:b', x: 3, y: 1 }); g = red(g, 'g/place', { key: 'm:Goblin 1', x: 2, y: 2 }); g = red(g, 'g/place', { key: 'm:Goblin 2', x: 7, y: 6 });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'c:b', total: 10 }, { key: 'm:Goblin 1', total: 5 }, { key: 'm:Goblin 2', total: 1 }] });
}

test('@quick PD-469 a fallen monster leaves a body; searching it: next to it, once, the action in a fight, free after', () => {
  let g = red(fight(), 'g/down', { key: 'm:Goblin 1' });
  expect(g.bodies).toEqual([{ id: expect.any(String), key: 'm:Goblin 1', x: 2, y: 2, sz: 1, n: 1 }]);
  const id = g.bodies[0].id;
  expect(red(g, 'g/search', { id, key: 'c:b' }, 'u2'), 'not their turn').toBe(g);
  expect(red(g, 'g/search', { id, key: 'c:a' }, 'u2'), 'not their character').toBe(g);
  const s = red(g, 'g/search', { id, key: 'c:a' }, 'u1'); expect(s.enc.acts['c:a'].action).toBe(true); expect(s.bodies[0].ask).toMatchObject({ key: 'c:a' });
  expect(JSON.stringify(s.bodies), 'nothing about what is in it').not.toMatch(/found|gp|potion/);
  const s2 = red(red(s, 'g/endturn', {}), 'g/search', { id, key: 'c:b' }, 'u2'); expect(s2.bodies[0].ask.key, 'the second asker is too late').toBe('c:a');
  expect(red(s, 'g/searched', { id, req: s.bodies[0].ask.id, found: ['4 sp'] }, 'u1'), 'only the DM says what is there').toBe(s);
  const d = red(s, 'g/searched', { id, req: s.bodies[0].ask.id, found: ['4 sp', 'a scimitar'] });
  expect(d.bodies[0]).toMatchObject({ done: true }); expect(d.bodies[0].ask).toBeUndefined();
  expect(d.fx.map(f => [f.key, f.kind, f.label])).toEqual([['c:a', 'item', '4 sp'], ['c:a', 'item', 'a scimitar']]); expect(new Set(d.fx.map(f => f.id)).size).toBe(2);
  expect(d.events.at(-1)).toMatchObject({ k: 'loot', a: 'c:a', w: 'searches Goblin 1: 4 sp and a scimitar' });
  expect(red(d, 'g/searched', { id, req: s.bodies[0].ask.id, found: ['4 sp'] }), 'a repeated op adds nothing').toBe(d);
  expect(red(d, 'g/search', { id, key: 'c:a' })).toBe(d);
  let after = red(g, 'g/down', { key: 'm:Goblin 2' }); expect(after.enc.phase).toBe('free'); expect(after.bodies).toHaveLength(2);
  expect(red(after, 'g/search', { id: after.bodies[1].id, key: 'c:a' }, 'u1'), 'too far').toBe(after);
  after = red(after, 'g/search', { id, key: 'c:b' }, 'u2'); expect(after.bodies[0].ask.key).toBe('c:b'); expect((after.enc.acts['c:b'] || {}).action).toBeFalsy();
  const on = { ...red(red(g, 'g/down', { key: 'm:Goblin 2' }), 'g/search', { id: 'x', key: 'c:a' }) }; on.pos = { ...on.pos, 'c:b': { ...on.pos['c:b'], x: 2, y: 2 } };
  expect(red(on, 'g/search', { id, key: 'c:b' }, 'u2').bodies[0].ask.key, 'standing on it').toBe('c:b');
  const paused = red(on, 'g/pause', { on: true }); expect(red(paused, 'g/search', { id, key: 'c:b' }, 'u2')).toBe(paused);
  const nothing = red(after, 'g/searched', { id, req: after.bodies[0].ask.id, found: [], line: 'lint.' }); expect(nothing.fx).toEqual(after.fx); expect(nothing.events.at(-1).w).toBe('searches Goblin 1: lint.');
});

test('@quick PD-469 fled monsters and unseen ones leave none; house rule; new scene and map clear; a snapshot holds them', () => {
  expect(red(fight(), 'g/down', { key: 'm:Goblin 1', fled: true }).bodies).toEqual([]);
  let dark = fight(); dark = { ...dark, map: { ...dark.map, cells: dark.map.cells.map((c, i) => i === 22 ? 'u' : c) } };
  expect(red(dark, 'g/down', { key: 'm:Goblin 1' }).bodies).toEqual([]);
  expect(cleanAllow({}).body).toBe('on'); expect(cleanAllow({ body: 'free' }).body).toBe('free'); expect(cleanAllow({ body: 'x' }).body).toBe('on');
  const off = red(fight('off'), 'g/down', { key: 'm:Goblin 1' }); expect(red(off, 'g/search', { id: off.bodies[0].id, key: 'c:a' })).toBe(off);
  let free = red(fight('free'), 'g/down', { key: 'm:Goblin 1' }); free = red(free, 'g/search', { id: free.bodies[0].id, key: 'c:a' }); expect(free.bodies[0].ask).toBeTruthy(); expect((free.enc.acts['c:a'] || {}).action).toBeFalsy();
  const g = red(fight(), 'g/down', { key: 'm:Goblin 1' });
  expect(red(g, 'g/leave', {}).bodies).toEqual([]); expect(red(g, 'g/map', { enc, label: 'One' }).bodies).toHaveLength(1); expect(red(g, 'g/map', { enc, label: 'One', fresh: true }).bodies).toEqual([]);
  const snap = JSON.parse(JSON.stringify(capture(red(g, 'g/search', { id: g.bodies[0].id, key: 'c:a' })))), back = red(red(g, 'g/leave', {}), 'g/restore', restoreOp(snap));
  expect(back.bodies).toEqual(g.bodies);
});

test('PD-469 a player searches on a phone: the DM is asked, nothing is known before, the find is on the sheet once', async ({ app, page, context }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 390, height: 700 });
  await page.addInitScript(() => { localStorage.setItem('pd.table.automon', '0'); });
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 700 });
  const cid = await b.evaluate(() => localStorage.getItem('pd.table.cid'));
  await b.evaluate(c => window.__pd.charOps.edit(c, { items: [], purse: undefined }), cid);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/allowset', { on: true, secs: 0, rules: { object: { free: 'wait', fight: 'wait' } } }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin 1', x: 2, y: 1 }); t.submit('g/enc', {});
    t.submit('g/init', { rolls: [{ key: 'm:Goblin 1', total: 20 }, { key: 'c:' + c, total: 1 }] }); t.submit('g/down', { key: 'm:Goblin 1' }); }, cid);
  await until(b, () => window.__pdTable.view().game.bodies.length === 1 && window.__pdTable.view().game.enc.phase === 'free');
  const state = await b.evaluate(() => JSON.stringify(window.__pdTable.view().game)); expect(state).not.toMatch(/scimitar|potion|\d+ (cp|sp|gp|pp)\b/i);
  const btn = b.locator('#tabledrawer').getByRole('button', { name: 'Search the body' }).first(); await expect(btn).toBeVisible();
  expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(40);
  await b.screenshot({ path: 'test-results/shots/pd469-player-390.png' });
  await page.evaluate(() => { Math.random = (() => { let n = 5; return () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648); })(); });
  await btn.click(); await until(page, () => (window.__pdTable.view().game.decl || []).length === 1);
  expect(await page.evaluate(() => [window.__pdTable.view().game.bodies[0].done, window.__pdTable.view().game.bodies[0].ask])).toEqual([undefined, undefined]);
  await page.locator('#tabledrawer').getByRole('button', { name: /^Allow/ }).first().click();
  await until(b, () => window.__pdTable.view().game.bodies[0].done === true);
  await until(b, () => window.__pdTable.view().game.fx.every(f => f.kind !== 'item'));
  const have = () => b.evaluate(c => { const x = window.__pd.charOps.find(c); return JSON.stringify([x.items.map(i => i.name), x.purse || null]); }, cid);
  const ev = await b.evaluate(() => window.__pdTable.view().game.events.at(-1)); expect(ev).toMatchObject({ k: 'loot', a: 'c:' + cid }); expect(ev.w).toMatch(/^searches Goblin 1: /);
  const first = await have(); await b.waitForTimeout(1500); expect(await have()).toBe(first);
  await expect(b.locator('#tabledrawer').getByRole('button', { name: 'Search the body' })).toHaveCount(0);
  await b.screenshot({ path: 'test-results/shots/pd469-player-found-390.png' });
});

test('PD-469 solo: after a fight the bots walk to the bodies and search them, then nothing is left', async ({ app, page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: 1280, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '1'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/autoplay', { cid: c, on: true }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Goblin 1', x: 7, y: 6 }); t.submit('g/enc', {});
    t.submit('g/init', { rolls: [{ key: 'm:Goblin 1', total: 20 }, { key: 'c:' + c, total: 1 }] }); t.submit('g/down', { key: 'm:Goblin 1' }); }, cid);
  await page.waitForFunction(() => window.__pdTable.view().game.bodies[0]?.done === true, null, { timeout: 45000 });
  expect(await page.evaluate(() => window.__pdTable.view().game.events.filter(e => /^searches /.test(e.w || '')).length)).toBe(1);
  await openSheet(page, 'log'); await page.screenshot({ path: 'test-results/shots/pd469-solo.png' });
});

test('PD-469 on the turn it fell: a body under the token, the action is used, once through a reload; Undo gives it back and it holds the same', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 1280, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11&freshplay' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable; window.__pd.charOps.edit(c, { items: [], purse: undefined }); t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 }); t.submit('g/place', { key: 'm:Adult Red Dragon 1', x: 3, y: 1, sz: 3 }); t.submit('g/place', { key: 'm:Goblin 1', x: 8, y: 8 }); t.submit('g/enc', {});
    t.submit('g/init', { rolls: [{ key: 'c:' + c, total: 20 }, { key: 'm:Goblin 1', total: 2 }, { key: 'm:Adult Red Dragon 1', total: 1 }] }); t.submit('g/down', { key: 'm:Adult Red Dragon 1' }); }, cid);
  const have = () => page.evaluate(c => { const x = window.__pd.charOps.find(c); return JSON.stringify([x.items.map(i => i.name + ' ' + i.uses).sort(), Object.entries(x.purse || {}).filter(([, n]) => n)]); }, cid), bare = await have();
  const g = () => page.evaluate(() => { const g = window.__pdTable.view().game; return { n: g.bodies.length, done: !!g.bodies[0].done, ask: !!g.bodies[0].ask, acts: g.enc.acts, fx: g.fx.filter(f => f.kind === 'item').length, log: g.events.filter(e => /^searches /.test(e.w || '') && !e.gone).map(e => e.w) }; });
  const search = page.locator('#tabledrawer [data-palette]').getByRole('button', { name: /Search the body/ });
  await closeSheet(page); await page.locator('#tabledrawer [data-now]').getByRole('button', { name: /More/ }).click(); await expect(search).toBeEnabled(); await page.screenshot({ path: 'test-results/shots/pd469-fight-1280.png' });
  await search.click(); await expect.poll(async () => (await g()).done).toBe(true); await expect.poll(async () => (await g()).fx).toBe(0);
  const one = await g(), got = await have(); expect(got).not.toBe(bare); expect(one.acts['c:' + cid].action).toBe(true); expect(one.log).toHaveLength(1);
  await page.screenshot({ path: 'test-results/shots/pd469-fight-found-1280.png' });
  await page.locator('#tabledrawer [data-undo]').click();
  await expect.poll(async () => (await g()).done).toBe(false); await expect.poll(have).toBe(bare); const back = await g(); expect([back.ask, (back.acts['c:' + cid] || {}).action || false, back.log.length]).toEqual([false, false, 0]);
  await page.evaluate(c => { const t = window.__pdTable; t.submit('g/search', { id: t.view().game.bodies[0].id, key: 'c:' + c }); }, cid);
  await expect.poll(async () => (await g()).done).toBe(true); await expect.poll(have).toBe(got); expect((await g()).log).toEqual(one.log);
  await page.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('game_table/v1')).ops.some(o => JSON.stringify(o).includes('g/searched')); } catch { return false; } });
  await page.reload(); await expect(page.locator('body')).not.toHaveClass(/design/, { timeout: 15000 }); await page.click('#partybtn');
  await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready && !!window.__pdTable.view().game.map, null, { timeout: 15000 }); await page.waitForTimeout(2000);
  expect(await have()).toBe(got); expect((await g()).fx).toBe(0);
  await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-allowset] summary').click(); await expect(page.locator('#tabledrawer select[aria-label="Searching bodies"]')).toBeVisible(); await page.screenshot({ path: 'test-results/shots/pd469-rule-1280.png' });
});
