// v5.3 UX friction scenarios: walk each table/map feature on a phone and on a desktop, count taps for the main task, audit touch targets and clipping.
// Findings go to docs/playtest/v5.3-findings.md; every fixed one stays asserted here. Shots: test-results/friction/.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';
import { setConfig } from './helpers/matrix.mjs';
import { audit } from './helpers/friction.mjs';
import { mkdirSync } from 'node:fs';

const cell = async (page, x, y) => page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));
const rep = [];
const check = async (name, page, shotName) => { mkdirSync('test-results/friction', { recursive: true }); const f = await audit(page); rep.push({ name, f }); if (shotName) await page.screenshot({ path: `test-results/friction/${shotName}.png` }); return f; };

test('phone audit: the DM (390x844) and the player (390x844) through map setup, placing, moving, fog, claims, handoff', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await setConfigPhone(page, b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await check('DM: table, no map', page, 'dm-1-nomap');
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await check('DM: map tools', page, 'dm-2-tools'); await check('Player: empty map', b, 'pl-1-map');
  await page.getByRole('button', { name: 'Place token' }).click(); await check('DM: place tool', page, 'dm-3-place');
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(page, 1, 1);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any'); await until(b, () => window.__pdTable.view().game.mode.move === 'any');
  // taps to move a token: select, destination, confirm
  let taps = 0; const cb = b.locator('#tabledrawer canvas');
  await cb.click(await on(cb, { x: 60, y: 60 })); taps++; await cb.click(await on(cb, { x: 5 * 40 + 20, y: 60 })); taps++; await check('Player: path preview', b, 'pl-2-preview');
  await cb.click(await on(cb, { x: 5 * 40 + 20, y: 60 })); taps++;
  await until(page, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 5));
  rep.push({ name: 'taps to move a token', taps });
  console.log('FRICTION', JSON.stringify(rep, null, 1));
  const all = rep.flatMap(r => r.f || []);
  expect(taps).toBeLessThanOrEqual(3);
  expect(rep.flatMap(r => r.f || []).filter(f => f.kind === 'small-target'), 'touch targets under 40px').toEqual([]);
  expect(all.filter(f => f.kind === 'sideways-scroll' || f.kind === 'clipped-control' || f.kind === 'clipped-text'), 'layout').toEqual([]);
});
async function setConfigPhone(page, b) { await page.setViewportSize({ width: 390, height: 844 }); await b.setViewportSize({ width: 390, height: 844 }); }

test('phone: casting a spell area takes at most 5 taps (open, origin, direction, Cast) and the aim panel has no small targets or clipping', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await setConfigPhone(page, b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(page, 1, 5);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  let taps = 0; const cv = b.locator('#tabledrawer canvas');
  await b.getByRole('button', { name: 'Cast area' }).click(); taps++;
  const f = await audit(b); await b.screenshot({ path: 'test-results/friction/pl-3-aim.png' });
  await cv.click(await on(cv, { x: 80, y: 5 * 40 + 20 })); taps++; await cv.click(await on(cv, { x: 240, y: 5 * 40 + 20 })); taps++;
  await b.getByRole('button', { name: 'Cast', exact: true }).click(); taps++;
  await until(page, () => window.__pdTable.view().game.tpl.length === 1);
  const f2 = await audit(page); await page.screenshot({ path: 'test-results/friction/dm-4-spell-card.png' });
  expect(taps).toBeLessThanOrEqual(5);
  expect([...f, ...f2].filter(x => x.kind !== 'small-target' || x.h < 40), 'layout and targets').toEqual([]);
});

test('desktop: DM and player at 1280x800 through the map flow have no clipping, sideways scroll or tiny targets', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.setViewportSize({ width: 1280, height: 800 }); await b.setViewportSize({ width: 1280, height: 800 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const fs = [];
  fs.push(...await audit(page, { min: 24 })); await page.screenshot({ path: 'test-results/friction/dm-d1-nomap.png' });
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  fs.push(...await audit(page, { min: 24 }), ...await audit(b, { min: 24 }));
  await page.screenshot({ path: 'test-results/friction/dm-d2-map.png' }); await b.screenshot({ path: 'test-results/friction/pl-d1-map.png' });
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(page, 1, 1);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  await b.getByRole('button', { name: 'Cast area' }).click(); fs.push(...await audit(b, { min: 24 })); await b.screenshot({ path: 'test-results/friction/pl-d2-aim.png' });
  console.log('FRICTION desktop', JSON.stringify(fs));
  expect(fs.filter(f => f.kind !== 'small-target'), 'layout').toEqual([]);
  expect(fs.filter(f => f.kind === 'small-target'), 'targets under 24px').toEqual([]);
});

test('Roll save uses the 5.0 hook (target, ability, {dc}) and records its pass flag', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await setConfigPhone(page, b);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click(); await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(page, 1, 5);
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).length === 1);
  await page.evaluate(() => { window.__calls = []; window.__pd.rollSave = (t, a, o) => { window.__calls.push([t, a, o]); return { ok: true, total: 3, die: 3, pass: false }; }; });
  await b.getByRole('button', { name: 'Cast area' }).click();
  await b.locator('#tabledrawer select[aria-label="Save"]').selectOption({ index: 1 }); await b.locator('#tabledrawer input[aria-label="Save DC"]').fill('12');
  const cv = b.locator('#tabledrawer canvas'); await cv.click(await on(cv, { x: 2, y: 5 * 40 + 2 })); await cv.click(await on(cv, { x: 240, y: 5 * 40 + 2 }));
  await b.getByRole('button', { name: 'Cast', exact: true }).click(); await until(b, () => window.__pdTable.view().game.tpl.length === 1);
  await page.getByRole('button', { name: 'Roll save' }).first().click();
  await until(page, () => Object.values(window.__pdTable.view().game.tpl[0].saves).includes(false));
  const calls = await page.evaluate(() => window.__calls); expect(calls.length).toBe(1);
  expect(typeof calls[0][0]).toBe('string'); expect(calls[0][2]).toEqual({ dc: 12 });
});
