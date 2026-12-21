// PD-348.8: a pinch or scroll zoom of the camera is not saved across a refresh.
import { test, expect } from '@playwright/test';
test('a saved camera zoom is ignored on load; ?zoom= still works', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('prettydice.v1')) localStorage.setItem('prettydice.v1', JSON.stringify({ zoom: 0.4, rollZoom: 0.4 })); });
  await page.goto('/index.html?lite');
  await page.waitForFunction(() => window.__pd && window.__pd.state);
  expect(await page.evaluate(() => [window.__pd.state.zoom, window.__pd.state.rollZoom])).toEqual([1, 1]);
  await page.goto('/index.html?lite&zoom=1.5');
  await page.waitForFunction(() => window.__pd && window.__pd.state);
  expect(await page.evaluate(() => window.__pd.state.zoom)).toBe(1.5);
});
