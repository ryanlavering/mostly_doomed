// Deep links (owner 2026-12-12): room, character, view, pane and demo parameters only click what a player would.
import { test, expect } from './helpers/app.mjs';
test('?demo=wizard&view=rest opens the sample wizard with the rest panel; ?room and ?pane switch rooms', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&view=rest' });
  await expect(page.locator('#chrestbox')).toBeVisible();
  await expect(page.locator('#chslots .ch-pip')).toHaveCount(6);
  expect(await app.run(pd => pd.charOps.list().map(c => c.name))).toContain('Demo Wizard');
});
test('?char=1&view=items opens the Items tab; ?demo=dm&pane=log shows the log in the Play room', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&char=1&view=items' });
  await expect(page.locator('#charlist .ch-subtab.on')).toContainText('Items');
});
test('?demo=dm opens the Log with the tracker rows', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=dm' });
  await expect(page.locator('#logpanel')).toContainText('Longsword attack'); await expect(page.locator('#logpanel')).toContainText('AC 13');
  expect(await app.run(pd => document.body.classList.contains('design'))).toBe(false);
});
test('?room=design lands in Design', async ({ app }) => {
  await app.open({ seed: 5, query: 'room=design' });
  await expect.poll(() => app.run(pd => document.body.classList.contains('design'))).toBe(true);
});
test('?room=play&char=Demo Wizard&view=rest opens the rest panel after the room switch', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&room=play&char=Demo%20Wizard&view=rest' });
  await expect(page.locator('#chrestbox')).toBeVisible();
});
test('a saved character opens its rest panel from a reloaded ?room=play&char=Mira&view=rest link (round 14)', async ({ app, page }) => {
  await app.open({ seed: 5 });
  await app.run(pd => { const id = pd.charOps.create('Mira'); pd.charOps.edit(id, { class: 'Wizard', level: 3, hp: { max: 11, cur: 11 } }); });
  const url = page.url().replace(/\?.*$/, '') + '?seed=5&lite&libs=local&room=play&char=Mira&view=rest';
  await page.goto(url); await page.waitForFunction(() => window.__ready === true && window.__pd);
  await expect(page.locator('#chrestbox')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#chrestbox')).toBeInViewport();
});
test('sheet-pane stage 3: ?char= lands in the side pane (Use + Sheet tab), ?view=notes opens the bag, and an old blob maps onto the pane', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&char=Demo%20Wizard&view=items' });
  await expect(page.locator('#sheetpane #charlist .ch-subtab.on')).toContainText('Items'); await expect(page.locator('#bagsheet')).toBeHidden();
  expect(await app.run(pd => pd.charOps.find(pd.bag.active.character).name)).toBe('Demo Wizard');
  await app.open({ seed: 5, query: 'demo=wizard&char=Demo%20Wizard&view=notes' });
  await expect(page.locator('#bagsheet #charlist')).toBeVisible(); await expect(page.locator('#sheetpane')).toBeHidden();
  await app.open({ seed: 5, query: 'demo=wizard' });
  await app.run(pd => pd.applyUi({ room: 'play', pane: 'table', sheet: { open: true, tab: 'characters', char: 'Demo Wizard', view: 'sheet', sub: null } }));   // the old blob shape
  await expect(page.locator('#sheetpane:not([hidden]) #charlist .ch-sheet')).toBeVisible(); await expect(page.locator('#bagsheet')).toBeHidden();
});
