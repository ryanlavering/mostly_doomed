// Replay step 4: record a short session with real clicks, then replay the blob in a fresh page and compare.
import { test, expect } from './helpers/app.mjs';
import { runReplay } from '../scripts/replay-lib.mjs';
test('a recorded session replays on a fresh page: same end screen and a churn report', async ({ app, page, browser, baseURL }) => {
  await app.open({ seed: 5, query: 'demo=wizard&rec' });
  await page.waitForFunction(() => window.__pd.charOps.list().some(c => c.name === 'Demo Wizard'));
  await expect(page.locator('#chlong')).toBeVisible(); await page.evaluate(() => window.__pd.rec.clear());   // the trail starts here: the sheet is open
  await page.locator('#chlong').click(); await page.locator('#charlist [aria-label^="Cancel"], #charlist .btn', { hasText: 'Cancel' }).first().click();
  await page.locator('#charlist .ch-subtab', { hasText: 'Items' }).click();
  await page.locator('#charlist .ch-subtab', { hasText: 'Log' }).click();
  const { blob } = await app.run(async pd => { const r = await pd.debugInfo({ anon: false }); return { blob: r.blob }; });
  expect(blob.steps.length).toBeGreaterThanOrEqual(4);
  const ctx = await browser.newContext(), p2 = await ctx.newPage();
  const rep = await runReplay(p2, blob, { baseURL, vp: { w: 960, h: 600 } });
  expect(rep.failures).toEqual([]);
  expect(rep.steps).toBe(blob.steps.length); expect(rep.nonRollTaps).toBeGreaterThanOrEqual(3); expect(rep.panelSwitches).toBeGreaterThanOrEqual(2);
  expect(rep.finalUi.sheet.sub).toMatch(/log/); expect(rep.finalUi.sheet.sub).toBe(blob.snapshot.ui.sheet.sub);   // ends where the recorded session ended
  await ctx.close();
});
test('a missing target stops a strict replay and names the step', async ({ app, page, browser, baseURL }) => {
  await app.open({ seed: 5, query: 'demo=wizard' }); await page.waitForFunction(() => window.__pd.charOps.list().length > 0);
  const { blob } = await app.run(async pd => ({ blob: (await pd.debugInfo({ anon: false })).blob }));
  blob.steps = [{ t: 0, k: 'tap', tgt: '#chlong' }, { t: 1, k: 'tap', tgt: 'button:Nothing here@#charlist' }];
  const ctx = await browser.newContext(), p2 = await ctx.newPage();
  const rep = await runReplay(p2, blob, { baseURL, vp: { w: 960, h: 600 }, stepTimeout: 600 });
  expect(rep.failures.length).toBe(1); expect(rep.failures[0].step).toBe(1); expect(rep.failures[0].msg).toContain('Nothing here');
  await ctx.close();
});
