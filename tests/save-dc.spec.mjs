// Owner 2026-12-12 (card .41): a save spell's DC row sorts before its damage, and tapping it posts the DC to the log (and spends the slot, with Undo) like an attack does.
import { test, expect } from './helpers/app.mjs';
test('DC row is before the damage row, posts to the log and spends the slot', async ({ app, page }) => {
  await app.open({ seed: 5, query: 'demo=wizard' });
  await page.waitForFunction(() => window.__pd.charOps.list().some(x => x.name === 'Demo Wizard'));
  const id = await app.run(pd => { const o = pd.charOps, c = o.list().find(x => x.name === 'Demo Wizard'); o.edit(c.id, { items: [{ id: 'b', name: 'Burning Hands', type: 'generic', uses: null, equipped: false }] }); return c.id; });
  await page.evaluate(id => window.__pd.chars.go('sheet', id), id);
  const rows = page.locator('.ch-row[data-key^="sdc:"], .ch-row[data-key^="sdmg:"]');
  await expect(rows.first()).toHaveAttribute('data-key', /^sdc:/);
  await expect(rows.nth(1)).toHaveAttribute('data-key', /^sdmg:/);
  const before = await app.run((pd, id) => (pd.charOps.find(id).slots.used || {})[1] || 0, id);
  await page.locator('.ch-row[data-key^="sdc:"] .ch-zap').click();
  await expect(page.locator('#undotoast')).toContainText('level');
  expect(await app.run((pd, id) => (pd.charOps.find(id).slots.used || {})[1] || 0, id)).toBe(before + 1);
  expect(await app.run(pd => pd.bag.log.some(e => e.notation === 'DC' && /save DC/.test(e.label)))).toBe(true);
  await page.click('#undotoastbtn');
  expect(await app.run((pd, id) => (pd.charOps.find(id).slots.used || {})[1] || 0, id)).toBe(before);
});
