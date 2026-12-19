// PD-342 E2: maps saved in the bag survive the bag model's cleanup and load back into the DM's map.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';

test('save a map in the bag, change the board, load the saved one back', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' });
  await page.locator('#tabledrawer canvas').click({ position: { x: 3 * 40 + 20, y: 3 * 40 + 20 } });
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.getByRole('button', { name: 'Save map' }).click();
  await until(page, () => window.__pd.savedMaps().length === 1);
  expect(await page.evaluate(() => window.__pd.savedMaps()[0].enc.startsWith('10x10:'))).toBe(true);
  // a bag round trip keeps it, a junk entry is dropped
  const kept = await page.evaluate(async () => { const m = await import('/src/bagmodel.js'); const b = JSON.parse(JSON.stringify(window.__pd.bag)); b.maps.push({ id: 'x', name: 'bad', enc: 'nonsense' }); return m.parseBag(b).bag.maps.length; });
  expect(kept).toBe(1);
  await page.getByRole('button', { name: 'New map' }).click();
  await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await until(page, () => window.__pdTable.view().game.map && window.__pdTable.view().game.map.cells[3 * 10 + 3] === 's');
});
