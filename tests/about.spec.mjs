// Help > About and credits page (v5.0): app name, SRD attribution from the bundled pack, library, sound and glyph pack credits.
import { test, expect } from './helpers/app.mjs';
test('Help has an About page with the SRD attribution and the credits', async ({ app, page }) => {
  await app.open({ seed: 2 });
  await page.keyboard.press('F1');
  await page.locator('#help .hlp-nav button[data-id="about"]').click();
  const body = page.locator('#help .hlp-body');
  await expect(body).toContainText('Pretty Dice');
  await expect(body).toContainText('System Reference Document 5.1');
  await expect(body).toContainText('CC-BY-4.0');
  await expect(body).toContainText('three.js'); await expect(body).toContainText('Kenney Vleugels');
  await expect(body).toContainText('Noto Emoji'); await expect(body).toContainText('game-icons.net');
  expect(await body.locator('a[target="_blank"]').count()).toBeGreaterThan(3);
  await expect(body.locator('a[target="_blank"]').first()).toHaveAttribute('rel', /noopener/);
});
