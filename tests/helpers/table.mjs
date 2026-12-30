// shared two-page table setup for the v5.1 table specs (loopback net)
import { expect } from '@playwright/test';
export const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 });
/** PD-466: a test that watches a "Just me" game play itself chooses Full auto: in the other settings play waits at big moments. */
export const fullAuto = page => page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'));
/** The table, mounted as the page's own (the game mounts it at boot; this is what a second caller gets). */
export async function openTable(page) { await page.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable(true))); await expect(page.locator('#tabledrawer')).toBeVisible(); }
/** Another page of one browser context as another device: what the game stores (characters, the table) is its own. */
export const ownStorage = (page, tag) => page.addInitScript(tag => { const S = Storage.prototype, m = k => /^(mostlydoomed|md\.|game_table)/.test(k) ? k + '#' + tag : k; for (const f of ['getItem', 'setItem', 'removeItem']) { const real = S[f]; S[f] = function (k, ...a) { return real.call(this, this === localStorage ? m(String(k)) : k, ...a); }; } }, tag);
export async function twoPlayers(app, page, context) {
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await openTable(page);
  await page.evaluate(() => window.__pdTable.start('Dana'));   // the DM starts the table
  await until(page, () => window.__pdTable.view().ready);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage(); await ownStorage(b, 'dev2');
  await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag);
  await b.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Thorn'); o.edit(id, { hp: { max: 20, cur: 14 }, ac: 16, class: 'Fighter', level: 3 }); localStorage.setItem('md.table.cid', id); });
  await openTable(b);
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(b, () => window.__pdTable.view().ready);
  await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' }));
  await until(page, () => window.__pdTable.view().members.length === 2);
  return b;
}
/** A further player page (v5.3c): joins the running table with its own character. */
export async function extraPlayer(page, context, name, charName) {
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const c = await context.newPage(); await ownStorage(c, 'dev-' + name); await c.goto(page.url()); await c.waitForFunction(() => window.__pd && window.__pd.bag);
  await c.evaluate(cn => { const o = window.__pd.charOps; for (const x of [...o.list()]) o.remove(x.id); const id = o.create(cn); o.edit(id, { hp: { max: 12, cur: 12 }, ac: 13, class: 'Rogue', level: 2 }); localStorage.setItem('md.table.cid', id); }, charName);
  await openTable(c);
  await c.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(c, () => window.__pdTable.view().ready);
  await c.evaluate(n => window.__pdTable.submit('join', { name: n }), name);
  return c;
}

/* PD-460: what was folded under the board is in sheets over the home screen. These open and close them the way a person does. */
const SHEET_OF = { zoom: 'maptools', tools: 'settings', device: 'people', rolls: 'log', tracker: 'party' };
const GROUP = { edit: 'maptools', shown: 'maptools', snaps: 'maptools', log: 'story' };
const INMENU = ['maptools', 'party', 'log', 'shown', 'snaps', 'ask', 'people', 'settings'];
export const sheetBody = (page, id) => page.locator(`#tabledrawer [data-sheet="${id}"]`);
/** Open a sheet by its id (menu, party, log, shown, snaps, ask, people, settings, turns) and return its body. */
export async function openSheet(page, id) {
  const d = sheetBody(page, id), box = page.locator('#tabledrawer .hsheet'), isOpen = async () => (await box.isVisible()) && (await d.count()) > 0 && (await d.getAttribute('hidden')) === null;
  if (await isOpen()) return d;
  await expect(async () => {
    if (id === 'turns') await page.locator('#tabledrawer .hturn').click({ timeout: 2000 });
    else {
      const entry = page.locator(`#tabledrawer [data-go="${id}"]`);
      if (!(await entry.isVisible())) {   // some are behind an entry they share
        const inside = page.locator('#tabledrawer [data-go="people"]');
        if (!(await inside.isVisible())) await page.locator('#tabledrawer [data-menubtn]').click({ timeout: 2000 });
        if (GROUP[id]) await page.locator(`#tabledrawer [data-go="${GROUP[id]}"]`).click({ timeout: 2000 });
      }
      if (id !== 'menu') { expect(INMENU).toContain(id); await entry.click({ timeout: 2000 }); }
    }
    expect(await isOpen()).toBe(true);
  }).toPass({ timeout: 10000 });
  return d;
}
/** Back to the map (✕); nothing happens when no sheet is open. The party screen opened from the menu goes back to the menu first, so two presses may be needed. */
export async function closeSheet(page) { const x = page.locator('#tabledrawer .hsheet .sx'); for (let i = 0; i < 2 && await x.isVisible(); i++) await x.click(); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden(); }
/** Open the sheet that holds what a folded More section held (party, tools, tracker, rolls, device, shown, snaps). */
export async function openMore(page, id) { return openSheet(page, SHEET_OF[id] || id); }

