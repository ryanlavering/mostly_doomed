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

test('the Bag has its own Table and Log buttons that close it (PD-142.14.38)', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open();
  await page.evaluate(() => document.body.classList.remove('design'));
  await page.click('#bagbtn'); await expect(page.locator('#sheetgo')).toBeVisible();
  await page.click('#sheetgo [data-go="log"]'); await expect(page.locator('#bagsheet')).toBeHidden(); await expect(page.locator('#logpanel')).toBeVisible();
  await page.click('#bagbtn'); await page.click('#sheetgo [data-go="table"]'); await expect(page.locator('#bagsheet')).toBeHidden(); await expect(page.locator('#logpanel')).toBeHidden();
});

test('phone: the Bag header keeps design, set and character on one row (PD-142.14.36)', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Brunhilde the Long-Named Wanderer'); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`.ch-use[data-use="${id}"]`).first().click().catch(() => {});
  const g = await page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { open: r('#bagopen'), set: r('#bagsetchip'), ch: r('#bagchar'), tabs: r('#sheettabs'), w: innerWidth }; });
  expect(g.tabs.top).toBeLessThan(200);                       // was about 245
  expect(g.set.left).toBeGreaterThanOrEqual(g.open.right - 1); // set chip to the right of the design card
  expect(g.ch.right).toBeLessThanOrEqual(g.w); expect(g.ch.left).toBeGreaterThanOrEqual(g.open.right - 1);
});

test('the sheet puts Actions first and folds Saves and Skills, remembered (PD-142.14.32, .42)', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Mira'); });
  await page.evaluate(i => { window.__pd.charOps.edit(i, { class: 'Cleric', castAbility: 'wis' }); }, id);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await expect(page.locator('.ch-row[data-key="skill:stealth"]')).toBeVisible();
  const skills = page.locator('[data-fold="skill"]'); await expect(skills).toContainText('Skills (');
  await skills.click(); await expect(page.locator('.ch-row[data-key="skill:stealth"]')).toBeHidden(); await expect(page.locator('.ch-row[data-key="init"]')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click(); await page.locator('.ch-acts:not(.ch-acts-top) .btn', { hasText: 'Cancel' }).click();   // back to the sheet: still folded
  await expect(page.locator('.ch-row[data-key="skill:stealth"]')).toBeHidden();
  await page.locator('[data-fold="skill"]').click(); await expect(page.locator('.ch-row[data-key="skill:stealth"]')).toBeVisible();
});
test('Spellcasting ability is set in Edit, validated, and used by spell rows (PD-142.14.15)', async ({ app, page }) => {
  await app.open();
  const r = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Mira'); const bad = o.edit(id, { castAbility: 'luck' }); const ok = o.edit(id, { castAbility: 'cha' }); return { bad: bad.ok, ok: ok.ok, v: o.find(id).castAbility }; });
  expect(r).toEqual({ bad: false, ok: true, v: 'cha' });
});

test('the sheet and Edit headings show the character\'s dice chip beside the name', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Tamsin'); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await expect(page.locator('.ch-bar .ch-t .ch-barthumb')).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit' }).click(); await expect(page.locator('.ch-bar .ch-t .ch-barthumb')).toHaveCount(1);
});

for (const [w, h] of [[1280, 800], [390, 780]]) test(`Back to NAME is centred on the mat, not the screen, at ${w}px`, async ({ app, page }) => {
  await page.setViewportSize({ width: w, height: h }); await app.open();
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); o.create('Tamsin'); });
  await app.run(pd => { const id = pd.charOps.list()[0].id; pd.backToSheet(id); });
  const g = await page.evaluate(() => { const b = document.getElementById('backtosheet'); if (!b) return null; const s = document.getElementById('stage').getBoundingClientRect(), r = b.getBoundingClientRect(); return { bc: r.left + r.width / 2, sc: s.left + s.width / 2, inside: b.parentElement.id }; });
  expect(g).not.toBeNull(); expect(g.inside).toBe('stage'); expect(Math.abs(g.bc - g.sc)).toBeLessThan(2);
});

test('a character name on a log line opens that character\'s sheet', async ({ app, page }) => {
  await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Tamsin'); });
  await app.run((pd, i) => { pd.bag.log.push({ ts: Date.now(), notation: 'd20', total: '12', detail: '', character: i }); }, id).catch(async () => { await page.evaluate(i => { window.__pd.bag.log.push({ ts: Date.now(), notation: 'd20', total: '12', detail: '', character: i }); }, id); });
  await app.nav.openLog(); await app.run(pd => pd.renderLog());
  await page.locator('#logpanel .who.go', { hasText: 'Tamsin' }).click();
  await expect(page.locator('#bagsheet')).toBeVisible(); await expect(page.locator('.ch-bar .ch-t')).toContainText('Tamsin');
});

test('round 10: Bag tab row fits Table and Log at 390px; Back chip hides when the Bag opens; log chip sits beside the name link', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await app.open();
  await page.evaluate(() => document.body.classList.remove('design'));
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); return o.create('Tamsin'); });
  await page.evaluate(i => window.__pd.backToSheet(i), id); await expect(page.locator('#backtosheet')).toBeVisible();
  await page.click('#bagbtn'); await expect(page.locator('#backtosheet')).toBeHidden();
  const r = await page.evaluate(() => { const g = document.querySelector('#sheetgo').getBoundingClientRect(), t = document.querySelector('#sheettabs').getBoundingClientRect(); return { right: g.right, tabs: t.right, w: innerWidth }; });
  expect(r.right).toBeLessThanOrEqual(r.w); expect(r.right).toBeLessThanOrEqual(r.tabs + 1);
  await page.evaluate(i => { window.__pd.bag.log.push({ ts: Date.now(), notation: 'd20', total: '12', detail: '', character: i }); }, id);
  await page.click('#sheetgo [data-go="log"]'); await app.run(pd => pd.renderLog());
  await expect(page.locator('#logpanel .who.go .lithumb')).toHaveCount(1);
});

test('round 11: opening a sheet from a log name starts at the top', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open();
  const id = await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const i = o.create('Tamsin'); window.__pd.bag.log.push({ ts: Date.now(), notation: 'd20', total: '12', detail: '', character: i }); return i; });
  await page.evaluate(() => document.body.classList.remove('design'));
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator(`#charlist [data-id="${id}"]`).click();
  await page.evaluate(() => { for (let n = document.getElementById('charlist'); n && n !== document.body; n = n.parentElement) n.scrollTop = 9999; });
  await page.click('#sheetgo [data-go="log"]'); await app.run(pd => pd.renderLog());
  await page.locator('#logpanel .who.go').first().click(); await page.waitForTimeout(300);
  const tops = await page.evaluate(() => { const o = []; for (let n = document.getElementById('charlist'); n && n !== document.body; n = n.parentElement) o.push(n.scrollTop); return o; });
  expect(Math.max(...tops)).toBe(0);
});
