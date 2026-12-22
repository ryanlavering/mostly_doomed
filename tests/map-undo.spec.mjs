// PD-348.16: undo and redo for what the DM paints on the map.
import { test, expect } from './helpers/app.mjs';
import { makeMap, setKind } from '../src/map/grid.js';
import * as hist from '../src/map/undo.js';

const fresh = () => Object.assign(makeMap(4, 4), { unrevealed: [], secret: [] });
test('@quick undo and redo put back cells, fog and secret doors, stroke by stroke', () => {
  const m = fresh(); expect(hist.undo(m).ok).toBe(false);
  hist.begin(m); setKind(m, 1, 1, 's'); setKind(m, 2, 1, 's'); expect(hist.end(m)).toBe(true);
  hist.begin(m); m.unrevealed = ['0,0']; m.secret = ['3,3']; expect(hist.end(m)).toBe(true);
  hist.begin(m); expect(hist.end(m)).toBe(false);   // nothing changed: no entry
  hist.undo(m); expect(m.unrevealed).toEqual([]); expect(m.secret).toEqual([]); expect(m.cells[5]).toBe('s');
  hist.undo(m); expect(m.cells.join('')).toBe('o'.repeat(16)); expect(hist.undo(m).ok).toBe(false);
  hist.redo(m); hist.redo(m); expect(m.cells[5]).toBe('s'); expect(m.unrevealed).toEqual(['0,0']); expect(hist.redo(m).ok).toBe(false);
  hist.undo(m); hist.begin(m); setKind(m, 0, 3, 'w'); hist.end(m); expect(hist.redo(m).ok).toBe(false);   // a new stroke ends the redo line
});
test('@quick undo leaves play alone: a door opened since, a token on the cell, and a cancelled stroke', () => {
  const m = fresh(); hist.begin(m); setKind(m, 1, 0, 'D'); hist.end(m); setKind(m, 1, 0, 'O');
  hist.undo(m); expect(m.cells[1]).toBe('O');
  const w = fresh(); setKind(w, 2, 2, 's'); hist.begin(w); setKind(w, 2, 2, 'o'); hist.end(w);
  expect(hist.undo(w, (i, k) => i === 10 && k === 's')).toEqual({ ok: true, kept: 1 }); expect(w.cells[10]).toBe('o');
  const c = fresh(); hist.begin(c); setKind(c, 0, 0, 's'); hist.end(c); hist.undo(c); hist.begin(c); setKind(c, 3, 0, 's'); hist.cancel(c);
  expect(c.cells[3]).toBe('o'); expect(hist.historyOf(c).done).toHaveLength(0); expect(hist.historyOf(c).undone).toHaveLength(1);
});

const open = async (app, page, size) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.locator('#tabledrawer select[aria-label="New map size"]').selectOption(size); await page.getByRole('button', { name: 'Create map' }).click(); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
};
const dims = page => page.evaluate(() => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), sc = cv.parentElement; return { cell: cv.width / +cv.dataset.w, cw: cv.width, ch: cv.height, sw: sc.clientWidth, sh: sc.clientHeight, l: sc.scrollLeft, t: sc.scrollTop }; });
const walls = page => page.evaluate(() => window.__pdTable.view().game.map.cells.filter(c => c === 's').length);
/** Real touches through the browser, so the browser's own scrolling takes part. */
const touch = async (page, context) => { const cdp = await context.newCDPSession(page); return (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); };

test('one finger paints a stroke, Undo edit takes it back and Redo edit repeats it; a tap still selects and moves', async ({ app, page, context }) => {
  await open(app, page, '10'); const t = await touch(page, context), cv = page.locator('#tabledrawer canvas[data-map]');
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc 1', x: 8, y: 8 }));
  const at = async (x, y) => { const c = (await dims(page)).cell, r = await cv.boundingBox(); return [r.x + (x + .5) * c, r.y + (y + .5) * c]; };
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect.poll(async () => (await dims(page)).cw <= (await dims(page)).sw).toBe(true);
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption('s'); await cv.scrollIntoViewIfNeeded();
  await t('touchStart', await at(1, 1)); await t('touchMove', await at(4, 1)); await t('touchEnd');
  await expect.poll(() => walls(page)).toBe(4);
  await page.getByRole('button', { name: 'Undo edit' }).click(); await expect.poll(() => walls(page)).toBe(0); await expect(page.getByRole('button', { name: 'Undo edit' })).toBeDisabled();
  await page.getByRole('button', { name: 'Redo edit' }).click(); await expect.poll(() => walls(page)).toBe(4);
  await page.locator('#tabledrawer').getByRole('button', { name: 'Move', exact: true }).click(); await cv.scrollIntoViewIfNeeded();
  const tap = async (x, y) => { await t('touchStart', await at(x, y)); await t('touchEnd'); await page.waitForTimeout(150); };
  await tap(8, 8); await tap(8, 6); await tap(8, 6);
  await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.pos['m:Orc 1'].y)).toBe(6);
});
