// v5.2b/c: the map pane on two pages (loopback net): DM creates and paints, places a token, a player moves it tap-tap, fog hides cells from the player. Screenshots for owner review.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';

const cell = async (page, x, y) => page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));

test('DM builds a room, places a token; the player previews and commits a move; fog hides unrevealed cells', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  // paint a wall at (3,1) by the Wall tool
  await page.locator('#tabledrawer select[aria-label="Paint tool"]').selectOption({ label: 'Wall' }); await cell(page, 3, 1);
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
  await canvasB.click(await on(canvasB, { x: 1 * 40 + 20, y: 1 * 40 + 20 }));
  await canvasB.click(await on(canvasB, { x: 5 * 40 + 20, y: 1 * 40 + 20 }));
  await expect(b.locator('#tabledrawer')).toContainText('Tap again to move');
  await b.screenshot({ path: 'test-results/shots/map-preview.png' });
  // P23-2 a: a second tap on the chosen token keeps it chosen; with nothing chosen, a tap on a square is about your own token
  const tap = (x, y) => on(canvasB, { x: x * 40 + 20, y: y * 40 + 20 }).then(p => canvasB.click(p)), preview = b.locator('#tabledrawer .mapstatus');
  await tap(1, 1); await expect(preview).toContainText('Tap a destination'); await tap(1, 1); await expect(preview).toContainText('Tap a destination'); await b.screenshot({ path: 'test-results/shots/map-chosen.png' }); await tap(5, 1); await expect(preview).toContainText('Tap again to move');
  expect(await preview.evaluate(e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; })).toBe(true); await b.screenshot({ path: 'test-results/shots/map-status-low.png' });   // on a low screen too, where the board runs off the bottom
  await canvasB.click(await on(canvasB, { x: 5 * 40 + 20, y: 1 * 40 + 20 }));
  await until(page, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 5 && p.y === 1));
  const use = await page.evaluate(() => Object.values(window.__pdTable.view().game.use)[0]);
  await until(b, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 5 && p.y === 1)); await expect(preview).not.toContainText('Tap'); await tap(6, 3); await expect(preview).toContainText('Tap again to move 10 ft');
  expect(use.ft).toBeGreaterThanOrEqual(20);   // 4 columns of travel around a wall, never the straight 20 through it
  await page.screenshot({ path: 'test-results/shots/map-dm.png' });
  // fog: hide all, the player's projection becomes unknown
  await page.getByRole('button', { name: 'Hide all' }).click();
  await until(b, () => window.__pdTable.view().game.map.cells.every(c => c === 'u'));
  expect(await b.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('"o"');
  await b.screenshot({ path: 'test-results/shots/map-player-fog.png' });
});

test('leaving a hostile reach warns the mover, then prompts the DM; Pass clears it on both pages', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' }); await cell(page, 2, 2);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 7, max: 7 } }] }; });
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Goblin' }); await cell(page, 3, 2);
  await page.locator('#tabledrawer select[aria-label="Movement mode"]').selectOption('any');
  await until(b, () => { const g = window.__pdTable.view().game; return Object.keys(g.pos).length === 2 && g.mode.move === 'any'; });
  await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.some(r => r.name === 'Goblin'); });   // the turn is published once the token is visible; a later turn change would drop the player's selection
  const cb = b.locator('#tabledrawer canvas');
  await cb.click(await on(cb, { x: 2 * 40 + 20, y: 2 * 40 + 20 })); await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 }));
  await expect(b.locator('#tabledrawer')).toContainText("provokes an opportunity attack");
  await b.screenshot({ path: 'test-results/shots/map-oa-warning.png' });
  await cb.click(await on(cb, { x: 0 * 40 + 20, y: 2 * 40 + 20 }));   // move anyway
  await expect(page.locator('#tabledrawer')).toContainText('Goblin can attack Thorn');
  await page.screenshot({ path: 'test-results/shots/map-oa-prompt.png' });
  await page.getByRole('button', { name: 'Pass' }).click();
  await until(b, () => window.__pdTable.view().game.oa.length === 0);
});

test('DM picks a sample map; the player sees it, and replacing an existing map asks first (PD-335)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.locator('#tabledrawer select[aria-label="Sample map"]').selectOption('tavern');
  await page.getByRole('button', { name: 'Use sample map' }).click();
  await until(b, () => { const m = window.__pdTable.view().game.map; return !!m && m.w === 24 && m.h === 14; });
  await page.screenshot({ path: 'test-results/shots/map-sample-tavern.png' });
  await page.locator('#tabledrawer select[aria-label="Sample map"]').selectOption('bridge');
  await page.getByRole('button', { name: 'Use sample map' }).click();
  await expect(page.getByRole('button', { name: 'Use sample map' })).toContainText('Replace this map? Tap again');
  await page.getByRole('button', { name: 'Use sample map' }).click();
  await until(b, () => { const m = window.__pdTable.view().game.map; return !!m && m.h === 18; });
  await b.screenshot({ path: 'test-results/shots/map-sample-bridge-player.png' });
});
