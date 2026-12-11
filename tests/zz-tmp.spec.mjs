import { test, expect } from './helpers/app.mjs';
test('chip after zap, real render', async ({ app, page }) => {
  await app.open({ seed: 8, lite: false });
  await app.run(pd => { pd.charOps.list().slice().forEach(c => pd.charOps.remove(c.id)); const id = pd.charOps.create('Thorn'); pd.charOps.edit(id, { class: 'Fighter' }); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-card');
  await page.click('#charlist .ch-row[data-key="skill:perception"] .ch-zap'); await expect(page.locator('#chlast')).toContainText('Perception');
  await page.click('#charlist .ch-row[data-key="initiative"] .ch-zap'); await page.waitForTimeout(1500);
  console.log('CHIP', await page.locator('#chlast').innerText());
  expect(await page.locator('#chlast').innerText()).toContain('Initiative');
});
