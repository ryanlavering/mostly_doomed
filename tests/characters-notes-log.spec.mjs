// Characters spike, stage 7: Notes (alignment grid, backstory generator, notes) and the character Log (filters, + Event, undo).
import { test, expect } from './helpers/app.mjs';
async function open(page, app, sub) {
  await app.open({ seed: 4 });
  const id = await page.evaluate(() => { const pd = window.__pd; for (const c of [...pd.charOps.list()]) pd.charOps.remove(c.id); const id = pd.charOps.create('Vex'); pd.charOps.edit(id, { class: 'Rogue', species: 'Halfling', hp: { max: 20, cur: 20 } }); return id; });
  await app.nav.openSheet();
  if (sub === 'notes') { await page.click('.ch-subtab[data-sub="log"]'); await expect(page.locator('#chnotesbox')).not.toHaveAttribute('open', ''); await page.click('#chnotesbox > summary'); }   // Notes fold above the log (PD-321)
  else await page.click(`.ch-subtab[data-sub="${sub}"]`);
  return id;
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
  await page.click('.ch-subtab[data-sub="sheet"]'); await page.click('.ch-subtab[data-sub="log"]');   // repaint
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

test('Diary: editing Notes leaves the first snippet of what changed in the log; a cut shows struck through; Notes stay folded until opened', async ({ app, page }) => {
  const id = await open(page, app, 'log');
  await expect(page.locator('#chnotesbox')).not.toHaveAttribute('open', '');
  await page.click('#chnotesbox > summary');
  await page.fill('#chnotes', 'Afterward, we slept in the barn and the goat watched us all night long.'); await page.locator('#chnotes').blur();
  await expect(page.locator('.ch-le-note').first()).toContainText('Diary: "Afterward, we slept in the barn and the…"');   // the log repaints in place, the box stays open
  await expect(page.locator('#chnotesbox')).toHaveAttribute('open', '');
  await page.fill('#chnotes', 'Afterward, we slept in the barn.'); await page.locator('#chnotes').blur();
  const row = page.locator('.ch-le-note').first(); await expect(row).toContainText('Diary:'); await expect(row.locator('s')).toContainText('and the goat watched us all night');
  expect(await page.evaluate(i => window.__pd.charOps.find(i).log.filter(e => e.type === 'note' && e.data && e.data.kind === 'diary').map(e => [e.data.add, e.data.del]), id)).toEqual([['Afterward, we slept in the barn and the…', ''], ['', 'and the goat watched us all night long']]);
  await page.fill('#chnotes', 'Afterward, we slept in the barn.'); await page.locator('#chnotes').blur();   // unchanged: no new line
  expect(await page.evaluate(i => window.__pd.charOps.find(i).log.filter(e => e.data && e.data.kind === 'diary').length, id)).toBe(2);
  await page.click('.ch-subtab[data-sub="sheet"]'); await page.click('.ch-subtab[data-sub="log"]'); await expect(page.locator('#chnotesbox')).toHaveAttribute('open', '');
});

test('Diary: the diff helper skips the shared start and end and clips long snippets', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const r = await page.evaluate(async () => { const m = await import('/src/characters.js'); return [m.diaryDiff('', 'Hello'), m.diaryDiff('a b c', 'a X c'), m.diaryDiff('same', 'same'), m.diaryDiff('x'.repeat(80), 'y'.repeat(80))]; });
  expect(r[0]).toMatchObject({ add: 'Hello', del: '', text: 'Diary: "Hello"' });
  expect(r[1]).toMatchObject({ add: 'X', del: 'b', text: 'Diary: "X" struck "b"' }); expect(r[2]).toBeNull();
  expect(r[3].add).toBe('y'.repeat(40) + '…'); expect(r[3].del).toBe('x'.repeat(40) + '…');
});
