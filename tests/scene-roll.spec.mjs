// PD-450: from "Just me" to free movement on a rolled scene: the card, a roll, a hand pick, Begin.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';

test('roll the scene, change a row by hand, Begin: the party stands on the new map and play has started', async ({ app, page }) => {
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'); await expect(card).toBeVisible(); await expect(card.locator('[data-begin]')).toBeDisabled();
  await card.locator('[data-rollall]').click(); await expect(card.locator('select').first()).not.toHaveValue('');
  for (const [id, n] of [['place', '8'], ['weather', '6'], ['time', '2'], ['trouble', '1']]) await card.locator(`[data-scenerow="${id}"] select`).selectOption(n);
  await expect(card.locator('.scenewords')).toContainText('A forest at noon, in fog.'); await expect(card.locator('.scenewords')).toContainText('25 ft');
  await expect(card.locator('[data-begin]')).toBeDisabled();   // nobody to play yet
  await randomIntoParty(page); await randomIntoParty(page); await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(2); await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400); await page.screenshot({ path: 'test-results/shots/scene-card.png' });
  expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(1);
  await card.locator('[data-begin]').click();
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length; }), { timeout: 15000 }).toBe(2);
  const g = await page.evaluate(() => { const g = window.__pdTable.view().game; return { mood: g.map.mood, label: g.map.label, pub: JSON.stringify(g.map) }; });
  expect(g.mood).toEqual({ far: 5, time: 'noon', sky: 'fog', out: true }); expect(g.label).toBe('Forest, noon, fog'); expect(g.pub).not.toMatch(/ambush|seed|entries/i);
  await page.waitForTimeout(500); await page.screenshot({ path: 'test-results/shots/scene-board.png' }); expect(errs).toEqual([]);
});
