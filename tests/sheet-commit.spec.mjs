// Sheet pane rev 3: pending rolls (pick-up changes nothing), one snapshot per commit, casts that commit on tap (Failed vs Undo cast).
import { test, expect } from './helpers/app.mjs';
async function setup(app) {
  await app.open({ seed: 5 });
  return app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { class: 'Wizard', level: 3, hp: { max: 14, cur: 14 } }); o.addItem(id, { name: 'Burning Hands', type: 'generic', uses: null }); o.addItem(id, { name: 'Potion', type: 'generic', uses: 2 }); pd.bag.log.length = 0; return { id, key: o.find(id).items[0].id, pot: o.find(id).items[1].id }; });
}
const state = (app, id) => app.run((pd, id) => ({ used: ((pd.charOps.find(id).slots || {}).used || {})[1] || 0, log: pd.bag.log.length, init: ((pd.bag.init || {}).rows || []).length, pot: pd.charOps.find(id).items[1].uses }), id);

test('a tapped row is only pending: Pick up changes nothing, and so does Esc', async ({ app, page }) => {
  const { id } = await setup(app); const before = await state(app, id);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'init', 'mat'), { id });
  await expect(page.locator('#pickup')).toBeVisible();
  await page.locator('#pickup').click(); await expect(page.locator('#pickup')).toBeHidden();
  expect(await state(app, id)).toEqual(before);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'init', 'mat'), { id }); await expect(page.locator('#pickup')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('#pickup')).toBeHidden();
  expect(await state(app, id)).toEqual(before);
});

test('one Undo restores a quick initiative roll: log line and tracker row go together', async ({ app, page }) => {
  const { id } = await setup(app); const before = await state(app, id);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'init', 'quick'), { id });
  const after = await state(app, id); expect(after.log).toBe(before.log + 1); expect(after.init).toBe(before.init + 1);
  await expect(page.locator('#undotoast')).toBeVisible(); await page.click('#undotoastbtn');
  expect(await state(app, id)).toEqual(before);
});

test('a save spell commits on tap: Failed keeps the slot and marks the log, Undo cast gives it back and removes the line', async ({ app, page }) => {
  const { id, key } = await setup(app); const before = await state(app, id);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'sdc:' + a.key, 'mat'), { id, key });
  await expect(page.locator('#castbar')).toBeVisible(); expect((await state(app, id)).used).toBe(before.used + 1);
  await expect(page.locator('#pickup')).toBeHidden();   // a save spell puts nothing on the mat
  await page.click('#castundo'); expect(await state(app, id)).toEqual(before); await expect(page.locator('#castbar')).toBeHidden();
  await app.run((pd, a) => pd.sheetRoll(a.id, 'sdc:' + a.key, 'mat'), { id, key });
  await page.click('#castfailed'); await expect(page.locator('#castbar')).toBeHidden();
  const s = await state(app, id); expect(s.used).toBe(before.used + 1); expect(s.log).toBe(before.log + 1);
  expect(await app.run(pd => pd.bag.log.at(-1).failed)).toBe(true);
});

test('Undo only reaches back one commit: a newer roll replaces the offer, the older cast stands', async ({ app, page }) => {
  const { id, key } = await setup(app); const before = await state(app, id);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'sdc:' + a.key, 'mat'), { id, key });
  await app.run((pd, a) => pd.sheetRoll(a.id, 'init', 'quick'), { id });
  await expect(page.locator('#castbar')).toBeHidden(); await page.click('#undotoastbtn');
  const s = await state(app, id); expect(s.used).toBe(before.used + 1); expect(s.init).toBe(before.init);
});

test('PD-417: the Undo bar goes by itself and the log line keeps the Undo; with the sheet open the bar is at the bottom, not over the sheet', async ({ app, page }) => {
  await page.clock.install(); await page.setViewportSize({ width: 390, height: 844 }); const { id } = await setup(app); const before = await state(app, id);
  await app.run((pd, a) => pd.sheetRoll(a.id, 'init', 'quick'), { id }); const bar = page.locator('#undotoast'); await expect(bar).toBeVisible();
  await app.nav.openBag(); const r = await bar.boundingBox(); expect(r.y + r.height).toBeGreaterThan(844 - 24);
  await page.screenshot({ path: 'test-results/shots/pd417-undo-sheet.png' });
  await page.clock.runFor(13000); await expect(bar).toBeHidden(); expect((await state(app, id)).log).toBe(before.log + 1);
  await page.locator('#bagsheet').getByRole('button', { name: 'Close', exact: true }).click(); await app.nav.openLog(); const u = page.locator('#logpanel [data-act="commit-undo"]'); await expect(u).toHaveCount(1); await u.click(); await page.getByRole('button', { name: 'Keep' }).click(); await u.click(); await page.screenshot({ path: 'test-results/shots/pd417-undo-log.png' });
  await page.locator('[data-act="commit-undo-yes"]').click(); expect(await state(app, id)).toEqual(before);
});
