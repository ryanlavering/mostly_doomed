// Characters to a file and back (MD-45).
import { readFile } from 'node:fs/promises';
import { test, expect } from './helpers/app.mjs';
import { toFile, fromFile, fileName, load } from '../src/game/backup.js';

const hero = (id, name, more = {}) => ({ id, name, system: '5e', class: 'Fighter', species: 'Human', level: 3, xp: 900, hitDie: 10, hp: { max: 28, cur: 20 }, ...more });
test('@quick a file gives back what went in; a character that is here is never written over', () => {
  const r = fromFile(toFile([hero('a', 'Mira', { temporary: true }), hero('b', 'Bo')])); expect(r.list.map(c => [c.id, c.name, c.level, c.xp, c.hp.cur])).toEqual([['a', 'Mira', 3, 900, 20], ['b', 'Bo', 3, 900, 20]]); expect(r.dropped).toBe(0); expect(r.list[0].temporary).toBeUndefined();
  const bag = { characters: [hero('a', 'Mira', { level: 5 })] }, id = load(bag, r.list[0]); expect(id).not.toBe('a'); expect(bag.characters.map(c => c.level)).toEqual([5, 3]); expect(bag.characters[1].name).not.toBe('Mira');
});
test('@quick other files are refused in words, and one bad entry does not cost the others', () => {
  for (const t of ['', '{', 'null', '[]', '{"characters":5}', '{"characters":[]}', '{"characters":[7,null,"x"]}']) expect(fromFile(t).error, t).toBeTruthy();
  expect(fromFile(JSON.stringify({ format: 'mostly-doomed-characters', version: 9, characters: [hero('a', 'A')] })).error).toContain('newer');
  const r = fromFile(JSON.stringify({ version: 2, characters: [null, hero('a', 'A'), hero('a', 'B')] })); expect(r.list.length).toBe(2); expect(r.dropped).toBe(1); expect(new Set(r.list.map(c => c.id)).size).toBe(2);
  expect(fileName([hero('a', '../É vil/"x')], new Date('2026-12-24T10:00:00Z'))).toBe('mostly-doomed-E-vilx-2026-12-24.json');
});
test('save, lose everything, load it back, on a phone', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 320, height: 640 }); await page.goto('/index.html?tablenet=loopback&libs=local&seed=5'); await page.waitForFunction(() => window.__ready === true && window.__pdTable);
  await page.evaluate(async () => { for (const c of ['Wizard', 'Fighter']) await window.__pd.randomCharacter({ class: c, level: 2 }); });
  const all = () => page.evaluate(() => window.__pd.bag.characters.map(c => ({ ...c }))), was = await all(), box = page.locator('.lbackup');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Characters/ }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), box.getByRole('button', { name: 'Save to a file' }).click()]); expect(file.suggestedFilename()).toMatch(/^mostly-doomed-characters-.*\.json$/); const path = await file.path();
  expect(JSON.parse(await readFile(path, 'utf8')).characters.length).toBe(2);
  const open = async buffer => { const [c] = await Promise.all([page.waitForEvent('filechooser'), box.getByRole('button', { name: 'Load from a file' }).click()]); await c.setFiles({ name: 'x.json', mimeType: 'application/json', buffer }); };
  await open(await readFile(path)); await expect(box.locator('.lbrow')).toHaveCount(2); await expect(box).toContainText('here already'); await expect(box.getByRole('button', { name: /^Load all/ })).toHaveCount(0);
  await box.getByRole('button', { name: 'Close the file' }).click();
  await page.evaluate(() => { for (const c of [...window.__pd.bag.characters]) window.__pd.charOps.remove(c.id); window.__pd.save(); }); await page.reload(); await page.waitForFunction(() => window.__ready === true && window.__pdTable); expect(await all()).toEqual([]);
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Characters/ }).click(); await expect(box.getByRole('button', { name: 'Save to a file' })).toBeDisabled();
  await open(Buffer.from('hello')); await expect(box.getByRole('status')).toHaveText('There are no characters in that file.');
  await open(await readFile(path)); await expect(box.locator('.lbrow')).toHaveCount(2);   // the file is read later: measure once its list is drawn, not while it is replaced
  for (const b of await box.getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, document.querySelector('#charlist').scrollWidth - document.querySelector('#charlist').clientWidth))).toBeLessThanOrEqual(1);
  await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/backup-320.png' });
  await box.getByRole('button', { name: 'Load all 2' }).click(); await expect(page.locator('#charlist .ch-card')).toHaveCount(2); await expect(box.getByRole('button', { name: /^Loaded/ })).toHaveCount(2);
  await page.reload(); await page.waitForFunction(() => window.__ready === true && window.__pdTable); expect(await all()).toEqual(was);
});
