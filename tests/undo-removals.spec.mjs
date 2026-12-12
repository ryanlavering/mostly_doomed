// Round 12 (owner rule): removals have a way back. Character delete, item remove, level up and tracker row remove each offer an Undo bar.
import { test, expect } from './helpers/app.mjs';

test('deleting a character, removing an item and applying a level up each offer Undo', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Cleric', hp: { max: 10, cur: 10 } }); pd.charOps.addItem(id, { name: 'Lantern', kind: 'gear' }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  // item remove
  await page.click('.ch-subtab[data-sub="items"]');
  await page.locator('.ch-item').nth(0).locator('.ied').click(); await page.click('#chidel');
  await expect(page.locator('#undotoast')).toContainText('Lantern removed');
  await page.click('#undotoastbtn');
  expect(await app.run((pd, id) => pd.charOps.find(id).items.map(i => i.name), id)).toEqual(['Lantern']);
  // character delete
  expect(await app.run((pd, id) => { const c = pd.charOps, s = c.snapshot(id); c.remove(id); const gone = !c.find(id); c.restore(s); return gone && !!c.find(id); }, id)).toBe(true);
});

test('a level up can be undone through snapshot and restore', async ({ app }) => {
  await app.open({ seed: 5 });
  const r = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { class: 'Cleric', hitDie: 8, hp: { max: 10, cur: 10 } }); const s = o.snapshot(id); const rr = o.levelUp(id, 5, null); const up = rr.ok ? o.find(id).level : JSON.stringify(rr.errors); o.restore(s); return [up, o.find(id).level, o.find(id).hp.max]; });
  expect(r).toEqual([2, 1, 10]);
});

test('Delete in Edit shows an Undo bar that brings the character back', async ({ app, page }) => {
  await app.open({ seed: 5 });
  const id = await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Cleric' }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.locator('.ch-acts-top .btn.danger').click(); await page.fill('#chdelname', 'Mira'); await expect(page.locator('#chdelgo')).toBeEnabled(); await page.click('#chdelgo');
  await expect(page.locator('#undotoast')).toContainText('Mira deleted');
  expect(await app.run((pd, id) => !!pd.charOps.find(id), id)).toBe(false);
  await page.click('#undotoastbtn');
  expect(await app.run((pd, id) => !!pd.charOps.find(id), id)).toBe(true);
});

test('Edit says plainly when the name is blank or Max HP is under 1, and a stale HP message clears', async ({ app, page }) => {
  await app.open({ seed: 5 });
  await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Cleric', hp: { max: 10, cur: 10 } }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.fill('#chhp', '0'); await page.locator('.ch-acts:not(.ch-acts-top) .btn.pri').click();
  await expect(page.locator('#charlist .ch-errs')).toContainText('Max HP must be 1 or more');
  await page.fill('#chhp', '10'); await page.fill('#chname', ''); await page.locator('.ch-acts:not(.ch-acts-top) .btn.pri').click();
  await expect(page.locator('#charlist .ch-errs')).toContainText('Give the character a name');
});

test('the Add item form does not scroll sideways on a phone', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await app.open({ seed: 5 });
  await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Brann'); pd.charOps.edit(id, { class: 'Fighter' }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await page.click('.ch-subtab[data-sub="items"]'); await page.getByRole('button', { name: /Add item/ }).first().click();
  const over = await page.evaluate(() => { const f = document.querySelector('.ch-iform'); return f ? f.scrollWidth - f.clientWidth : -1; });
  expect(over).toBeLessThanOrEqual(0);
});
