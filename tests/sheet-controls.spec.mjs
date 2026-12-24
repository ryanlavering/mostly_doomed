// What the sheet itself offers beyond its rows: the jump row, switching character by the name, advantage from the quick-roll button.
// Ported from Pretty Dice's audit-fixes spec (PD-285, PD-292, PD-293).
import { test, expect } from './helpers/app.mjs';

async function fighter(page, app, vp) {
  await app.open({ seed: 3 }); if (vp) await page.setViewportSize(vp);
  const id = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hitDie: 10, hp: { max: 28, cur: 28 }, stats: { str: { base: 16 } }, items: [{ id: 'ls', name: 'Longsword', type: 'melee', equipped: true }] }); return id; });
  await app.nav.openSheet();
  return id;
}

test('PD-285: the jump row opens a shut fold and brings the Skills heading into view', async ({ app, page }) => {
  await app.open({ storage: { 'mostlydoomed.sheetFolded': { skill: true } } }); await page.setViewportSize({ width: 390, height: 700 });
  await page.evaluate(() => window.__pd.charOps.create('Brann')); await app.nav.openSheet();
  await expect(page.locator('#chjump button')).toHaveText(['Checks', 'Saves', 'Skills']);
  await expect(page.locator('#charlist [data-key="skill:perception"]')).toBeHidden();
  await page.locator('#chjump button[data-jump="skill"]').click();
  await expect(page.locator('#charlist [data-key="skill:perception"]')).toBeVisible();
  const top = await page.locator('#charlist [data-fold="skill"]').evaluate(e => e.getBoundingClientRect().top); expect(top).toBeLessThan(400);
});

test('PD-292: the name is a chooser that switches character in two taps; a lone character has none', async ({ app, page }) => {
  await fighter(page, app); await expect(page.locator('#chchooser')).toHaveCount(0);
  const other = await page.evaluate(() => { const o = window.__pd.charOps, i = o.create('Mira'); o.edit(i, { class: 'Wizard', level: 3 }); return i; });
  await app.nav.openSheet('Brann');
  await expect(page.locator('#chchooser optgroup[label="Play as"] option')).toHaveCount(2);
  await page.locator('#chchooser').selectOption({ label: 'Mira' });
  await expect(page.locator('#charlist .ch-t')).toContainText('Mira');
  expect(await page.evaluate(() => window.__pd.bag.active.character)).toBe(other);
});

test('PD-293: Shift-click and a hold on the quick-roll button roll with advantage; a plain tap does not', async ({ app, page }) => {
  await fighter(page, app);
  const zap = page.locator('#charlist button[aria-label^="Quick roll Longsword attack"]'), last = () => page.evaluate(() => ({ n: window.__pd.bag.log.length, notation: window.__pd.bag.log.at(-1).notation }));
  await zap.click(); expect(await last()).toEqual({ n: 1, notation: '1d20+5' });
  await zap.click({ modifiers: ['Shift'] }); expect(await last()).toEqual({ n: 2, notation: '2d20kh1+5' });
  await zap.scrollIntoViewIfNeeded(); const box = await zap.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
  expect(await last()).toEqual({ n: 3, notation: '2d20kh1+5' });   // the hold rolled once, and the release did not roll again
  expect(await page.evaluate(() => { const c = window.__pd.charOps.list()[0]; return !(c.active && (c.active.adv || c.active.dis)); })).toBe(true);
});
