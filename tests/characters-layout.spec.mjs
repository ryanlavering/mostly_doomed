// Characters: Edit form layout (PD-142.14.47): the dice-button rows share one right edge, so there is no ragged gap around ▾ and 🎲.
import { test, expect } from './helpers/app.mjs';
for (const [w, h] of [[1100, 800], [390, 800]]) test(`Edit: dice-button rows line up at ${w}px`, async ({ app, page }) => {
  await page.setViewportSize({ width: w, height: h }); await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); o.create('Anya'); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist [data-id]').first().click();
  await page.getByRole('button', { name: 'Edit' }).click();
  const rows = await page.evaluate(() => [...document.querySelectorAll('#charlist .ch-field')].filter(f => f.querySelector(':scope>.btn.dice')).map(f => { const r = e => e && Math.round(e.getBoundingClientRect().right); return { dice: r(f.querySelector('.btn.dice')), arrow: r(f.querySelector('.ch-arrow')), input: r(f.querySelector('input')), ta: getComputedStyle(f.querySelector('input')).textAlign }; }));
  expect(rows.length).toBeGreaterThanOrEqual(4);
  expect(new Set(rows.map(r => r.dice)).size).toBe(1);
  expect(new Set(rows.filter(r => r.arrow).map(r => r.arrow)).size).toBe(1);
  for (const r of rows) { expect(r.ta).toBe('left'); expect(r.dice - (r.arrow || r.input)).toBeLessThan(60); }
});