/** A table of one on this device, without the New game steps (play-flow.spec.mjs walks those): the start screen goes, the map's home is up. */
export async function justMe(page, name = 'Me') {
  await page.evaluate(async name => { const t = window.__pdTable; await t.start(name); }, name);
  await until(page, () => window.__pdTable.view().ready);
  await page.evaluate(() => { const t = window.__pdTable; localStorage.setItem('md.party.solo.' + t.meta.roomId, '1'); t.emit('state'); });
  await expect(page.locator('#tabledrawer [data-home]')).toBeVisible();
}
/** A character of mine (the first, or `cid`) becomes a seat in the party, played by a bot unless 'md.table.newbot' is '0'. The party screen itself: play-flow.spec.mjs, play-cards.spec.mjs. */
export async function seatMine(page, cid) {
  await page.evaluate(async cid => {
    const { cardFor } = await import('/src/table/party.js'), t = window.__pdTable, c = window.__pd.charOps.find(cid || window.__pd.charOps.list()[0].id);
    const { hexOf } = await import('/src/table/party.js');
    t.submit('g/seat', { bot: localStorage.getItem('md.table.newbot') !== '0', card: cardFor(c), token: { kind: 'disc', color: hexOf(c.name), initial: c.name.slice(0, 2) } });
  }, cid || null);
  await closeSheet(page);
}
export async function randomIntoParty(page) { await seatMine(page, await page.evaluate(() => window.__pd.randomCharacter())); }

/** Options for a click on the map canvas. The point is given as if cells were 40 px; a map opens at Fit (PD-348.17), so it is scaled to the size on screen. */
export async function on(cv, { x, y }) {
  await expect(cv).not.toHaveAttribute('data-fitting', '', { timeout: 8000 });
  let k = 0;   // a canvas a redraw has just replaced measures 0 wide, and the click would land on the map's corner, under the status line: measure the new one
  // and twice the same, a moment apart: a fight that has just begun may be about to zoom in, and the point would be on another square by the time of the click
  await expect(async () => { const r = await cv.evaluate(async c => { const w = () => c.hasAttribute('data-fitting') || !c.isConnected ? 0 : c.getBoundingClientRect().width, a = w(); await new Promise(f => setTimeout(f, 120)); return a && a === w() ? a / +c.dataset.w / 40 : 0; }); expect(r).toBeGreaterThan(0); k = r; }).toPass({ timeout: 8000 });
  return { position: { x: x * k, y: y * k } };
}

/* PD-458: the map is changed in edit mode. `editMap` goes in (a no-op when already there), `done` is the one way out: players see the changes then. */
export const editView = page => page.locator('#tabledrawer [data-editmap]');
/** Menu, Map and time, Edit the map. */
export async function goEdit(page) { await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="maptools"]').click(); await page.locator('#tabledrawer [data-go="edit"]').click(); }
export async function editMap(page) {
  if (!(await editView(page).count())) {
    await closeSheet(page);   // what is behind a sheet cannot be tapped
    const build = page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Build a map' });
    if (await build.isVisible()) await build.click(); else await goEdit(page);
  }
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
