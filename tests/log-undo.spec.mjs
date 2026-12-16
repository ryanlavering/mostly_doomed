// Owner 2026-12-16: every undoable change leaves a line in the roll log; the newest can be undone from the log (after asking) when the toast is gone.
import { test, expect } from './helpers/app.mjs';

const setup = async app => app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { purse: { gp: 20 } }); return id; });
const state = (app, id) => app.run((pd, id) => { const c = pd.charOps.find(id); return { gp: c.purse.gp ?? 0, items: c.items.map(i => i.name) }; }, id);
const item = (page, name) => page.locator('#logpanel .le.note', { hasText: new RegExp('Bought ' + name), hasNotText: /Undone:/ });
const buy = async (page, q) => { await page.fill('#chshopq', q); await page.locator('#chshopres .ch-shopitem').first().getByRole('button', { name: 'Buy' }).click(); };

test('an undoable change is in the log; after the toast is gone the log can undo it, with a confirm, and the state is restored', async ({ app, page }) => {
  await app.open({ seed: 3 }); const id = await setup(app); await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Items/ }).first().click(); await page.locator('#chshop summary').click(); await buy(page, 'rope');
  const bought = await state(app, id); expect(bought.items.length).toBe(1); expect(bought.gp).toBeLessThan(20);
  await page.click('#undotoastx');   // the toast is gone: only the log is left
  await app.nav.openLog();
  const line = item(page, 'Rope'); await expect(line).toBeVisible();
  await line.locator('[data-act="log-undo"]').click();
  await expect(line).toContainText('Undo this change?'); await line.getByRole('button', { name: 'Keep' }).click();   // no is no
  expect(await state(app, id)).toEqual(bought);
  await line.locator('[data-act="log-undo"]').click(); await line.locator('[data-act="log-undo-yes"]').click();
  expect(await state(app, id)).toEqual({ gp: 20, items: [] });
  await expect(item(page, 'Rope')).toContainText('undone'); await expect(page.locator('#logpanel .le.note', { hasText: /Undone: Bought Rope/ })).toBeVisible();
  await expect(page.locator('#logpanel [data-act="log-undo"]')).toHaveCount(0);
});

test('only the newest change can be undone from the log; older lines and every line after a reload simply have no Undo link', async ({ app, page }) => {
  await app.open({ seed: 3 }); const id = await setup(app); await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Items/ }).first().click(); await page.locator('#chshop summary').click();
  await buy(page, 'rope'); await buy(page, 'torch'); await page.click('#undotoastx');
  await app.nav.openLog();
  await expect(page.locator('#logpanel .le.note', { hasText: /Bought/ })).toHaveCount(2);
  await expect(page.locator('#logpanel [data-act="log-undo"]')).toHaveCount(1);
  await expect(item(page, 'Rope')).not.toContainText('expired'); await expect(item(page, 'Rope').locator('[data-act="log-undo"]')).toHaveCount(0); await expect(item(page, 'Torch').locator('[data-act="log-undo"]')).toBeVisible();
  await page.locator('[data-act="log-undo"]').click(); await page.locator('[data-act="log-undo-yes"]').click();
  expect((await state(app, id)).items.length).toBe(1);   // only the torch went back
  await page.reload(); await app.ready(); await app.nav.openLog();
  await expect(page.locator('#logpanel [data-act="log-undo"]')).toHaveCount(0); await expect(item(page, 'Rope')).not.toContainText('expired'); await expect(item(page, 'Rope').locator('[data-act="log-undo"]')).toHaveCount(0);
});

test('the toast Undo and the log agree: undoing from the toast marks the log line undone', async ({ app, page }) => {
  await app.open({ seed: 3 }); const id = await setup(app); await app.nav.openSheet();
  await page.locator('#charlist .ch-subtab', { hasText: /^Items/ }).first().click(); await page.locator('#chshop summary').click(); await buy(page, 'rope');
  await page.click('#undotoastbtn'); expect(await state(app, id)).toEqual({ gp: 20, items: [] });
  await app.nav.openLog(); await expect(item(page, 'Rope')).toContainText('undone'); await expect(page.locator('#logpanel [data-act="log-undo"]')).toHaveCount(0);
});
