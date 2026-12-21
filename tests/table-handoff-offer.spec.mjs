// The DM's hand-over offer must never be a silent no-op (PD-348 flake follow-up).
// The drawer is rebuilt on every op; the chosen member used to be forgotten by that redraw, so "Hand over" then did nothing and said nothing.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore } from './helpers/table.mjs';

async function dmWithBen(app, page, context) {
  const b = await twoPlayers(app, page, context);
  await openMore(page, 'device');
  return b;
}
const pick = page => page.locator('#tabledrawer select[aria-label="Hand over DM role"]');

test('the chosen person survives a redraw, the offer goes out, and "Send again" is offered while waiting', async ({ app, page, context }) => {
  const b = await dmWithBen(app, page, context);
  await pick(page).selectOption({ label: 'Ben' });
  await page.evaluate(() => window.__pdTable.emit('state'));   // any op or whisper redraws the drawer between choosing and tapping
  await expect(pick(page)).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Hand over' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('Waiting for Ben to accept');
  await expect(page.getByRole('button', { name: 'Send again' })).toBeVisible();
  await b.getByRole('button', { name: 'Accept' }).click();
  await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
});

test('an offer that cannot be sent says so, and tapping with nobody chosen says so too', async ({ app, page, context }) => {
  await dmWithBen(app, page, context);
  await page.getByRole('button', { name: 'Hand over' }).click();
  await expect(page.locator('[data-hand-note]')).toContainText('Choose who');
  await pick(page).selectOption({ label: 'Ben' });
  await page.evaluate(() => { const t = window.__pdTable, w = t.whisper.bind(t); t.whisper = () => false; window.__restoreWhisper = () => { t.whisper = w; }; });
  await page.getByRole('button', { name: 'Hand over' }).click();
  await expect(page.locator('[data-hand-note]')).toContainText('not reachable');
  await expect(page.locator('#tabledrawer')).not.toContainText('Waiting for Ben');
});
