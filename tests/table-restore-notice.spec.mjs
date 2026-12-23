// A restore is told to the players: the notice stood in the DM's own part of the page and nobody saw it.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';

test('two phones: players are told when the DM puts the table back; the DM is not', async ({ app, page, context }) => {
  test.setTimeout(60000); const b = await twoPlayers(app, page, context); await page.getByRole('button', { name: 'Create map' }).click(); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const { captureNow, restoreSnap, loadStore } = await import('/src/table/snapctl.js'), t = window.__pdTable; captureNow(t, t.view().game, 'snap', 'Before the bridge'); restoreSnap(t, t.view().game, loadStore(t).snaps.at(-1)); });
  const told = b.locator('#tabledrawer [data-restored]'); await expect(told).toContainText('The DM put the table back to "Before the bridge".'); await expect(page.locator('#tabledrawer [data-restored]')).toHaveCount(0);
  await told.getByRole('button', { name: 'OK' }).click(); await expect(told).toHaveCount(0);
});
