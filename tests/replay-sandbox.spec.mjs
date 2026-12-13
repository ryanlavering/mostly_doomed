// Replay step 3: the dice rig and the sandbox load.
import { test, expect } from './helpers/app.mjs';
test('__pd.rigFaces turns the next throw to the queued faces and the roll is logged normally', async ({ app }) => {
  await app.open({ seed: 5 });
  const out = await app.run(pd => { pd.state.shape = 'custom'; pd.state.notation = '2d6+1'; pd.buildDice(); pd.rigFaces([[3, 5]]); pd.startRoll(); pd.step(1800);
    const e = pd.bag.log[pd.bag.log.length - 1]; return { total: String(e.total), faces: pd.rec ? null : null, settled: pd.settled }; });
  expect(out.settled).toBe(true); expect(out.total).toBe('9');   // 3 + 5 + 1
  const out2 = await app.run(pd => { pd.rigFaces([[6, 6]]); pd.startRoll(); pd.step(1800); return String(pd.bag.log[pd.bag.log.length - 1].total); });
  expect(out2).toBe('13');
});
test('?rec records the roll step with the notation and faces', async ({ app }) => {
  await app.open({ seed: 5, query: 'rec' });
  const r = await app.run(pd => { pd.state.shape = 'custom'; pd.state.notation = '2d6'; pd.buildDice(); pd.rigFaces([[2, 4]]); pd.startRoll(); pd.step(1800); return pd.rec.steps().filter(s => s.k === 'roll'); });
  expect(r.length).toBe(1); expect(r[0].n).toBe('2d6'); expect(r[0].faces).toEqual([2, 4]);
});
test('Load in a sandbox opens the blob in an isolated store, and Exit leaves the real bag alone', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard' });
  await page.waitForFunction(() => window.__pd.charOps.list().some(c => c.name === 'Demo Wizard'));
  await app.run(pd => pd.charOps.create('Thorn Real'));
  const real0 = await page.evaluate(() => localStorage.getItem('prettydice.bag.v1'));
  const text = await app.run(async pd => (await pd.debugInfo({ anon: false })).text);
  await page.evaluate(() => window.__help.open('debug')); await page.locator('#dbgpaste').fill(text);
  await page.locator('#dbgload').click();
  await page.waitForURL(/replay=1/); await page.waitForFunction(() => window.__ready && window.__pd);
  await expect(page.locator('#replaybar')).toContainText('untouched');
  await page.waitForFunction(() => window.__pd.charOps.list().some(c => c.name === 'Demo Wizard') && window.__pd.charOps.list().some(c => c.name === 'Thorn Real'), null, { timeout: 15000 });
  await app.run(pd => pd.charOps.create('Only In Sandbox'));
  await page.locator('#replayexit').click(); await page.waitForURL(u => !/replay=/.test(u.toString())); await page.waitForFunction(() => window.__ready && window.__pd);
  const names = await app.run(pd => pd.charOps.list().map(c => c.name));
  expect(names).toContain('Thorn Real'); expect(names).not.toContain('Only In Sandbox');
});
test('a blob with a newer format is refused with a message', async ({ app, page }) => {
  await app.open({ seed: 5 }); await page.evaluate(() => window.__help.open('debug'));
  await page.locator('#dbgpaste').fill('{"fmt":"pd-replay/9"}'); await page.locator('#dbgload').click();
  await expect(page.locator('#help')).toContainText('format pd-replay/9');
  expect(page.url()).not.toMatch(/replay=1/);
});
