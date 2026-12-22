// v5.2e: map background image. Pure transfer logic (chunks, hash check, caps, reducer allow-list), then two pages: the DM picks a picture,
// it reaches the player by whisper (never the op log), and the player's own cache is separate so the transfer is really exercised.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';
import * as bgm from '../src/map/bg.js';
import { game } from '../src/table/pd-game.js';
import { projectMap } from '../src/table/project.js';
import { makeMap, encode } from '../src/map/grid.js';


test('chunked transfer reassembles in any order and rejects a bad hash, a forged chunk and an oversize image', async () => {
  const url = 'data:image/png;base64,' + 'QUJD'.repeat(20000), hash = await bgm.hashOf(url), parts = bgm.chunks(url);
  expect(parts.length).toBeGreaterThan(2);
  let got = null;
  for (const i of [...parts.keys()].reverse()) got = (await bgm.take({ hash, i, n: parts.length, data: parts[i] })) || got;
  expect(got).toBe(url); expect(bgm.ready.has(hash)).toBe(true);
  bgm.forget(hash);
  const bad = await bgm.hashOf(url + 'x'); let r = null;
  for (let i = 0; i < parts.length; i++) r = await bgm.take({ hash: bad, i, n: parts.length, data: parts[i] });
  expect(r).toBeNull(); expect(bgm.ready.has(bad)).toBe(false);
  expect(await bgm.take({ hash, i: 0, n: 9999, data: 'x' })).toBeNull();
  expect(await bgm.take({ hash: 'zz', i: 0, n: 1, data: 'x' })).toBeNull();
  expect(bgm.isImageUrl('data:text/html;base64,AAAA')).toBe(false);
  expect(bgm.isImageUrl('data:image/png;base64,' + 'A'.repeat(bgm.CAP))).toBe(false);
});

test('g/map keeps only a valid {hash,w,h}; projectMap carries it and drops junk', () => {
  const full = { ...makeMap(4, 4), unrevealed: [], secret: [], label: 'x', bg: { hash: 'a'.repeat(32), w: 800, h: 600, bytes: 'LEAK' } };
  const p = projectMap(full); expect(p.bg).toEqual({ hash: 'a'.repeat(32), w: 800, h: 600 });
  let g = game.init({ id: 'p' }); g = game.reduce({ ...g, dm: 'dm' }, { k: 'g/map', a: 'dm', d: p }, { host: 'dm' });
  expect(g.map.bg).toEqual(p.bg);
  const g2 = game.reduce({ ...g, dm: 'dm' }, { k: 'g/map', a: 'dm', d: { enc: encode(makeMap(4, 4)), bg: { hash: '<script>', w: 1, h: 1 } } }, { host: 'dm' });
  expect(g2.map.bg).toBeUndefined();
  expect(projectMap({ ...full, bg: { hash: 'nope' } }).bg).toBeUndefined();
});

test('the DM picks a picture and the player receives it by whisper, never in the log', async ({ app, page, context }) => {
  await context.addInitScript(() => { if (!window.__pdBgDb) window.__pdBgDb = 'pd-bg-' + Math.random().toString(36).slice(2); });   // each page its own cache
  const b = await twoPlayers(app, page, context);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#3b5a2a'; x.fillRect(0, 0, 800, 800); x.fillStyle = '#b08a4a'; x.fillRect(160, 160, 480, 480); x.fillStyle = '#fff'; x.font = '60px sans-serif'; x.fillText('Cellar', 300, 420); return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('#tabledrawer input[aria-label="Map picture"]').setInputFiles({ name: 'cellar.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  await until(b, () => !!window.__pdTable.view().game.map.bg);
  const hash = await b.evaluate(() => window.__pdTable.view().game.map.bg.hash);
  await until(b, h => import('/src/map/bg.js').then(m => m.ready.has(h)), hash);   // arrived by whisper
  const log = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game));
  expect(log).not.toContain('data:image'); expect(log.length).toBeLessThan(60000);
  await page.waitForTimeout(400);
  await b.screenshot({ path: 'test-results/shots/map-bg-player.png' });
  await page.screenshot({ path: 'test-results/shots/map-bg-dm.png' });
});

test('replay: a map tap is recorded as a cell step (not a pixel tap) and the runner replays it onto the same cell', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.evaluate(() => window.__pd.rec.start());
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' });
  await page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: 3 * 40 + 20, y: 1 * 40 + 20 }));
  const steps = await page.evaluate(() => window.__pd.rec.steps());
  const cells = steps.filter(s => s.k === 'cell');
  expect(cells.length).toBe(1); expect(cells[0].v).toEqual([3, 1]);
  expect(steps.some(s => s.k === 'tap' && /Map/.test(s.tgt))).toBe(false);
  expect(await page.evaluate(t => !!window.__pd.resolveTarget(t), cells[0].tgt)).toBe(true);
  // the runner's click math lands on the same cell
  const pos = await page.evaluate(() => { const e = document.querySelector('#tabledrawer canvas'), r = e.getBoundingClientRect(); return { x: (3 + .5) * r.width / +e.dataset.w, y: (1 + .5) * r.height / +e.dataset.h }; });
  const want = (await on(page.locator('#tabledrawer canvas'), { x: 140, y: 60 })).position; expect(pos.x).toBeCloseTo(want.x, 1); expect(pos.y).toBeCloseTo(want.y, 1);
});

test('hidden tokens: a staged token is DM-local until Reveal; tokens in unknown fog are not seen by players', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' });
  await page.getByLabel('Place hidden').check();
  await page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: 2 * 40 + 20, y: 2 * 40 + 20 }));
  await page.waitForTimeout(800);
  expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(0);   // nothing in the log
  expect(await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos).length)).toBe(0);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('pd.table.map.' + window.__pdTable.meta.roomId)).staged).length)).toBe(1);
  await page.screenshot({ path: 'test-results/shots/map-hidden-staged.png' });
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: 2 * 40 + 20, y: 2 * 40 + 20 }));
  await page.getByRole('button', { name: 'Reveal token' }).click();
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('pd.table.map.' + window.__pdTable.meta.roomId)).staged).length)).toBe(0);
});

test('seen(): a token is hidden from players only when its whole footprint is unknown fog', async () => {
  const { seen } = await import('../src/map/grid.js'); const m = makeMap(4, 4); m.cells = m.cells.map(() => 'u'); m.cells[0] = 'o';
  expect(seen(m, { x: 3, y: 3, sz: 1 })).toBe(false); expect(seen(m, { x: 0, y: 0, sz: 1 })).toBe(true); expect(seen(m, { x: 0, y: 0, sz: 2 })).toBe(true); expect(seen(m, { x: 2, y: 2, sz: 2 })).toBe(false);
});
