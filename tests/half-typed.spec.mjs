// MD-45: a character form left half typed (to look at the map) is there again as it was left, and nothing empty stays behind.
import { test, expect } from './helpers/app.mjs';
import { until, ownStorage } from './helpers/table.mjs';

const PLAY = '/index.html?tablenet=loopback&libs=local&seed=7';
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const party = p => p.locator('#tabledrawer .pscreen'), panel = p => p.locator('#charpanel'), bar = p => p.locator('#tabledrawer .home>[data-folded]');
const chars = p => p.evaluate(() => window.__pd.bag.characters.filter(c => !c.temporary).map(c => ({ id: c.id, name: c.name, cls: c.class || '', hp: c.hp, xp: c.xp || 0 })));
const seated = p => p.evaluate(() => Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).map(c => c.card.name));
const make = (p, name) => p.evaluate(name => { const pd = window.__pd, id = pd.charOps.create(name); pd.charOps.edit(id, { species: 'Human', class: 'Fighter', level: 1, hitDie: 10, hp: { max: 12, cur: 12 } }); return id; }, name);
async function solo(p) {
  await ownStorage(p); await p.setViewportSize({ width: 390, height: 780 }); await p.goto(PLAY); await ready(p);
  await p.locator('.startscreen').getByRole('button', { name: /New game/ }).click(); await p.locator('.gflow').getByRole('button', { name: /Just me/ }).click(); await expect(party(p)).toBeVisible();
}
const makeOne = async p => { await party(p).getByRole('button', { name: 'Make one', exact: true }).click(); await expect(panel(p)).toBeVisible(); };

test.beforeEach(({ page }) => page.setDefaultTimeout(15000));   // a wrong step fails soon

test('left half typed: back from the party screen and from the bar over the map, as it was; made, it joins the party', async ({ app, page }) => {
  test.setTimeout(90000); await solo(page); await makeOne(page);
  await page.locator('#chcrname').fill('Wanda'); await page.locator('#charlist').evaluate(b => { b.scrollTop = 90; }); const at = await page.locator('#charlist').evaluate(b => b.scrollTop); expect(at).toBeGreaterThan(0);
  await page.locator('#charback').click(); await expect(panel(page)).toBeHidden(); await expect(party(page).getByRole('alert')).toContainText('Not finished'); expect(await seated(page)).toEqual([]);
  await party(page).getByRole('button', { name: 'Go on with Wanda' }).click(); await expect(page.locator('#charback')).toHaveText('Party'); await expect(page.locator('#chcrname')).toHaveValue('Wanda');
  await expect.poll(() => page.locator('#charlist').evaluate(b => b.scrollTop)).toBe(at);
  await page.locator('#charback').click(); await party(page).getByRole('button', { name: 'Add from my characters' }).click(); await expect(party(page).locator('[data-pick]')).toHaveCount(0);   // nobody to choose yet
  await page.evaluate(() => import('/src/table/sheets.js').then(m => m.homeSheets())); await expect(bar(page)).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/half-bar.png' }); await expect(bar(page)).toContainText('Wanda');
  await bar(page).click(); await expect(page.locator('#chcrname')).toHaveValue('Wanda');
  await page.getByRole('button', { name: 'Fill it all in for me' }).first().click(); await expect(page.locator('#chcrname')).toHaveValue('Wanda'); await page.locator('#chcrfinish').click(); await page.locator('#charback').click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Wanda')); await expect(bar(page)).toBeHidden();
  expect((await chars(page)).filter(c => !c.cls)).toEqual([]);
});

test('nothing typed: no empty character stays behind, and the next new one starts empty', async ({ app, page }) => {
  await solo(page); await makeOne(page); await page.locator('#charback').click(); await expect(party(page).getByRole('alert')).toContainText('nobody was added'); expect(await chars(page)).toEqual([]);
  await makeOne(page); await page.locator('#chcrname').fill('Ada'); await page.locator('#charback').click(); await makeOne(page); await expect(page.locator('#chcrname')).toHaveValue('');
  await page.locator('#chcrname').fill('Bo'); await page.locator('#charback').click(); for (const n of ['Ada', 'Bo']) await expect(party(page).getByRole('button', { name: 'Go on with ' + n })).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/half-party.png' });
  await party(page).getByRole('button', { name: 'Go on with Ada' }).click(); await expect(page.locator('#chcrname')).toHaveValue('Ada'); await panel(page).getByRole('button', { name: 'Cancel' }).first().click(); await page.locator('#charback').click();
  await expect(party(page).getByRole('button', { name: 'Go on with Ada' })).toHaveCount(0); expect(await chars(page)).toHaveLength(1); expect(await seated(page)).toEqual([]);
});

test('a reload keeps a half-made character: My characters says so, and a tap goes on with it', async ({ app, page }) => {
  await ownStorage(page); await page.setViewportSize({ width: 320, height: 640 }); await page.goto(PLAY); await ready(page);
  await page.locator('.startscreen').getByRole('button', { name: 'Characters' }).click(); await panel(page).getByRole('button', { name: 'New', exact: true }).click(); await page.locator('#chcrname').fill('Wanda');
  await page.reload(); await ready(page); await page.locator('.startscreen').getByRole('button', { name: 'Characters' }).click();
  const card = panel(page).locator('.ch-card').first(); await expect(card).toContainText('Wanda'); await expect(card).toContainText('Not finished'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/half-list.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await card.getByRole('button', { name: /open/ }).click(); await expect(page.locator('#chcrname')).toHaveValue('Wanda');
});

test('Edit left half typed comes back; HP lost and XP won meanwhile are not undone by Save', async ({ app, page }) => {
  await solo(page); const id = await make(page, 'Mira'); await page.evaluate(id => window.__pd.showSheet(id), id);
  await panel(page).getByRole('button', { name: 'Edit', exact: true }).click(); await page.locator('#chname').fill('Mira the Bold'); await page.locator('#charback').click(); await expect(panel(page)).toBeHidden();
  await page.evaluate(id => { const o = window.__pd.charOps; o.hp(id, 'damage', 5); o.edit(id, { xp: 120 }); }, id);
  await page.evaluate(() => import('/src/table/sheets.js').then(m => m.homeSheets())); await expect(bar(page)).toContainText('Edit Mira the Bold'); await bar(page).click(); await expect(page.locator('#chname')).toHaveValue('Mira the Bold');
  await panel(page).getByRole('button', { name: 'Save', exact: true }).first().click(); const c = (await chars(page))[0]; expect(c).toMatchObject({ name: 'Mira the Bold', xp: 120, hp: { max: 12, cur: 7 } });
  await page.locator('#charback').click(); await expect(bar(page)).toBeHidden();
  // looked at and not touched: nothing is kept
  await page.evaluate(id => window.__pd.showSheet(id), id); await panel(page).getByRole('button', { name: 'Edit', exact: true }).click(); await page.locator('#charback').click(); await expect(bar(page)).toBeHidden();
});
