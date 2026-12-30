// PD-347 R2, PD-460: one stage card at a time, in the sheets over the home screen.
import { test, expect } from './helpers/app.mjs';
import { openTable, openMore, randomIntoParty, createMap, editMap, done, openSheet, closeSheet, justMe } from './helpers/table.mjs';


test('stage cards follow the stage; they are in sheets that open only when asked for (PD-460)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const top = page.locator('#tabledrawer [data-top]'), pickers = page.locator('#tabledrawer h2', { hasText: 'Or choose a map yourself' });
  // assemble the party: the party sheet holds the party card with the map pickers as its last step; no board
  await expect(top).toContainText('Assemble party'); await openSheet(page, 'party');
  await expect(page.locator('#tabledrawer .pscreen')).toBeVisible(); await closeSheet(page);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click();
  await page.locator('#tabledrawer details.smaps > summary').click(); await expect(pickers).toBeVisible(); await page.evaluate(() => import('/src/table/sheets.js').then(s => s.homeSheets()));   // the maps are with the scene
  await expect(page.locator('#tabledrawer canvas')).toHaveCount(0); await closeSheet(page);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  // set the scene: the board is there, the map pickers are gone from the party card, no sheet opens by itself (PD-460)
  await expect(top).toContainText('Set the scene'); await expect(pickers).toHaveCount(0);
  await expect(page.locator('#tabledrawer canvas')).toHaveCount(1); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden();
  await expect(page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' })).toBeDisabled(); await expect(page.locator('#tabledrawer [data-now]')).toContainText('add a character to start');   // PD-348.33
  await randomIntoParty(page); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).length === 1); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + Object.values(t.view().game.cards)[0].card.cid, x: 1, y: 1 }); });
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' }).click();
  await openSheet(page, 'turns'); await expect(page.locator('#tabledrawer h2', { hasText: 'Encounter' })).toBeVisible(); await closeSheet(page);
  // an open sheet holds across re-renders
  await openMore(page, 'tools');
  await page.evaluate(() => window.__pdTable.emit('state'));
  await expect(page.locator('#tabledrawer select[aria-label="Movement mode"]')).toBeVisible(); await closeSheet(page);
  // the DM changes the map from the map itself: Edit map takes the whole panel, Done brings it back (PD-458)
  await editMap(page); await expect(page.locator('#tabledrawer canvas[data-map]')).toHaveCount(1);
  await done(page);
  // Cast area opens its controls below the map (PD-348.4)
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'Cast area' }).click();
  await expect(page.locator('#tabledrawer [data-spellform]')).toBeVisible();
  expect(await page.evaluate(() => !!(document.querySelector('#tabledrawer canvas[data-map]').compareDocumentPosition(document.querySelector('#tabledrawer [data-spellform]')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'the form is below the board').toBe(true);
  await page.getByRole('button', { name: 'Cancel' }).click();
  // back to the scene
  await openSheet(page, 'turns'); await page.getByRole('button', { name: 'End encounter' }).click(); await closeSheet(page);
  await expect(top).toContainText('Set the scene');
});

test('a state change keeps a sheet where the person scrolled it (the panel does not jump while painting)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 600 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await openTable(page);
  await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map); await page.waitForTimeout(600);   // Done brings a new map into view
  await openMore(page, 'tools'); await page.locator('#tabledrawer [data-allowset] > summary').click();   // PD-460: the home screen does not scroll; a sheet does
  const body = page.locator('#tabledrawer .sbody'), top = await body.evaluate(d => { d.scrollTop = Math.min(300, d.scrollHeight - d.clientHeight); return d.scrollTop; });
  expect(top).toBeGreaterThan(50);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__pdTable.emit('state')); await page.waitForTimeout(150); }
  expect(await body.evaluate(d => d.scrollTop)).toBeGreaterThanOrEqual(top - 5);
  // and when the redraw comes in the same moment as the scroll, before the browser has reported it
  const now = await body.evaluate(d => { d.scrollTop = 120; window.__pdTable.emit('state'); return new Promise(r => setTimeout(() => r(d.scrollTop), 400)); }); expect(Math.abs(now - 120)).toBeLessThanOrEqual(5);
});
