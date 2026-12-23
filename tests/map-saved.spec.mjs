// PD-342 E2: maps saved in the bag survive the bag model's cleanup and load back into the DM's map.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on, createMap, ink, done, wholeMap, openSheet, closeSheet } from './helpers/table.mjs';

test('save a map in the bag, change the board, load the saved one back', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await createMap(page);
  await until(page, () => !!window.__pdTable.view().game.map);
  await ink(page, 's');
  await page.locator('#tabledrawer canvas').click(await on(page.locator('#tabledrawer canvas'), { x: 3 * 40 + 20, y: 3 * 40 + 20 }));
  await wholeMap(page); await page.getByRole('button', { name: 'Save map' }).click();
  await until(page, () => window.__pd.savedMaps().length === 1);
  expect(await page.evaluate(() => window.__pd.savedMaps()[0].enc.startsWith('10x10:'))).toBe(true);
  // a bag round trip keeps it, a junk entry is dropped
  const kept = await page.evaluate(async () => { const m = await import('/src/bagmodel.js'); const b = JSON.parse(JSON.stringify(window.__pd.bag)); b.maps.push({ id: 'x', name: 'bad', enc: 'nonsense' }); return m.parseBag(b).bag.maps.length; });
  expect(kept).toBe(1);
  await done(page); await until(page, () => window.__pdTable.view().game.map.cells[3 * 10 + 3] === 's');
  await createMap(page); await until(page, () => window.__pdTable.view().game.map.cells[3 * 10 + 3] === 'o');
  await wholeMap(page); await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Load', exact: true }).click(); await done(page);
  await until(page, () => window.__pdTable.view().game.map && window.__pdTable.view().game.map.cells[3 * 10 + 3] === 's');
});

test('move the party to another saved map: they arrive inside the entry', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await createMap(page);
  await until(page, () => !!window.__pdTable.view().game.map);
  await wholeMap(page); await page.getByRole('button', { name: 'Save map' }).click(); await done(page);
  await until(page, () => window.__pd.savedMaps().length === 1);
  await page.evaluate(() => { const id = window.__pd.savedMaps()[0].id; window.__pd.saveMap('Cellar', { enc: '12x6:72o' }); });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 5, y: 5 }); t.submit('g/enc', {}); });
  await until(page, () => window.__pdTable.view().game.enc);
  await openSheet(page, 'turns'); await page.locator('#tabledrawer select[aria-label="Next map"]').selectOption({ label: 'Cellar' });
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.w === 12 && g.pos['c:thorn'] && g.pos['c:thorn'].x === 0; }, null, { timeout: 8000 });
});

test('reveal by sight: the scene starts dark, the party sees up to a wall and no further', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await createMap(page);
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.saveMap('Walled', { enc: '20x6:' + '10o1s9o'.repeat(6) }); window.__pdTable.emit('state'); });
  await wholeMap(page); await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ label: 'Walled' });
  await page.getByRole('button', { name: 'Load', exact: true }).click(); await done(page);
  await until(page, () => window.__pdTable.view().game.map && window.__pdTable.view().game.map.w === 20);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'c:thorn', x: 2, y: 3 }));
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'Populate scene' }).click(); await closeSheet(page);
  await page.waitForFunction(() => { const m = window.__pdTable.view().game.map; return m && m.cells[3 * 20 + 11] === 'u' && m.cells[3 * 20 + 5] !== 'u' && m.cells[3 * 20 + 10] === 's'; }, null, { timeout: 10000 });
  await expect(page.locator('#tabledrawer input[aria-label="Reveal by sight"]')).toBeChecked();
});

test('doors: a player asks to open a door, the DM device opens it; the log says so', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page);
  await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { window.__pd.saveMap('Doors', { enc: '10x5:' + '3o1D2o1L3o'.repeat(5) }); window.__pdTable.emit('state'); });
  await wholeMap(page); await page.locator('#tabledrawer select[aria-label="Saved map"]').selectOption({ label: 'Doors' });
  await page.getByRole('button', { name: 'Load', exact: true }).click(); await done(page);
  await until(b, () => window.__pdTable.view().game.map && window.__pdTable.view().game.map.cells[2 * 10 + 3] === 'D');
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'c:thorn', x: 2, y: 2 }));
  await page.evaluate(() => window.__pdTable.emit('state')); await b.evaluate(() => window.__pdTable.emit('state'));
  await openSheet(b, 'turns'); await b.getByRole('button', { name: 'Open', exact: true }).first().click(); await closeSheet(b);
  await until(b, () => window.__pdTable.view().game.map.cells.some(c => c === 'O'));
  await expect(b.locator('#tabledrawer')).toContainText('opens the door');
});
