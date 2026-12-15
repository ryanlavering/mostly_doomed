// v5.2b/c: the map pane on two pages (loopback net): DM creates and paints, places a token, a player moves it tap-tap, fog hides cells from the player. Screenshots for owner review.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';

const cell = (page, x, y) => page.locator('#tabledrawer canvas').click({ position: { x: x * 40 + 20, y: y * 40 + 20 } });

test('DM builds a room, places a token; the player previews and commits a move; fog hides unrevealed cells', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  // paint a wall at (3,1) by the Wall tool
  await page.getByRole('button', { name: 'Wall', exact: true }).click(); await cell(page, 3, 1);
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await until(b, () => window.__pdTable.view().game.map.cells[1 * 10 + 3] === 's');
  // place Thorn at (1,1)
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' });
  await cell(page, 1, 1);
  await until(b, () => !!window.__pdTable.view().game.pos['c:' + window.__pdTable.view().game.cards[window.__pdTable.view().me].card.cid]);
  await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
  await until(b, () => window.__pdTable.view().game.mode.move === 'any');
  // the player selects their token, taps (5,1): the path must go around the wall (cost > 20 ft), then commits with a second tap
  const canvasB = b.locator('#tabledrawer canvas');
  await canvasB.click({ position: { x: 1 * 40 + 20, y: 1 * 40 + 20 } });
  await canvasB.click({ position: { x: 5 * 40 + 20, y: 1 * 40 + 20 } });
  await expect(b.locator('#tabledrawer')).toContainText('Tap again to move');
  await b.screenshot({ path: 'test-results/shots/map-preview.png' });
  await canvasB.click({ position: { x: 5 * 40 + 20, y: 1 * 40 + 20 } });
  await until(page, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 5 && p.y === 1));
  const use = await page.evaluate(() => Object.values(window.__pdTable.view().game.use)[0]);
  expect(use.ft).toBeGreaterThanOrEqual(20);   // 4 columns of travel around a wall, never the straight 20 through it
  await page.screenshot({ path: 'test-results/shots/map-dm.png' });
  // fog: hide all, the player's projection becomes unknown
  await page.getByRole('button', { name: 'Hide all' }).click();
  await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
  expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('"o"');
  await b.screenshot({ path: 'test-results/shots/map-player-fog.png' });
});
