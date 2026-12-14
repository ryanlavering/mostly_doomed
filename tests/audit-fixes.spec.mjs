// Audit 2 fixes (docs/audit/2026-12-13b): PD-285 jump row, PD-287 damage offer, PD-290 roll-log Undo; Debug Download hidden in an artifact.
import { test, expect } from './helpers/app.mjs';
async function fighter(page, app, vp) {
  await app.open({ seed: 3 }); if (vp) await page.setViewportSize(vp);
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Brann'); o.edit(id, { class: 'Fighter', level: 3, hitDie: 10, ac: 16, hp: { max: 28, cur: 28 }, stats: { str: { base: 16 } }, proficient: { skills: { perception: 1 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true, uses: null }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist .ch-card').first().click();
  return id;
}
test('PD-285: the jump row opens a shut fold and brings the Skills heading into view', async ({ app, page }) => {
  await fighter(page, app, { width: 390, height: 700 });
  await page.evaluate(() => localStorage.setItem('prettydice.sheetFolded', JSON.stringify({ skill: true }))); await page.evaluate(() => window.__pd.applyUi({ sheet: { open: true, tab: 'characters' } }));
  await page.locator('#charlist button[aria-label="Back"]').click().catch(() => {}); await page.locator('#charlist .ch-card').first().click();
  await expect(page.locator('#chjump button')).toHaveText(['Checks', 'Saves', 'Skills']);
  await expect(page.locator('#charlist [data-key="skill:perception"]')).toBeHidden();
  await page.locator('#chjump button[data-jump="skill"]').click();
  await expect(page.locator('#charlist [data-key="skill:perception"]')).toBeVisible();
  const top = await page.locator('#charlist [data-fold="skill"]').evaluate(e => e.getBoundingClientRect().top); expect(top).toBeLessThan(400);
});
test('PD-287: an attack on the mat offers its damage roll, and tapping it throws damage', async ({ app, page }) => {
  await fighter(page, app);
  await page.locator('#charlist [data-key^="atk:"]').first().click(); await page.click('#rollbtn'); await app.run(pd => { pd.step(1800); });
  const d = page.locator('#dmgnext'); await expect(d).toBeVisible(); await expect(page.locator('#backtosheet')).toBeVisible();
  await d.click(); await page.click('#rollbtn'); await app.run(pd => { pd.step(1800); });
  const log = await page.evaluate(() => window.__pd.bag.log.map(e => e.label || e.set));
  expect(log.join('|')).toMatch(/Longsword damage/);
  await expect(page.locator('#dmgnext')).toBeHidden();
});
test('PD-287: a damage roll offers no second damage button', async ({ app, page }) => {
  await fighter(page, app);
  await page.locator('#charlist [data-key^="dmg:"]').first().click(); await page.click('#rollbtn'); await app.run(pd => { pd.step(1800); });
  await expect(page.locator('#backtosheet')).toBeVisible(); await expect(page.locator('#dmgnext')).toBeHidden();
});
test('PD-290: clearing the roll log offers Undo that brings it back', async ({ app, page }) => {
  await app.open({ seed: 3, query: 'demo=dm' });
  await page.evaluate(() => { window.__pd.bag.log.push({ ts: Date.now(), notation: '1d6', total: '4', detail: '4' }); window.__pd.renderLog && window.__pd.renderLog(); });
  await page.evaluate(() => window.__pd.applyUi({ room: 'play', pane: 'log' }));
  await page.waitForTimeout(800); const n = await page.evaluate(() => window.__pd.bag.log.length); expect(n).toBeGreaterThan(0);
  await page.locator('#logpanel .lh button', { hasText: /^Clear$/ }).first().click();
  expect(await page.evaluate(() => window.__pd.bag.log.length)).toBe(0);
  await page.locator('#undotoast button', { hasText: /Undo/ }).click();
  expect(await page.evaluate(() => window.__pd.bag.log.map(e => e.notation + ':' + (e.note || '')))).toHaveLength(n);
});
test('Help > Debug hides Download inside an artifact (a plain download is never allowed there)', async ({ app, page }) => {
  await page.addInitScript(() => { window.claude = { use: async () => ({}) }; });
  await app.open({ seed: 3 });
  await page.evaluate(() => window.__help.open('debug')); await expect(page.locator('#dbgdownload')).toBeHidden(); await expect(page.locator('#dbgcopy')).toBeVisible();
});
