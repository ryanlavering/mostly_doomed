// Characters spike, stage 7: Notes (alignment grid, backstory generator, notes) and the character Log (filters, + Event, undo).
import { test, expect } from './helpers/app.mjs';
async function open(page, app, sub) {
  await app.open({ seed: 4 });
  const id = await page.evaluate(() => { const pd = window.__pd; for (const c of [...pd.charOps.list()]) pd.charOps.remove(c.id); const id = pd.charOps.create('Vex'); pd.charOps.edit(id, { class: 'Rogue', species: 'Halfling', hp: { max: 20, cur: 20 } }); return id; });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist .ch-card, #charlist [data-id]').first().click();
  await page.click(`.ch-subtab[data-sub="${sub}"]`); return id;
}

test('alignment: tap a square for its one-line description, tap again to clear; backstory and notes save when you leave the box', async ({ app, page }) => {
  const id = await open(page, app, 'notes');
  await page.click('.ch-al[data-a="cg"]'); await expect(page.locator('#chalignline')).toContainText('Chaotic good: Follows their conscience');
  expect(await page.evaluate(i => window.__pd.charOps.find(i).alignment, id)).toBe('cg');
  await page.click('.ch-al[data-a="cg"]'); expect(await page.evaluate(i => window.__pd.charOps.find(i).alignment, id)).toBe('');
  await page.fill('#chbackstory', 'Born in a hat.'); await page.fill('#chnotes', 'Owes Gerald 4 gp.'); await page.locator('#chnotes').blur();
  expect(await page.evaluate(i => { const c = window.__pd.charOps.find(i); return [c.backstory, c.notes]; }, id)).toEqual(['Born in a hat.', 'Owes Gerald 4 gp.']);
});

test('the backstory generator makes five lines, keeps a locked one on Roll again, and Use this adds the prose to the backstory', async ({ app, page }) => {
  const id = await open(page, app, 'notes');
  await page.click('#chgenbtn'); await expect(page.locator('#chgen .ch-genrow')).toHaveCount(5);
  const origin = await page.locator('#chgen .ch-genrow').nth(0).locator('span').textContent(), quirk = await page.locator('#chgen .ch-genrow').nth(4).locator('span').textContent();
  await page.locator('#chgen .ch-genrow').nth(0).locator('input').check();
  await page.click('#chgenagain'); await expect(page.locator('#chgen .ch-genrow').nth(0).locator('span')).toHaveText(origin);
  await page.fill('#chbackstory', 'Existing text.'); await page.locator('#chbackstory').blur();
  await page.click('#chgenuse'); await expect(page.locator('#chgen')).toBeHidden();
  const bs = await page.evaluate(i => window.__pd.charOps.find(i).backstory, id);
  expect(bs.startsWith('Existing text.\n\nVex ')).toBe(true); expect(bs).toContain(origin.replace(/[.!?]+$/, '')); expect(quirk.length).toBeGreaterThan(3);
});

test('the Log lists newest first, filters by type, takes a + Event line, and Undo reverses a use or the latest HP change but keeps the line', async ({ app, page }) => {
  const id = await open(page, app, 'log');
  await page.evaluate(i => { const o = window.__pd.charOps; o.hp(i, 'damage', 5); o.hp(i, 'heal', 2); const it = o.addItem(i, { name: 'Potion', type: 'potion', uses: 2 }).item; o.useItem(i, it.id); }, id);
  await page.click('.ch-subtab[data-sub="notes"]'); await page.click('.ch-subtab[data-sub="log"]');   // repaint
  await expect(page.locator('.ch-le').first()).toContainText('Used Potion (2 → 1)');
  await page.click('#chlogfilter [data-f="hp"]'); await expect(page.locator('.ch-le')).toHaveCount(2);
  await expect(page.locator('.ch-le .lundo')).toHaveCount(1);   // only the latest HP line can be undone
  await page.locator('.ch-le .lundo').click();
  expect(await page.evaluate(i => window.__pd.charOps.find(i).hp.cur, id)).toBe(15);   // 20 -5 = 15, healed to 17, undone back to 15
  await expect(page.locator('.ch-le.undone')).toHaveCount(1);
  await page.click('#chlogfilter [data-f="all"]'); await page.fill('#chevtext', 'Met a goose.'); await page.click('#chevadd');
  await expect(page.locator('.ch-le').first()).toContainText('Met a goose.');
  await page.click('#chlogfilter [data-f="item"]'); await page.locator('.ch-le .lundo').click();
  expect(await page.evaluate(i => window.__pd.charOps.find(i).items[0].uses, id)).toBe(2);
});
