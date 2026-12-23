// PD-347 R2: one stage card at a time, folded More sections with stage defaults, and a board that leaves room for the controls on a phone.
import { test, expect } from './helpers/app.mjs';
import { openMore, randomIntoParty, createMap, editMap, done } from './helpers/table.mjs';

const more = (page, id) => page.locator(`#tabledrawer details[data-more="${id}"]`);

test('stage cards and More sections follow the stage; a choice holds until the stage changes', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  // assemble the party: the party is the stage card, with the map pickers as its last step; no Party fold, no board
  await expect(page.locator('#tabledrawer h2', { hasText: 'Assemble party' })).toBeVisible();
  await expect(page.locator('#tabledrawer h2', { hasText: 'Or choose a map yourself' })).toBeVisible();
  await expect(more(page, 'party')).toHaveCount(0);
  await expect(page.locator('#tabledrawer canvas')).toHaveCount(0);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  // set the scene: Map tools is open, the board is there, the map pickers are gone from the party card
  await expect(page.locator('#tabledrawer h2', { hasText: 'Set the scene' })).toBeVisible();
  await expect(more(page, 'tools')).toHaveJSProperty('open', true);
  await expect(page.locator('#tabledrawer h2', { hasText: 'Or choose a map yourself' })).toHaveCount(0);
  await expect(page.locator('#tabledrawer canvas')).toHaveCount(1);
  // explore: Map tools folds away by default (a fresh stage), the board is capped to leave room, and an opened fold holds across re-renders
  await expect(page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' })).toBeDisabled(); await expect(page.locator('#tabledrawer [data-now]')).toContainText('add a character to start');   // PD-348.33
  await randomIntoParty(page); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).length === 1); await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:' + Object.values(t.view().game.cards)[0].card.cid, x: 1, y: 1 }); });
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' }).click();
  await expect(page.locator('#tabledrawer h2', { hasText: 'Encounter' })).toBeVisible();
  await expect(more(page, 'tools')).toHaveJSProperty('open', false);
  const cap = await page.locator('#tabledrawer .mapscroll').evaluate(el => parseFloat(getComputedStyle(el).maxHeight));
  expect(cap).toBeLessThanOrEqual(844 * 0.56);
  await openMore(page, 'tools');
  await page.evaluate(() => window.__pdTable.emit('state'));
  await expect(more(page, 'tools')).toHaveJSProperty('open', true);
  await expect(page.locator('#tabledrawer select[aria-label="Movement mode"]')).toBeVisible();
  // the DM changes the map from the map itself: Edit map takes the whole panel, Done brings it back (PD-458)
  await more(page, 'tools').locator('> summary').click(); await expect(more(page, 'tools')).toHaveJSProperty('open', false);
  await editMap(page); await expect(page.locator('#tabledrawer canvas[data-map]')).toHaveCount(1);
  await done(page); await expect(more(page, 'tools')).toHaveJSProperty('open', false);
  // Cast area opens its controls below the map, where the button is (PD-348.4)
  await page.getByRole('button', { name: 'Cast area' }).click();
  await expect(page.locator('#tabledrawer [data-spellform]')).toBeVisible();
  expect(await page.evaluate(() => !!(document.querySelector('#tabledrawer canvas[data-map]').compareDocumentPosition(document.querySelector('#tabledrawer [data-spellform]')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'the form is below the board').toBe(true);
  await page.getByRole('button', { name: 'Cancel' }).click();
  // back to the scene: the stage changed, so the default applies again
  await page.getByRole('button', { name: 'End encounter' }).click();
  await expect(page.locator('#tabledrawer h2', { hasText: 'Set the scene' })).toBeVisible();
  await expect(more(page, 'tools')).toHaveJSProperty('open', true);
});

test('a state change keeps the drawer where the person scrolled it (the panel does not jump while painting)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 600 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map); await page.waitForTimeout(600);   // Done brings a new map into view
  const top = await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); d.scrollTop = Math.min(300, d.scrollHeight - d.clientHeight); return d.scrollTop; });
  expect(top).toBeGreaterThan(50);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__pdTable.emit('state')); await page.waitForTimeout(150); }
  expect(await page.evaluate(() => document.querySelector('#tabledrawer').scrollTop)).toBeGreaterThanOrEqual(top - 5);
});
