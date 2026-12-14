// Debug info in the app (replay design, step 1): captureUi, applyUi and Help > Debug.
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
test('captureUi reads the sheet position and applyUi returns a fresh page to it', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&view=rest' });
  await expect(page.locator('#chrestbox')).toBeVisible();
  const ui = await app.run(pd => pd.captureUi());
  expect(ui.room).toBe('play'); expect(ui.sheet.open).toBe(false); expect(ui.sheet.height).toBe('panel'); expect(ui.pane).toBe('sheet'); expect(ui.sheet.view).toBe('sheet'); expect(ui.open).toContain('restbox');
  await app.open({ seed: 5, query: 'demo=wizard' });   // a fresh page with the same bag seeded, at its default position
  const id = await app.run(pd => pd.charOps.list()[0].id);
  await app.run((pd, a) => pd.applyUi({ ...a.ui, sheet: { ...a.ui.sheet, char: a.id } }), { ui, id });
  await expect(page.locator('#chrestbox')).toBeVisible({ timeout: 10000 });
});
test('Help > Debug downloads an anonymized blob and shows the remap table only on screen', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard&view=items' });
  await page.waitForFunction(() => window.__pd.charOps.list().some(c => c.name === 'Demo Wizard'));
  await page.evaluate(() => window.__help.open('debug'));
  await expect(page.locator('#dbganon')).toBeChecked();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#dbgdownload').click()]);
  const blob = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  expect(blob.fmt).toBe('pd-replay/1'); expect(blob.anon).toBe(true); expect(blob.build.engine).toBeTruthy(); expect(blob.snapshot.ui.room).toBe('play');
  expect(JSON.stringify(blob)).not.toContain('Demo Wizard'); expect(blob.snapshot.bag.characters[0].name).toBe('Character 1');
  await page.locator('.hlp-dbgmap summary').click(); await expect(page.locator('.hlp-dbgmap')).toContainText('Demo Wizard → Character 1');
  await page.locator('#dbganon').uncheck(); const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('#dbgdownload').click()]);
  const t2 = fs.readFileSync(await dl2.path(), 'utf8'); expect(JSON.parse(t2).anon, t2.slice(0, 200)).toBe(false); expect(t2).toContain('Demo Wizard');
});
