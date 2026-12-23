// PD-467: a sheet folds down to look at the map and comes back as it was (docs/design/table-panel-mobile.md, section 13).
import { test, expect } from './helpers/app.mjs';
import { createMap, randomIntoParty, openSheet, closeSheet, done, wholeMap } from './helpers/table.mjs';
import { copyFileSync, mkdirSync } from 'node:fs';

const OUT = '/tmp/claude-1000/s/604827781925/scratchpad/shots466';
const shot = async (p, name) => { const f = `test-results/shots/${name}.png`; await p.screenshot({ path: f }); try { mkdirSync(OUT, { recursive: true }); copyFileSync(f, `${OUT}/${name}.png`); } catch {} };
const sideways = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); });
async function solo(app, page, w, h) {
  await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
}
/** Bots moving = the state changes and the panel is drawn again. */
const stir = async (p, n = 4) => { for (let i = 0; i < n; i++) { await p.evaluate(i => window.__pdTable.submit('g/mode', { pace: i % 2 ? 'fast' : 'slow' }), i); await p.waitForTimeout(150); } };
const box = p => p.locator('#tabledrawer .hsheet');
const bar = p => p.locator('#tabledrawer [data-folded]');

for (const [w, h] of [[390, 700], [320, 640], [1280, 800]]) test(`${w}x${h}: the map folds a sheet; the bar brings it back with the text, the choice and the place in the list`, async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page, w, h); await randomIntoParty(page); await createMap(page);
  await openSheet(page, 'snaps'); const label = page.getByRole('textbox', { name: 'Snapshot label' }); await label.fill('before the door');
  for (let i = 0; i < 6; i++) await page.evaluate(() => window.__pdTable.emit('state'));
  await openSheet(page, 'settings'); await box(page).locator('.sbody').evaluate(b => { b.scrollTop = 80; }); const at = await box(page).locator('.sbody').evaluate(b => b.scrollTop);
  const pos = () => page.evaluate(() => window.__pdTable.view().game.pos);
  const map = page.locator('#tabledrawer .hmap'), before = await pos();
  await page.locator('#tabledrawer .hveil').click({ position: { x: 30, y: 30 } });
  await expect(box(page)).toBeHidden(); await expect(bar(page)).toBeVisible(); await expect(bar(page)).toContainText('Settings'); await expect(bar(page)).toContainText('Tap to go back');
  expect((await bar(page).boundingBox()).height).toBeCloseTo(48, 0); expect(await pos()).toEqual(before);   // the tap that folds does nothing on the map
  await expect(page.locator('#tabledrawer .hveil')).toBeHidden(); await map.click({ position: { x: 40, y: 40 } }); await stir(page); await expect(bar(page)).toBeVisible();   // the map is free
  expect(await sideways(page)).toBeLessThanOrEqual(1); await shot(page, `pd467-folded-${w}x${h}`);
  await bar(page).click(); await expect(box(page)).toBeVisible(); await expect(bar(page)).toBeHidden(); expect(await box(page).locator('.sbody').evaluate(b => b.scrollTop)).toBe(at);
  await shot(page, `pd467-back-${w}x${h}`); await closeSheet(page); await expect(bar(page)).toBeHidden();
  // typed text and a choice, with redraws while folded
  await openSheet(page, 'snaps'); await label.fill('half typed');
  await openSheet(page, 'menu'); await page.locator('#tabledrawer [data-go="ask"]').click(); const q = box(page).locator('[data-sheet="ask"] input[type=text]').first(); await q.fill('the gate?');
  { const r = await box(page).locator('.shead').boundingBox(); await page.mouse.move(r.x + 150, r.y + 10); await page.mouse.down(); await page.mouse.move(r.x + 150, r.y + 90, { steps: 4 }); await page.mouse.up(); }   // a swipe down folds too
  await expect(bar(page)).toContainText('Ask or offer'); await stir(page); await bar(page).click(); await expect(q).toHaveValue('the gate?'); await expect(box(page).locator('.sback')).toBeVisible();   // two deep, as it was
  // Back while folded: one step, still folded; at the first step it closes
  await page.locator('#tabledrawer .hveil').click({ position: { x: 10, y: 10 } }); await page.goBack(); await expect(bar(page)).toContainText('Menu'); await page.goBack(); await expect(bar(page)).toBeHidden(); await expect(box(page)).toBeHidden();
});

