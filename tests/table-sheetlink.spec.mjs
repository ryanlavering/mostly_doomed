// PD-435: a character's name at the table opens their sheet; a sheet held on another device is not offered.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openSheet } from './helpers/table.mjs';

test('a player taps their own name and the sheet opens: in the characters panel, on a desktop and on a phone', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 1280, height: 800 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await expect(page.locator('#tabledrawer .namelink[data-sheet="thorn"]')).toHaveCount(0);   // the DM's device does not hold this sheet
  const name = b.locator('#tabledrawer .namelink[data-sheet="thorn"]').first();
  await openSheet(b, 'party'); await b.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details')) d.open = true; });
  await name.click();
  const panel = b.locator('#charpanel');
  await expect(panel.locator('#charlist .ch-sheet')).toBeVisible(); await expect(panel).toContainText('Thorn');
  await b.screenshot({ path: 'test-results/shots/pd435-desktop.png' });
  await b.locator('#charback').click(); await expect(panel).toBeHidden(); await expect(b.locator('#tabledrawer')).toBeVisible();
  await b.setViewportSize({ width: 390, height: 844 }); await openSheet(b, 'party'); await name.click();
  await expect(panel.locator('#charlist .ch-sheet')).toBeVisible(); await expect(panel).toContainText('Thorn');
  expect(await panel.evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThan(300);
  await b.screenshot({ path: 'test-results/shots/pd435-phone.png' });
});
