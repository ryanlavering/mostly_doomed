// PD-435: a character's name at the table opens their sheet; a sheet held on another device is not offered.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openSheet } from './helpers/table.mjs';

test('a player taps their own name and the sheet opens: in the side pane on a desktop, with the table closed on a phone', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 1280, height: 800 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await expect(page.locator('#tabledrawer .namelink[data-sheet="thorn"]')).toHaveCount(0);   // the DM's device does not hold this sheet
  const name = b.locator('#tabledrawer .namelink[data-sheet="thorn"]').first();
  await openSheet(b, 'party'); await b.evaluate(() => { for (const d of document.querySelectorAll('#tabledrawer details')) d.open = true; });
  await name.click();
  await expect(b.locator('#sheetpane #charlist')).toBeVisible(); await expect(b.locator('#sheetpane')).toContainText('Thorn'); await expect(b.locator('#tabledrawer')).toBeVisible();
  await b.screenshot({ path: 'test-results/shots/pd435-desktop.png' });
  await b.setViewportSize({ width: 390, height: 844 }); await openSheet(b, 'party'); await name.click();
  await expect(b.locator('#tabledrawer')).toBeHidden(); await expect(b.locator('#sheetpane')).toContainText('Thorn');
  await expect(b.locator('#sheetpane #charlist')).toBeVisible(); await expect.poll(() => b.locator('aside').evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThan(300);   // the full sheet, not the strip
  await b.screenshot({ path: 'test-results/shots/pd435-phone.png' });
});
