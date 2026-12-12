// Characters: the design chooser, the Use (select) action and the bag header's design / set / character slots (PD-142.14.24 and .27).
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await app.open();
  return page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const a = o.create('Anya'), b = o.create('Bram'); return [a, b]; });
}
test('selecting is its own action: opening a card does not select; Use does, the header shows it, and the x clears it', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await expect(page.locator('#bagcharname')).toHaveText('No character');
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  await page.locator(`#charlist [data-id="${a}"]`).click(); await expect(page.locator('#bagcharname')).toHaveText('No character');   // viewing a card/sheet is not selecting
  await page.locator(`.ch-use[data-use="${a}"]`).first().click();
  await expect(page.locator('#bagcharname')).toHaveText('Anya'); await expect(page.locator('#bagcharx')).toBeVisible();
  expect(await page.evaluate(() => window.__pd.bag.active.character)).toBe(a);
  await page.click('#bagcharx'); await expect(page.locator('#bagcharname')).toHaveText('No character');
});
test('a character can be given a bag design; the card shows it and Use puts it on the mat', async ({ app, page }) => {
  const [a] = await setup(page, app);
  const pick = await page.evaluate(() => { const b = window.__pd.bag; if (b.designs.length < 2) b.designs.push({ ...structuredClone(b.designs[0]), id: 'dz-two', name: 'Second' }); return b.designs[1].id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${a}"]`).click();
  await page.getByRole('button', { name: 'Edit' }).click(); await page.click(`#chdesigns [data-d="${pick}"]`); await page.locator('.ch-acts .btn.pri', { hasText: 'Save' }).click();
  expect(await page.evaluate(id => window.__pd.charOps.find(id).design, a)).toBe(pick);
  await page.locator(`.ch-use[data-use="${a}"]`).first().click();
  await expect.poll(() => page.evaluate(() => window.__pd.bag.active.design)).toBe(pick);
});
test('the character design chip shows on their roll-log lines and initiative row', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await page.evaluate(id => { const b = window.__pd.bag; window.__pd.charOps.edit(id, { design: b.designs[0].id }); b.log.push({ ts: Date.now(), set: 'Test', notation: 'd20', total: '12', character: id }); b.init = { rows: [{ name: 'Anya', total: 12, kind: 'pc', cid: id }], turn: 0, round: 1 }; }, a);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); // open bag to be sure state is live
  await page.evaluate(() => document.querySelector('#paneltabs [data-pane="log"]').click());
  await expect(page.locator('#logpanel .le .lithumb')).toHaveCount(1);
  await expect(page.locator('#logpanel .lir .lithumb')).toHaveCount(1);
});
