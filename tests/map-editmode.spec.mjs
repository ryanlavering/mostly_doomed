// PD-458: map edit mode: one way in, one way out, nothing to edit with outside it; play pauses, the players get the changes at Done; one undo history.
import { test, expect } from './helpers/app.mjs';
import { makeMap, setKind } from '../src/map/grid.js';
import * as hist from '../src/map/undo.js';
import { commitPlan, draftPos } from '../src/map/editmode.js';
import { twoPlayers, until, on, editView, editMap, done, tool, ink, createMap, useSampleMap, wholeMap, placeToken, randomIntoParty } from './helpers/table.mjs';

const fresh = () => Object.assign(makeMap(4, 4), { unrevealed: [], secret: [], label: '' });
test('@quick one history: entries, tokens, a new map and paint are all taken back in turn', () => {
  const m = fresh();
  hist.begin(m); m.entries = [{ x: 1, y: 1, name: 'Way 1' }]; expect(hist.end(m)).toBe(true);
  hist.begin(m); m.draft = { 'm:Orc': { x: 2, y: 2, sz: 1 } }; m.staged = { 'm:Imp': { x: 0, y: 0, sz: 1 } }; hist.end(m);
  hist.begin(m); setKind(m, 3, 3, 's'); hist.end(m);
  hist.swap(m, Object.assign(makeMap(6, 6), { unrevealed: [], secret: [], label: 'Other' })); expect(m.w).toBe(6); expect(m.entries).toBeUndefined();
  hist.undo(m); expect(m.w).toBe(4); expect(m.cells[15]).toBe('s');
  hist.undo(m); expect(m.cells[15]).toBe('o');
  hist.undo(m); expect(m.draft || {}).toEqual({}); expect(m.staged || {}).toEqual({}); expect(m.entries).toHaveLength(1);
  hist.undo(m); expect(m.entries).toBeUndefined(); expect(hist.undo(m).ok).toBe(false);
  for (let i = 0; i < 4; i++) hist.redo(m); expect(m.w).toBe(6);
});
test('@quick the tokens held back go out in an order the table takes: removals first, a swap by lifting one', () => {
  const at = (x, y) => ({ x, y, sz: 1 }), pos = { a: at(0, 0), b: at(1, 0), c: at(2, 0) };
  const ops = commitPlan(pos, { a: at(1, 0), b: at(0, 0), c: null });
  expect(ops.map(o => o.k + ' ' + o.d.key)).toEqual(['g/unplace c', 'g/unplace a', 'g/place b', 'g/place a']);
  expect(commitPlan(pos, { b: at(2, 2), a: at(1, 0) }).map(o => o.d.key)).toEqual(['b', 'a']);
  expect(commitPlan(pos, { a: at(0, 0) })).toEqual([]);
  expect(draftPos(pos, { c: null, d: at(3, 0) })).toEqual({ a: at(0, 0), b: at(1, 0), d: at(3, 0) });
});

const solo = async (app, page, size = { width: 390, height: 700 }) => {
  await page.setViewportSize(size); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
};
/* a plain tap where the square is: a locator click may slide the map first, and then the test, not the app, has moved it */
const tapCell = async (page, x, y) => { const p = await page.evaluate(([x, y]) => { const c = document.querySelector('#tabledrawer canvas[data-map]'), r = c.getBoundingClientRect(), k = r.width / +c.dataset.w; return [r.left + (x + .5) * k, r.top + (y + .5) * k]; }, [x, y]); await page.mouse.click(...p); await page.waitForTimeout(60); };
const count = (page, k) => page.evaluate(k => window.__pdTable.view().game.map.cells.filter(c => c === k).length, k);
/* every control that edits the map, by the name it had before or has now */
const EDIT = /^(Brush|Line|Box.*|Fill an area|Erase.*|Way in or out|Characters and monsters|Whole map|Undo edit|Redo edit|Done|New map|Create map|Use sample map|Load|Save map|Map picture|Change map picture|Remove picture|Reveal all|Hide all|All light|All dark|Place token|Remove token tool|Move|Wall|Floor|Water)$/;
const scan = async page => {
  await page.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details:not([open])')) { d.open = true; d.dataset.scanned = ''; } });
  await expect(editView(page)).toHaveCount(0);
  await expect(page.locator('#tabledrawer').getByRole('button', { name: EDIT })).toHaveCount(0);
  for (const l of ['Paint tool', 'Paint shape', 'Token to place', 'New monster', 'Sample map', 'Saved map', 'New map size', 'Lock DC', 'Free move (no rules)', 'Place hidden', 'Map picture']) await expect(page.locator('#tabledrawer').getByLabel(l, { exact: true })).toHaveCount(0);
  await page.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details[data-scanned]')) d.open = false; window.__pdTable.emit('state'); }); await page.waitForTimeout(100);   // folded again, or the next redraw does it and what is below moves
};

