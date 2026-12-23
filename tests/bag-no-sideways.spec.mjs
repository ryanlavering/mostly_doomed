// PD-446: on a phone the bag scrolls up and down, never sideways, and nothing in it is cut off at the right.
import { test, expect } from './helpers/app.mjs';

test('the character sheet, its Edit form and the creator fit a phone screen', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ seed: 5 });
  await page.evaluate(async () => { const pd = window.__pd, o = pd.charOps; for (const c of [...o.list()]) o.remove(c.id); await pd.randomCharacter(); });
  await app.nav.openSheet();
  const fits = async what => { for (const width of [390, 320]) { await page.setViewportSize({ width, height: 700 });
    const r = await page.evaluate(() => { const l = document.querySelector('#charlist'), edge = l.getBoundingClientRect().right - parseFloat(getComputedStyle(l).paddingRight) + 1; l.scrollLeft = 80; const moved = l.scrollLeft; l.scrollLeft = 0;
      return { moved, page: document.documentElement.scrollWidth - innerWidth, wide: [...l.querySelectorAll('.ch-form *, .ch-field, .ch-field *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > edge).map(e => e.tagName + ' ' + e.textContent.slice(0, 40)) }; });
    expect(r, `${what} at ${width}`).toEqual({ moved: 0, page: 0, wide: [] }); } };
  await fits('sheet');
  await page.locator('#charlist').getByRole('button', { name: 'Edit', exact: true }).first().click(); await expect(page.locator('#chname')).toBeVisible(); await fits('edit');
  await page.locator('#charlist').getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await page.evaluate(() => { document.querySelector('#charlist .ch-back')?.click(); });
  await page.getByRole('button', { name: '+ Add character' }).first().click(); await expect(page.locator('#chcrlean')).toBeVisible(); await fits('creator');
  await page.setViewportSize({ width: 390, height: 700 }); await page.locator('#chcrrules').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/shots/bag-fit.png' });
});
