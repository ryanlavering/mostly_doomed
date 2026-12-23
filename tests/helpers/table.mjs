// shared two-page table setup for the v5.1 table specs (loopback net)
import { expect } from '@playwright/test';
export const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 });
export async function twoPlayers(app, page, context) {
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana'));   // the DM starts the table
  await until(page, () => window.__pdTable.view().ready);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage();
  await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag);
  await b.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Thorn'); o.edit(id, { hp: { max: 20, cur: 14 }, ac: 16, class: 'Fighter', level: 3 }); localStorage.setItem('pd.table.cid', id); });
  await b.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(b, () => window.__pdTable.view().ready);
  await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' }));
  await until(page, () => window.__pdTable.view().members.length === 2);
  return b;
}
/** A further player page (v5.3c): joins the running table with its own character. */
export async function extraPlayer(page, context, name, charName) {
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const c = await context.newPage(); await c.goto(page.url()); await c.waitForFunction(() => window.__pd && window.__pd.bag);
  await c.evaluate(cn => { const o = window.__pd.charOps; for (const x of [...o.list()]) o.remove(x.id); const id = o.create(cn); o.edit(id, { hp: { max: 12, cur: 12 }, ac: 13, class: 'Rogue', level: 2 }); localStorage.setItem('pd.table.cid', id); }, charName);
  await c.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
  await c.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(c, () => window.__pdTable.view().ready);
  await c.evaluate(n => window.__pdTable.submit('join', { name: n }), name);
  return c;
}

/** Open a folded More section of the drawer (party, tools, tracker, rolls, device). The choice is remembered for the stage, so a later re-render keeps it open. */
export async function openMore(page, id) {
  const d = page.locator(`#tabledrawer details[data-more="${id}"]`);
  await d.first().waitFor({ state: 'attached', timeout: 8000 });
  if (!(await d.first().evaluate(e => e.open))) await d.first().locator('> summary').click();
  await expect(d.first()).toHaveJSProperty('open', true);
}

/** PD-348.14: open the Add from my bag fold (it remembers its state, so this is a no-op when it is already open). */
export async function openBag(page) { await page.locator('#tabledrawer details.addbag').evaluate(d => { d.open = true; }); }
/** A random bag character becomes a seat in the party: Random character, then the Add button on its row. */
export async function randomIntoParty(page) {
  await openBag(page);
  await page.getByRole('button', { name: 'Random character', exact: true }).click();
  await page.locator('#tabledrawer [data-bag-add]').first().click();
}

/** Options for a click on the map canvas. The point is given as if cells were 40 px; a map opens at Fit (PD-348.17), so it is scaled to the size on screen. */
export async function on(cv, { x, y }) {
  await expect(cv).not.toHaveAttribute('data-fitting', '', { timeout: 8000 });
  let k = 0;   // a canvas a redraw has just replaced measures 0 wide, and the click would land on the map's corner, under the status line: measure the new one
  await expect(async () => { k = await cv.evaluate(c => c.getBoundingClientRect().width / +c.dataset.w / 40); expect(k).toBeGreaterThan(0); }).toPass({ timeout: 8000 });
  return { position: { x: x * k, y: y * k } };
}

/* PD-458: the map is changed in edit mode. `editMap` goes in (a no-op when already there), `done` is the one way out: players see the changes then. */
export const editView = page => page.locator('#tabledrawer [data-editmap]');
export async function editMap(page) {
  if (!(await editView(page).count())) await page.locator('#tabledrawer').getByRole('button', { name: /^(Build a map|Edit map)$/ }).click();
  await expect(editView(page)).toBeVisible();
}
export async function done(page) { await editView(page).getByRole('button', { name: 'Done', exact: true }).click(); await expect(editView(page)).toHaveCount(0); }
/** Pick a tool ('brush', 'line', 'box', 'fill', 'erase', 'entry', 'who', 'whole'). */
export async function tool(page, id) {
  await editMap(page); const b = editView(page).locator(`[data-tool="${id}"]`);
  if (id === 'whole') { if (!(await editView(page).locator('[role=dialog]').count())) await b.click(); } else if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
}
/** Take a swatch ('o','s','d','w','h','t','D','O','L','secret','hide','reveal'), with the brush unless another painting tool is in hand. */
export async function ink(page, k) {
  await editMap(page); if (!(await editView(page).locator(`[data-ink="${k}"]`).count())) await tool(page, 'brush');
  await editView(page).locator(`[data-ink="${k}"]`).click();
}
export const wholeMap = page => tool(page, 'whole');
export async function newMap(page, size = '10') { await wholeMap(page); await page.locator('#tabledrawer select[aria-label="New map size"]').selectOption(size); await page.getByRole('button', { name: 'New map' }).click(); }
/** A new blank map, out of edit mode again: what "Create map" used to do. */
export async function createMap(page, size = '10') { await newMap(page, size); await done(page); }
export async function useSampleMap(page, id) { await wholeMap(page); await page.locator('#tabledrawer select[aria-label="Sample map"]').selectOption(id); await page.getByRole('button', { name: 'Use sample map' }).click(); }
/** Choose who to place (a name from the list, or `monster` for a new one), then tap the board. */
export async function placeToken(page, label, { hidden = false } = {}) {
  await tool(page, 'who'); const h = editView(page).getByRole('button', { name: 'Place hidden' });
  if ((await h.getAttribute('aria-pressed')) !== String(hidden)) await h.click();
  if (label) await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label });
}
/** Place one token at a square (40 px grid) and come out of edit mode. */
export async function placeAt(page, label, x, y, opts) {
  await placeToken(page, label, opts); const cv = page.locator('#tabledrawer canvas[data-map]');
  await cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 })); await done(page);
}
/** The board into view, in one step: a redraw replaces the canvas, and a locator that is waiting on the old one fails. A badge shows only over a token that is on the screen. */
export const showBoard = page => page.evaluate(() => document.querySelector('#tabledrawer canvas[data-map]').scrollIntoView({ block: 'nearest' }));
