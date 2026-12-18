// Sheet pane stage 1 (docs/design/sheet-pane.md): the character sheet lives in the side pane; the bag is for writing.
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await app.open({ seed: 3 });
  return page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 } }); return id; });
}
test('Use in the bag closes it and shows the sheet in the side pane, mat visible', async ({ app, page }) => {
  await setup(page, app); await app.nav.openSheet();
  await expect(page.locator('#bagsheet')).toBeHidden();
  await expect(page.locator('#sheetpane #charlist .ch-subtab').first()).toBeVisible();
  await expect(page.locator('#paneltabs [data-pane=sheet]')).toHaveAttribute('aria-selected', 'true');
});
test('Edit and Notes go to the bag; closing the bag returns to the sheet in the pane', async ({ app, page }) => {
  await setup(page, app); await app.nav.openSheet();
  await page.locator('#charlist button:has-text("Edit")').first().click();
  await expect(page.locator('#bagsheet #charlist')).toBeVisible();
  await page.locator('#sheetclose').click();
  await expect(page.locator('#sheetpane #charlist .ch-subtab').first()).toBeVisible();
  await page.locator('#charlist .ch-subtab[data-sub=log]').click(); await expect(page.locator('#bagsheet')).toBeHidden();   // the log stays in the pane
  await page.locator('#chnotesbox > summary').click();   // opening Notes (a keyboard job) goes to the bag
  await expect(page.locator('#bagsheet #charlist')).toBeVisible(); await expect(page.locator('#bagsheet #chnotesbox')).toHaveAttribute('open', '');
});
test('Items use and the Character log stay in the pane', async ({ app, page }) => {
  await setup(page, app); await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab[data-sub=items]').click(); await expect(page.locator('#sheetpane #charlist')).toBeVisible(); await expect(page.locator('#bagsheet')).toBeHidden();
  await page.locator('#charlist .ch-subtab[data-sub=log]').click(); await expect(page.locator('#bagsheet')).toBeHidden();
});
test('with no active character the Sheet tab offers the bag', async ({ app, page }) => {
  await setup(page, app); await app.nav.toPlay(); await page.locator('#paneltabs [data-pane=sheet]').click();
  await expect(page.locator('#sheetnone')).toBeVisible(); await page.locator('#sheetnonebag').click(); await expect(page.locator('#bagsheet')).toBeVisible();
});
