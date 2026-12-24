// Characters: the creator, new items and Edit (PD-142.14.46).
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await app.open();
  return page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const a = o.create('Anya'), b = o.create('Bram'); return [a, b]; });
}
test('round 9: "Fill it all in" keeps typed identity fields; a class typed in the creator gets its class saves in Edit', async ({ app, page }) => {
  await setup(page, app);
  await app.nav.openChars();
  await page.click('#charlist .lnew button.gold');
  await page.locator('#charlist input[type=text]').nth(0).fill('Pip');
  await page.locator('#charlist input[type=text]').nth(1).fill('Halfling');
  await page.locator('#charlist input[type=text]').nth(2).fill('Wizard');
  await page.click('#chcrall-in');
  const vals = await page.evaluate(() => [...document.querySelectorAll('#charlist input[type=text]')].slice(0, 4).map(i => i.value));
  expect(vals.slice(0, 3)).toEqual(['Pip', 'Halfling', 'Wizard']); expect(vals[3]).not.toBe('');   // background was empty, so it is filled
  await page.click('#chcrhand');
  await expect(page.locator('#charlist .ch-chip[data-k="int"]').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#charlist .ch-chip[data-k="wis"]').first()).toHaveAttribute('aria-pressed', 'true');
});
test('round 9: choosing Scroll, Potion or Food on a new item defaults it to one use, not durable', async ({ app, page }) => {
  const [a] = await setup(page, app);
  await app.nav.openChars(); await page.locator(`#charlist [data-id="${a}"]`).click();
  await page.click('.ch-subtab[data-sub="items"]'); await page.click('#chitemadd');
  await page.fill('#chiname', 'Scroll of Sacred Flame'); await page.click('#chiform .ch-type[data-t="scroll"]');
  await expect(page.locator('#chidurable')).not.toBeChecked(); await expect(page.locator('#chiuses')).toHaveValue('1');
  await page.click('#chiform .ch-type[data-t="melee"]'); await page.check('#chidurable'); await page.click('#chiform .ch-type[data-t="generic"]'); await expect(page.locator('#chidurable')).toBeChecked();
});
test('round 9 decisions 7 and 12: a creator Level field sets XP to the threshold; Fill it all in again rerolls generated values and keeps typed ones', async ({ app, page }) => {
  await setup(page, app);
  await app.nav.openChars();
  await page.click('#charlist .lnew button.gold');
  await page.fill('#chcrname', 'Pip');
  await page.click('#chcrall-in');
  const first = await page.evaluate(() => ['chcrname', 'chcrspecies', 'chcrclass', 'chcrbg'].map(i => document.getElementById(i).value));
  expect(first[0]).toBe('Pip');
  let changed = false;
  for (let k = 0; k < 8 && !changed; k++) { await page.click('#chcrall-in'); const now = await page.evaluate(() => ['chcrname', 'chcrspecies', 'chcrclass', 'chcrbg'].map(i => document.getElementById(i).value)); expect(now[0]).toBe('Pip'); changed = now.slice(1).some((v, i) => v !== first[i + 1]); }
  expect(changed, 'generated values are rerolled on a repeat press').toBe(true);
  await page.fill('#chcrlevel', '3'); await page.click('#chcrfinish');
  await expect(page.locator('#chxppill')).toContainText('900');
  expect(await page.evaluate(() => { const o = window.__pd.charOps; const c = o.list().find(x => x.name === 'Pip'); return [c.level, c.xp]; })).toEqual([3, 900]);
});

test('PD-142.14.46: Edit has Delete, Cancel and Save beside the heading (and a copy at the bottom); the top ones work', async ({ page, app }) => {
  const [a] = await setup(page, app);
  await app.nav.openChars();
  await page.locator(`#charlist [data-id="${a}"]`).click(); await page.getByRole('button', { name: 'Edit' }).click();
  const top = page.locator('#charlist .ch-bar .ch-acts-top');
  await expect(top.getByRole('button', { name: 'Delete' })).toBeVisible(); await expect(top.getByRole('button', { name: 'Cancel' })).toBeVisible(); await expect(top.getByRole('button', { name: 'Save' })).toBeVisible();
  await expect(page.locator('#charlist .ch-form .ch-acts')).toHaveCount(1);   // the bottom copy
  await page.fill('#chname', 'Anya Renamed'); await top.getByRole('button', { name: 'Save' }).click();
  expect((await page.evaluate(() => window.__pd.charOps.list().map(c => c.name))).includes('Anya Renamed')).toBe(true);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.locator('#charlist .ch-bar .ch-acts-top').getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('#chdelbox')).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/delete.png' }); await page.locator('#chdelgo').click();
  expect((await page.evaluate(() => window.__pd.charOps.list().map(c => c.name))).includes('Anya Renamed')).toBe(false);
});
