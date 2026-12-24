// MD-45: monsters of your own from a file, on the About screen (docs/monster-packs.md).
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { ownStorage } from './helpers/table.mjs';

const example = () => JSON.parse(fs.readFileSync(new URL('../docs/monster-packs.md', import.meta.url), 'utf8').match(/```json\n([\s\S]*?)```/)[1]);
const file = (o, name = 'pack.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) });

test('the example of the guide goes in, its monster is in the pool with its attack, and Remove takes it out', async ({ app, page }) => {
  await ownStorage(page); page.setDefaultTimeout(15000); await page.setViewportSize({ width: 320, height: 640 }); await page.goto('/index.html?tablenet=loopback&libs=local'); await page.waitForFunction(() => window.__ready === true);
  const over = page.locator('.gflow'), pick = over.getByLabel('Monster pack file'), said = over.getByRole('status'), pool = () => page.evaluate(() => { const l = window.__pd.monsterPool().filter(m => m.name === 'Bog Lurker'); return l.map(m => [m.cr, m.attacks[0].damage]); });
  await page.locator('.startscreen').getByRole('button', { name: 'About' }).click(); const size = await page.evaluate(() => window.__pd.monsterPool().length);
  await pick.setInputFiles(file('not json')); await expect(said).toContainText('not a pack'); await pick.setInputFiles(file({ characters: [] })); await expect(said).toContainText('not a pack');
  await pick.setInputFiles(file({ ...example(), id: 'srd-5.1' })); await expect(said).not.toContainText('is in'); expect(await page.evaluate(() => window.__pd.monsterPool().length)).toBe(size);
  await pick.setInputFiles(file(example())); await expect(said).toHaveText('My marsh is in: 1 monster.'); expect(await pool()).toEqual([['1/2', '1d8+2']]);
  expect(await page.evaluate(() => window.__pd.monsterInfo('Bog Lurker').attacks.length)).toBeGreaterThan(0);
  await said.scrollIntoViewIfNeeded(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/pack.png' });
  const wide = await over.evaluate(o => ({ over: o.scrollWidth > o.clientWidth, low: [...o.querySelectorAll('.packbox button')].map(b => b.getBoundingClientRect().height).filter(h => h < 44) })); expect(wide).toEqual({ over: false, low: [] });
  await page.reload(); await page.waitForFunction(() => window.__ready === true); expect(await pool()).toHaveLength(1);
  await page.locator('.startscreen').getByRole('button', { name: 'About' }).click(); await over.getByRole('button', { name: 'Remove My marsh' }).click(); await expect(said).toHaveText('My marsh is removed.'); expect(await pool()).toEqual([]);
});