test('the form in Roll the scene keeps its picked row while folded; the menu button shows a folded menu again', async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page, 390, 700); await randomIntoParty(page);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click();
  const sel = page.locator('#tabledrawer [data-scenerow="weather"] select'); await sel.selectOption('6');
  await page.locator('#tabledrawer .hveil').click({ position: { x: 10, y: 10 } }); await stir(page); await bar(page).click(); await expect(sel).toHaveValue('6');
  await closeSheet(page); await openSheet(page, 'menu'); await page.locator('#tabledrawer .hveil').click({ position: { x: 10, y: 10 } });
  await page.locator('#tabledrawer [data-menubtn]').click(); await expect(box(page)).toBeVisible(); await expect(bar(page)).toBeHidden();
});

test('a tall question in the actions area folds to its own bar and goes on waiting', async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page, 390, 700); await randomIntoParty(page); await createMap(page);
  await page.evaluate(async () => { const t = window.__pdTable, { areaFor } = await import('/src/table/burst.js'), c = Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 }); for (const [i, n] of ['Goblin', 'Orc', 'Kobold'].entries()) t.submit('g/place', { key: 'm:' + n, x: 3 + i % 2, y: 2 + i }); t.submit('g/tpl', { ...areaFor({ x: 2, y: 2, sz: 1 }, { r: 20 }), spell: 'Fireball', save: 'dex', dc: 15, dmg: '8d6', type: 'fire', half: true }); });
  const act = page.locator('#tabledrawer .hact'); await expect(act.locator('[data-question]')).toBeVisible();
  const veil = page.locator('#tabledrawer .hactveil'); await expect(veil).toBeVisible(); await veil.click({ position: { x: 20, y: 20 } });
  const qbar = page.locator('#tabledrawer [data-folded-q]'); await expect(qbar).toBeVisible(); await expect(act).toBeHidden(); await stir(page); await expect(qbar).toBeVisible(); await shot(page, 'pd467-question-folded-390x700');
  await qbar.click(); await expect(act.locator('[data-question]')).toBeVisible(); await shot(page, 'pd467-question-390x700');
});

test('the edit screen\'s Whole map sheet folds and keeps its scroll', async ({ app, page }) => {
  await solo(app, page, 390, 700); await createMap(page); await wholeMap(page);
  const sheet = page.locator('#tabledrawer .esheet'); await expect(sheet).toBeVisible(); const at = await sheet.locator('.body').evaluate(b => { b.scrollTop = 60; return b.scrollTop; }); expect(at).toBeGreaterThan(0);
  await page.locator('#tabledrawer .everveil').click({ position: { x: 20, y: 20 } }); await expect(sheet).toBeHidden(); const b = page.locator('#tabledrawer [data-editmap] [data-folded]'); await expect(b).toBeVisible(); await shot(page, 'pd467-edit-folded-390x700');
  await b.click(); await expect(sheet).toBeVisible(); await expect.poll(() => sheet.locator('.body').evaluate(x => x.scrollTop)).toBe(at); await sheet.getByRole('button', { name: 'Close' }).click(); await done(page);
});

test('a pop-up of the table folds too, and keeps what was typed', async ({ app, page }) => {
  await solo(app, page, 390, 700); await openSheet(page, 'people');
  await page.locator('#tabledrawer [data-sheet="people"] details.roster').evaluate(d => { d.open = true; }); await page.getByRole('button', { name: 'Add players' }).click();
  const back = page.locator('.modal-back'); await expect(back.locator('.modal')).toBeVisible(); await back.click({ position: { x: 4, y: 4 } });
  const b = page.locator('[data-folded-pop]'); await expect(b).toBeVisible(); await expect(b).toContainText('Add players'); await expect(back.locator('.modal')).toBeHidden(); await shot(page, 'pd467-popup-folded-390x700');
  await b.click(); await expect(back.locator('.modal')).toBeVisible();
});

test('from the character form and the sheet there is a way back to the table that keeps what was typed', async ({ app, page }) => {
  test.setTimeout(90000); await solo(app, page, 390, 700); await openSheet(page, 'party'); await page.evaluate(() => { document.querySelector('#tabledrawer details.addbag').open = true; });
  await page.getByRole('button', { name: 'New character', exact: true }).click(); await expect(page.locator('#bagsheet')).toBeVisible();
  const typed = page.locator('#bagsheet input[type=text]:visible').first(); await typed.fill('Grimble');
  const way = page.getByRole('button', { name: 'Back to the table' }); await expect(way).toBeVisible(); await shot(page, 'pd467-form-390x700'); await way.click();
  await expect(page.locator('#tabledrawer')).toBeVisible(); await expect(bar(page)).toContainText('New character'); await shot(page, 'pd467-form-away-390x700');
  await bar(page).click(); await expect(page.locator('#tabledrawer')).toBeHidden(); await expect(typed).toHaveValue('Grimble');
});