test('the toolbar unfurls above the board, the map is whole beside it and back in its place after Done; two inks, a way in, undo and redo, Done', async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page); await createMap(page); await expect(page.locator('#tabledrawer canvas[data-map]'), 'a new map is on screen after Done').toBeInViewport(); await scan(page);
  const cv = page.locator('#tabledrawer canvas[data-map]'); await expect(cv).not.toHaveAttribute('data-fitting', '');
  const spot = () => cv.evaluate(c => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width)]; });
  const before = await spot(); await editMap(page); await page.waitForTimeout(400); const inside = await spot();
  expect(Math.abs(inside[0] - before[0]) + Math.abs(inside[2] - before[2])).toBeLessThanOrEqual(3);
  { const r = await page.evaluate(() => { const m = document.querySelector('#tabledrawer canvas[data-map]').getBoundingClientRect(), a = document.querySelector('#tabledrawer .emap').getBoundingClientRect(); return [m.top - a.top, a.bottom - m.bottom]; }); expect(Math.min(...r), 'the whole map is free of the toolbar').toBeGreaterThanOrEqual(-1); }   // PD-460
  for (const b of await editView(page).locator('button:visible').all()) { const r = await b.boundingBox(); expect(Math.min(r.width, r.height), await b.getAttribute('aria-label') || await b.textContent()).toBeGreaterThanOrEqual(39.5); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await ink(page, 's'); await tapCell(page, 2, 2); await ink(page, 'w'); await tapCell(page, 4, 2);
  await expect(editView(page).locator('[data-ink="w"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await count(page, 's'), 'nothing is sent before Done').toBe(0);
  const undo = editView(page).getByRole('button', { name: 'Undo edit' }), redo = editView(page).getByRole('button', { name: 'Redo edit' });
  await tool(page, 'entry'); await tapCell(page, 1, 4); await expect(editView(page)).toContainText('Names (1)');
  await editView(page).getByRole('button', { name: 'Names (1)' }).click(); await page.getByLabel('Name of way 1').fill('Front door'); await page.getByLabel('Name of way 1').press('Tab');
  await editView(page).getByRole('button', { name: 'Close' }).click();
  await undo.click(); await undo.click(); await expect(editView(page)).toContainText('Names (0)'); await undo.click(); await redo.click(); await redo.click(); await redo.click(); await expect(editView(page)).toContainText('Names (1)');
  await done(page);
  await expect.poll(() => count(page, 's')).toBe(1); await expect.poll(() => count(page, 'w')).toBe(1);
  await page.waitForTimeout(700); (await spot()).forEach((v, i) => expect(Math.abs(v - before[i]), 'the squares are back where they were').toBeLessThanOrEqual(1));
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game).includes('Front door'))).toBe(false);
  expect(await page.evaluate(() => Object.entries(localStorage).some(([k, v]) => k.startsWith('pd.table.map.') && v.includes('Front door')))).toBe(true);
  await editMap(page); await expect(undo).toBeDisabled(); await tool(page, 'entry'); await tapCell(page, 1, 4); await expect(editView(page)).toContainText('Names (0)'); await done(page);
});

test('a sample, the sheets and 320 px: eight tools in one row, no sideways scroll, a new map is taken back', async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page, { width: 320, height: 640 }); await useSampleMap(page, 'tavern');
  await expect(editView(page).locator('[role=dialog]')).toHaveCount(0);
  const tools = await editView(page).locator('[data-tool]').evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.y), r.width]; }));
  expect(new Set(tools.map(t => t[0])).size).toBe(1); expect(Math.min(...tools.map(t => t[1]))).toBeGreaterThanOrEqual(39.5);
  await page.screenshot({ path: 'test-results/shots/pd458-320.png' });
  expect(await page.evaluate(() => document.querySelector('#tabledrawer').scrollWidth)).toBeLessThanOrEqual(320);
  await done(page); await until(page, () => window.__pdTable.view().game.map && window.__pdTable.view().game.map.cells.includes('u'));
  await editMap(page); await wholeMap(page); await page.screenshot({ path: 'test-results/shots/pd458-320-whole.png' });
  await page.getByRole('button', { name: 'New map' }).click(); await editView(page).getByRole('button', { name: 'Undo edit' }).click(); await done(page);
  expect(await page.evaluate(() => window.__pdTable.view().game.map.label)).toContain('Gilded');
});

