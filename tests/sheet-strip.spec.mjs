// Sheet pane stage 2 (phone): Strip / Panel / Hidden for the Sheet tab (docs/design/sheet-pane.md).
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 3 });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true, uses: null }); });
  await app.nav.toPlay(); await page.locator('#drawerbtn').click().catch(() => {}); await page.keyboard.press('Escape');
}
const useFirst = async (page, app) => { await app.nav.openBag(); await page.locator('#sheettabs button[data-tab="characters"]').click(); await page.locator('#charlist .ch-card').first().locator('.ch-usec').click(); };
const asideH = page => page.locator('aside').evaluate(e => Math.round(e.getBoundingClientRect().height));
test('Use lands on the Strip: name, HP, AC, three chips, and a big mat', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  await expect(page.locator('#sheetstrip')).toBeVisible(); expect(await asideH(page)).toBeLessThan(140);
  await expect(page.locator('#sshp')).toContainText('28/28'); await expect(page.locator('#sheetstrip .ss-chip')).toHaveCount(3);
  expect(await page.locator('#stage').evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThan(680);
  await page.evaluate(() => window.__pd.renderOnce && window.__pd.renderOnce()); await page.waitForTimeout(300); await page.screenshot({ path: '/tmp/claude-1000/s/895256348926/scratchpad/strip-390.png' });
});
test('^ opens the Panel, a row tap drops back to the Strip, v goes Strip then Hidden, the bottom handle returns to the Strip', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  await page.locator('#ssup').click(); await expect(page.locator('#sheetstrip')).toBeHidden(); expect(await asideH(page)).toBeGreaterThan(350);
  await page.locator('#charlist .ch-row', { hasText: 'Athletics' }).first().click({ position: { x: 40, y: 10 } });
  await expect(page.locator('#sheetstrip')).toBeVisible();
  await page.locator('#ssup').click(); await page.locator('#paneclose').click(); await expect(page.locator('#sheetstrip')).toBeVisible();
  await page.locator('#paneclose').click(); await expect(page.locator('body')).toHaveClass(/full/); await expect(page.locator('#sheetstrip')).toBeHidden();
  await page.locator('#paneopen').click(); await expect(page.locator('#sheetstrip')).toBeVisible();
});
test('a strip chip puts its dice on the mat, ⚡ rolls in place, HP opens the Panel on the HP form, other tabs use the Panel', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  await page.locator('#sheetstrip .ss-chip .ss-main').first().click(); await expect(page.locator('#sheetstrip')).toBeVisible();
  const n0 = await page.evaluate(() => window.__pd.bag.log.length); await page.locator('#sheetstrip .ss-chip .ss-zap').first().click(); await expect.poll(() => page.evaluate(() => window.__pd.bag.log.length)).toBe(n0 + 1);
  await page.locator('#sshp').click(); await expect(page.locator('#sheetstrip')).toBeHidden(); await expect(page.locator('#charlist #chhppill')).toBeVisible();
  await page.locator('#paneltabs [data-pane=table]').click(); expect(await asideH(page)).toBeGreaterThan(350);
});
test('the dense profile (on by default on a phone) shows more of the Panel, and #densebtn turns it off', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app); await page.locator('#ssup').click();
  const top = () => page.locator('#charlist .ch-row').first().evaluate(e => Math.round(e.getBoundingClientRect().top));
  await expect(page.locator('body')).toHaveClass(/dense/); const dense = await top();
  await page.locator('#densebtn').scrollIntoViewIfNeeded(); await page.locator('#densebtn').click(); await expect(page.locator('body')).not.toHaveClass(/dense/);
  await page.locator('aside').evaluate(e => { e.scrollTop = 0; }); expect(await top()).toBeGreaterThan(dense + 40);
});
