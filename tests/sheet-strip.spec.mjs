// Sheet pane stage 2 (phone): Strip / Panel / Hidden for the Sheet tab (docs/design/sheet-pane.md).
import { test, expect } from './helpers/app.mjs';
async function setup(page, app) {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 3 });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true, uses: null }); });
  await app.nav.toPlay(); await page.locator('#drawerbtn').click().catch(() => {}); await page.keyboard.press('Escape');
}
const useFirst = async (page, app) => { await app.nav.openBag(); await page.locator('#sheettabs button[data-tab="characters"]').click(); await page.locator('#charlist .ch-card').first().locator('.ch-usec').click(); };
const asideH = page => page.locator('aside').evaluate(e => Math.round(e.getBoundingClientRect().height));
test('Use lands on the Strip: name, HP, AC, four chips, and a big mat', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  await expect(page.locator('#sheetstrip')).toBeVisible(); expect(await asideH(page)).toBeLessThan(140);
  await expect(page.locator('#sshp')).toContainText('28/28'); await expect(page.locator('#sheetstrip .ss-chip')).toHaveCount(4);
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
test('the three Strip chips are lists: a tap repeats the last row, a drag picks a row, grayed rows explain themselves, skills sit in a second column', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  await expect(page.locator('#sheetstrip .ss-chip')).toHaveText([/Attacks/, /Abilities/, /Items/, /Checks/]);
  await page.locator('#sheetstrip .ss-chip[data-list=attacks]').click({ position: { x: 20, y: 20 } });   // a tap: the last (here the first) attack goes on the mat
  await expect(page.locator('#sheetstrip')).toBeVisible(); await expect(page.locator('#name')).toContainText(/longsword/i);
  const chip = page.locator('#sheetstrip .ss-chip[data-list=checks]'), bb = await chip.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx, cy - 40, { steps: 4 }); await expect(page.locator('#ssmenu')).toBeVisible();
  await page.screenshot({ path: '/tmp/claude-1000/s/895256348926/scratchpad/menu-checks.png' }); await expect(page.locator('#ssmenu .ssm-col')).toHaveCount(2); await expect(page.locator('#ssmenu .ssm-col').nth(1).locator('.ssm-item[data-key="skill:stealth"]')).toHaveCount(1);
  const death = page.locator('#ssmenu .ssm-item[data-key=death]'); await expect(death).toHaveClass(/off/);
  const sv = await page.locator('#ssmenu .ssm-item[data-key="save:str"]').boundingBox(); await page.mouse.move(sv.x + 20, sv.y + sv.height / 2, { steps: 6 }); await expect(page.locator('#ssmenu .ssm-item.hot')).toHaveAttribute('data-key', 'save:str');
  await page.mouse.up(); await expect(page.locator('#ssmenu')).toHaveCount(0);
  await expect(page.locator('#name')).toContainText(/str save/i);
});
test('a release on the chip keeps the list open to tap a row; ⚡ Quick rolls in place; a grayed row says why', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
  const chip = page.locator('#sheetstrip .ss-chip[data-list=checks]'), bb = await chip.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.waitForTimeout(350); await expect(page.locator('#ssmenu')).toBeVisible(); await page.mouse.up(); await expect(page.locator('#ssmenu')).toBeVisible();
  await page.locator('#ssmenu .ssm-item[data-key=death]').evaluate(e => { e.scrollIntoView({ block: 'nearest' }); e.click(); }); await expect(page.locator('#toast')).toContainText('Needs 0 HP');
  await chip.dispatchEvent('click', { detail: 0 }).catch(() => {}); await page.keyboard.press('Escape').catch(() => {});
  const n0 = await page.evaluate(() => window.__pd.bag.log.length);
  await page.locator('#sheetstrip .ss-chip[data-list=checks]').focus(); await page.keyboard.press('Enter'); await expect(page.locator('#ssmenu')).toBeVisible();
  await page.locator('#ssmenu .ssm-tog[data-tog=quick]').click(); await page.locator('#ssmenu .ssm-item[data-key=init]').click();
  await expect.poll(() => page.evaluate(() => window.__pd.bag.log.length)).toBe(n0 + 1);
});
test('HP opens the Panel on the HP form, and other tabs use the Panel', async ({ app, page }) => {
  await setup(page, app); await useFirst(page, app);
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
test('the Strip names the class and level, and shows worked-out AC when none is typed', async ({ app, page }) => {
  await setup(page, app);
  await page.evaluate(() => { const o = window.__pd.charOps, c = o.list()[0]; o.edit(c.id, { ac: undefined, stats: { dex: { base: 14 } } }); o.addItem(c.id, { name: 'Chain mail', type: 'armor', equipped: true }); });
  await useFirst(page, app);
  await expect(page.locator('#ssname option:checked')).toHaveText('Brann · Fighter 3');
  await expect(page.locator('#sheetstrip .ss-ac')).toHaveText('AC 16');
});