test('a running game pauses; the player sees nothing before Done; a reload comes back into edit mode', async ({ app, page, context }) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 390, height: 700 }); const b = await twoPlayers(app, page, context), meta = await page.evaluate(() => window.__pdTable.meta);
  await createMap(page);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn'));
  await page.evaluate(() => { const t = window.__pdTable, c = Object.values(t.view().game.cards).find(c => c.card.name === 'Thorn'); t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 }); t.submit('g/enc', { on: true }); });
  await until(page, () => !!window.__pdTable.view().game.enc);
  const pos = () => b.evaluate(() => JSON.stringify(window.__pdTable.view().game.pos)), cells = () => b.evaluate(() => window.__pdTable.view().game.map.cells.join(''));
  const [p0, c0] = [await pos(), await cells()];
  await editMap(page); await until(b, () => window.__pdTable.view().game.halt === true); await expect(editView(page)).toContainText('Play is paused');
  await ink(page, 's'); await tapCell(page, 5, 5);
  await placeToken(page, null); await page.locator('#tabledrawer select[aria-label="New monster"]').selectOption('Goblin'); await expect(editView(page)).toContainText('Goblin 1: tap its square'); await tapCell(page, 7, 7); await expect(editView(page)).toContainText('Goblin 1 placed');
  await editView(page).getByRole('button', { name: 'Move', exact: true }).click(); await tapCell(page, 1, 1); await tapCell(page, 2, 3);
  await page.waitForTimeout(1500); expect(await pos()).toBe(p0); expect(await cells()).toBe(c0);
  await page.screenshot({ path: 'test-results/shots/pd458-390.png' });
  // the DM's device reloads mid-edit: back in edit mode, still paused, still nothing sent
  await page.reload(); await page.waitForFunction(() => window.__ready === true && window.__pd, null, { timeout: 60000 });
  await page.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable(true))); await page.evaluate(async m => { const t = window.__pdTable; if (!t.active) { t.meta = m; await t.enter(); } }, meta);
  await expect(editView(page)).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(1500); expect(await cells()).toBe(c0); expect(await b.evaluate(() => window.__pdTable.view().game.halt)).toBe(true);
  await done(page);
  await until(b, () => !window.__pdTable.view().game.halt && window.__pdTable.view().game.map.cells.includes('s') && !!window.__pdTable.view().game.pos['m:Goblin 1']);
  expect(await b.evaluate(() => Object.entries(window.__pdTable.view().game.pos).filter(([k]) => k[0] === 'c').map(([, p]) => p.x + ',' + p.y))).toEqual(['2,3']);
  await scan(page); await scan(b);
  // what the DM needs in play stays on a tapped token
  await page.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details')) d.open = false; document.querySelector('#tabledrawer').scrollTop = 0; });
  const cv = page.locator('#tabledrawer canvas[data-map]'); await expect(async () => { await cv.scrollIntoViewIfNeeded({ timeout: 1000 }); await cv.click({ ...await on(cv, { x: 7 * 40 + 20, y: 7 * 40 + 20 }), timeout: 1000 }); await expect(page.getByRole('button', { name: 'Hide token' })).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 10000 });   // the drawer may redraw under the pointer
  await page.locator('#tabledrawer').getByRole('button', { name: 'Hide token' }).click(); await until(b, () => !window.__pdTable.view().game.pos['m:Goblin 1']);
});

test('desktop: the toolbar is in the drawer above the board', async ({ app, page }) => {
  await solo(app, page, { width: 1280, height: 800 }); await useSampleMap(page, 'tavern'); await page.screenshot({ path: 'test-results/shots/pd458-1280.png' });
  await tool(page, 'who'); await page.screenshot({ path: 'test-results/shots/pd458-1280-who.png' });
  await page.keyboard.press('Control+z'); await done(page); await page.screenshot({ path: 'test-results/shots/pd458-1280-after.png' });
});
