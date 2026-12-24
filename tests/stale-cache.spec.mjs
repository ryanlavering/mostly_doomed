// An old cached index.html paired with newer modules must heal itself once (refresh the cached files, reload), without touching saved settings.
import { test, expect } from '@playwright/test';

test('index.html with another build id than the modules: one automatic reload, then a normal start, settings kept', async ({ page }) => {
  let served = 0;
  await page.route('**/index.html*', async route => {
    const res = await route.fetch();
    let body = await res.text();
    if (served++ === 0) body = body.replace("__PD_BUILD='dev'", "__PD_BUILD='old-build'");   // the stale copy, first load only
    await route.fulfill({ response: res, body });
  });
  await page.addInitScript(() => { if (!localStorage.getItem('mostlydoomed.canary')) localStorage.setItem('mostlydoomed.canary', 'kept'); });
  await page.goto('/index.html?libs=local&seed=1');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90_000 });
  expect(served, 'index.html was fetched again by the reload').toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => localStorage.getItem('mostlydoomed.canary'))).toBe('kept');
  await expect(page.locator('.startmenu')).toBeVisible();
});

test('a build id that stays mismatched does not reload forever: it tries once, then starts', async ({ page }) => {
  let served = 0;
  await page.route('**/index.html*', async route => {
    const res = await route.fetch(); served++;
    await route.fulfill({ response: res, body: (await res.text()).replace("__PD_BUILD='dev'", "__PD_BUILD='old-build'") });
  });
  await page.goto('/index.html?libs=local&seed=1');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90_000 });
  expect(served).toBeLessThanOrEqual(3);
});
