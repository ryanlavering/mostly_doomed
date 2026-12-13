// Step trail recorder and target grammar (replay design, step 2).
import { test, expect } from './helpers/app.mjs';
test('the trail is off by default: no steps, nothing recorded', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard' });
  expect(await app.run(pd => pd.rec.on)).toBe(false);
  await page.locator('#chlong').click(); expect(await app.run(pd => pd.rec.steps().length)).toBe(0);
});
test('?rec records taps and fills with stable targets that resolve back to the same element', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&rec' });
  await page.locator('#chlong').click();                                    // authored id
  await page.locator('#charlist .ch-subtab', { hasText: 'Items' }).click(); // role:name@scope
  await page.locator('#charlist .ch-subtab', { hasText: 'Notes' }).click();
  const steps = await app.run(pd => pd.rec.steps());
  expect(steps.map(s => s.k)).toEqual(expect.arrayContaining(['tap']));
  expect(steps.some(s => s.tgt === '#chlong')).toBe(true);
  const sub = steps.find(s => /^tab:Items/.test(s.tgt)); expect(sub, JSON.stringify(steps)).toBeTruthy(); expect(sub.tgt).toMatch(/@#charlist$/);
  const ok = await app.run(pd => pd.rec.steps().filter(s => s.tgt).map(s => [s.tgt, !!pd.resolveTarget(s.tgt)]));
  for (const [t, found] of ok) if (t !== '#chlong') expect(found, t).toBe(true);   // #chlong is on the Sheet sub-tab, which is gone by now
});
test('tracker rows and log lines carry data-key and record as row targets', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=dm&rec' });
  await expect(page.locator('#logpanel [data-key="init/0"]')).toBeVisible(); await expect(page.locator('#logpanel [data-key="log/-1"]')).toBeVisible();
  const r = await app.run(pd => { const e = document.querySelector('[data-key="init/1"] .liopenrow'); return e ? pd.targetFor(e) : null; });
  expect(r && r.tgt).toMatch(/^button:Details for/);   // named by its aria-label; scoped to the row
  expect(await app.run(pd => !!pd.resolveTarget('row:init/2'))).toBe(true);
});
test('Help > Debug can turn the trail on, and the blob then carries the steps', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard' });
  await page.evaluate(() => window.__help.open('debug')); await page.locator('#dbgtrail').check();
  await page.evaluate(() => window.__help.close()); await page.locator('#chlong').click();
  const blob = await app.run(async pd => (await pd.debugInfo({ anon: true })).blob);
  expect(blob.steps && blob.steps.some(s => s.tgt === '#chlong')).toBe(true);
});
