// PD-342 E3: the Encounter card drives the flow on two pages (loopback net): start, queue and retract, release, a visible monster rolls initiative, turns, end.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';

const cell = async (page, x, y) => page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));

test('encounter: queue, retract, release, monster appears, initiative, turn, end', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' });
  await cell(page, 1, 1);
  await page.getByRole('button', { name: 'Start encounter' }).click();
  await until(b, () => window.__pdTable.view().game.enc && window.__pdTable.view().game.enc.phase === 'free');
  // the player's tap-tap now queues instead of moving
  const cv = b.locator('#tabledrawer canvas'), at = (x, y) => on(cv, { x: x * 40 + 20, y: y * 40 + 20 });
  await cv.click(await at(1, 1)); await cv.click(await at(3, 1)); await cv.click(await at(3, 1));
  await until(page, () => window.__pdTable.view().game.enc.queue.length === 1);
  await expect(b.locator('#tabledrawer')).toContainText('Retract');
  const note = b.locator('#tabledrawer').getByText('Move queued. The DM releases it');   // the note lasts as long as the move waits (run 7 friction 002)
  await expect(note).toBeVisible();
  await b.getByRole('button', { name: 'Retract' }).click();
  await until(page, () => window.__pdTable.view().game.enc.queue.length === 0);
  await expect(note).toHaveCount(0);
  await cv.click(await at(1, 1)); await cv.click(await at(3, 1)); await cv.click(await at(3, 1));
  await until(page, () => window.__pdTable.view().game.enc.queue.length === 1);
  await page.getByRole('button', { name: 'Next move' }).click();
  await until(b, () => Object.values(window.__pdTable.view().game.pos).some(p => p.x === 3 && p.y === 1));
  await expect(note).toHaveCount(0);
  // a monster shows up: initiative rolls by itself
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Goblin', x: 6, y: 1 }));
  await until(b, () => window.__pdTable.view().game.enc.phase === 'combat');
  const e = await b.evaluate(() => window.__pdTable.view().game.enc);
  expect(e.order.length).toBe(2); expect(e.round).toBe(1);
  // whoever is up ends their turn (the DM can always); then the goblin falls and the fight ends
  await page.getByRole('button', { name: 'End turn' }).click();
  await page.getByRole('button', { name: 'Down / fled' }).click();
  await until(b, () => window.__pdTable.view().game.enc.phase === 'free');
  await b.screenshot({ path: 'test-results/shots/enc-free-again.png' });
});

test('populate scene puts monsters and a reward line on the board for the DM', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await page.getByRole('button', { name: 'Create map' }).click();
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.getByRole('button', { name: 'Place token' }).click();
  await page.locator('#tabledrawer select[aria-label="Token to place"]').selectOption({ label: 'Thorn' });
  await page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: 1 * 40 + 20, y: 1 * 40 + 20 }));
  await page.getByRole('button', { name: 'Populate scene' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('Reward:');
  await until(page, () => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'm') && window.__pdTable.view().game.loot.some(l => l.id === 'reward'));   // hidden until revealed: the new map is all open, so they arrive at once
  const l = await page.evaluate(() => window.__pdTable.view().game.loot.find(q => q.id === 'reward'));
  await page.evaluate(([x, y]) => window.__pdTable.submit('g/place', { key: 'c:thorn', x: Math.max(0, x - 1), y }), [l.x, l.y]).catch(() => {});
  await page.evaluate(id => window.__pdTable.submit('g/take', { id, key: 'c:thorn' }), 'reward');
  await until(page, () => window.__pdTable.view().game.found.some(f => f.id === 'reward'));
});
