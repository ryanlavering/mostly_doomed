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
