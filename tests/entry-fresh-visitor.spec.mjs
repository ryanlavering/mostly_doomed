// PD-342 E0 / PD-348.1: a first visit (empty storage) opens in Play on the play mat; the table starts only when the visitor taps Start game.
import { test, expect } from '@playwright/test';
test('fresh visitor lands on the play mat, and Start game opens the table menu', async ({ page }) => {
  await page.goto('/index.html?lite&freshplay');
  await expect(page.locator('body')).not.toHaveClass(/\bdesign\b/, { timeout: 15000 });
  await expect(page.locator('#partybtn')).toHaveText('Start game');
  await expect(page.locator('#partybtn')).toBeVisible();
  await page.waitForTimeout(2500);   // the old behaviour opened the drawer after a moment
  await expect(page.locator('#tabledrawer')).toBeHidden();
  await page.locator('#partybtn').click();
  await expect(page.locator('#tabledrawer .startmenu')).toBeVisible({ timeout: 15000 });
});
test('a returning visitor (stored settings) stays where they were', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('prettydice.v1', '{}'));
  await page.goto('/index.html?lite&freshplay');
  await page.waitForTimeout(2500);
  await expect(page.locator('#tabledrawer')).toBeHidden();
});

test('the play mat has no Start game button; the Start game tab opens the start menu', async ({ page }) => {
  await page.goto('/index.html?lite&freshplay');
  await expect(page.locator('body')).not.toHaveClass(/\bdesign\b/, { timeout: 15000 });
  await expect(page.locator('#matstart')).toHaveCount(0);
  await page.locator('#partybtn').click();
  await expect(page.locator('#tabledrawer .startmenu')).toBeVisible();
});
