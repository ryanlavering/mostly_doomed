// PD-342 E0: a first visit (empty storage) opens in Play with the table drawer; the button says Start game.
import { test, expect } from '@playwright/test';
test('fresh visitor lands in Play with the table drawer open', async ({ page }) => {
  await page.goto('/index.html?lite&freshplay');
  await expect(page.locator('body')).not.toHaveClass(/\bdesign\b/, { timeout: 15000 });
  await expect(page.locator('#partybtn')).toHaveText('Start game');
  await expect(page.locator('#tabledrawer')).toBeVisible({ timeout: 15000 });
});
test('a returning visitor (stored settings) stays where they were', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('prettydice.v1', '{}'));
  await page.goto('/index.html?lite&freshplay');
  await page.waitForTimeout(2500);
  await expect(page.locator('#tabledrawer')).toBeHidden();
});
