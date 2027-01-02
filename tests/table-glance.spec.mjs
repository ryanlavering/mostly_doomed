// MD-255 (owner, 2026-12-31): a tapped hero beside the map shows a middle-sized card; on a phone the line and the button stay. (MD-256, the buttons after a fight: table-wrap.spec.mjs.)
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';

const start = async (app, page, w, mode = 'manual') => {
  await page.setViewportSize({ width: w, height: w > 700 ? 720 : 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 2; i++) { await randomIntoParty(page); await page.waitForFunction(k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  return page.evaluate(async mode => { const t = window.__pdTable, pd = window.__pd, c = pd.bag.characters.find(x => 'c:' + x.id === Object.keys(t.view().game.cards).map(k => 'c:' + t.view().game.cards[k].card.cid)[0]); localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); t.submit('g/enc', { open: true });
    c.active = { ...(c.active || {}), 'conc:Bless': 1 }; pd.save(); t.emit('state'); return { key: 'c:' + c.id, gear: (c.items || []).filter(i => i.equipped).map(i => i.name), name: c.name }; }, mode);
};
for (const w of [1000, 1400]) test(`MD-255: beside the map at ${w}: HP, numbers, abilities, gear, concentration, and it fits`, async ({ app, page }) => {
  const h = await start(app, page, w); await page.locator(`#tabledrawer [data-mem="${h.key}"]`).click(); const card = page.locator(`#tabledrawer [data-now] [data-glance="${h.key}"]`);
  await expect(card.locator('.chc-name')).toHaveText(h.name); await expect(card.locator('.chc-hp')).toContainText('HP'); await expect(card.locator('[data-fact="ac"]')).toBeVisible(); await expect(card.locator('.chc-abil dd')).toHaveCount(6); await expect(card.locator('[data-line="concentrating"]')).toContainText('Bless'); if (h.gear.length) await expect(card.locator('[data-line="in use"]')).toContainText(h.gear[0]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/glance-${w}.png` });
  await page.waitForFunction(k => !!document.querySelector(`#tabledrawer [data-now] [data-glance="${k}"]`)?.closest('.ascroll'), h.key);   // the card is drawn anew on every change: find and measure it in one go
  const fit = await page.evaluate(k => { const n = document.querySelector(`#tabledrawer [data-now] [data-glance="${k}"]`), s = n.closest('.ascroll'), b = s.getBoundingClientRect(); return { side: s.scrollWidth - s.clientWidth, over: s.scrollHeight - s.clientHeight, small: [...n.querySelectorAll('*')].filter(x => x.children.length === 0 && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 14).length, w: b.width }; }, h.key); expect(fit).toMatchObject({ side: 0, small: 0 }); expect(fit.over).toBeLessThanOrEqual(1);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Close' }).or(page.locator('#tabledrawer [data-now]').getByText('Close', { exact: true })).first().click(); await expect(card).toHaveCount(0);
});
test('MD-255: on a phone the line stays, and the map is not covered', async ({ app, page }) => {
  const h = await start(app, page, 390); await page.locator(`#tabledrawer [data-mem="${h.key}"]`).click(); await expect(page.locator('#tabledrawer [data-now] .nowtext')).toContainText(h.name); await expect(page.locator('[data-glance]')).toHaveCount(0);
});
test('MD-259: the menu has Full screen, in and out; not where the browser has no such thing', async ({ app, page }) => {
  await start(app, page, 320); const menu = async () => { await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('menu')); return page.locator('#tabledrawer [data-sheet="menu"] [data-full]'); };
  let b = await menu(); await expect(b).toContainText('Full screen'); await b.click(); await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true); await expect(page.locator('#tabledrawer [data-sheet="menu"]')).toBeHidden();
  b = await menu(); await expect(b).toContainText('Leave full screen'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/full-320.png` }); await b.click(); await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.evaluate(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false })); await page.evaluate(() => Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { configurable: true, get: () => false })); await page.evaluate(() => window.__pdTable.emit('state')); await expect(await menu()).toHaveCount(0);
});

// MD-265 (owner): a hero made for the game can be kept from each of its larger cards.
const temps = async page => { await page.evaluate(() => { for (const c of window.__pd.bag.characters) window.__pd.charOps.edit(c.id, { temporary: { room: window.__pdTable.meta.roomId, at: Date.now(), since: 0 } }); window.__pdTable.emit('state'); }); }, isTemp = (page, cid) => page.evaluate(id => !!window.__pd.bag.characters.find(c => c.id === id).temporary, cid);
test('MD-265: Keep on the card at a glance: one tap, and the card says it is in the bag', async ({ app, page }) => {
  const h = await start(app, page, 1280), cid = h.key.slice(2); await temps(page); await page.locator(`#tabledrawer [data-mem="${h.key}"]`).click(); const card = page.locator(`#tabledrawer [data-now] [data-glance="${h.key}"]`), keep = card.getByRole('button', { name: `Keep ${h.name} in my bag` });
  await expect(keep).toBeVisible(); expect((await keep.boundingBox()).height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: 'test-results/shots/keep-glance-1280.png' }); await keep.click(); await expect(card).toContainText('In your bag'); await expect(keep).toHaveCount(0); await expect(card).not.toContainText('Temporary'); expect(await isTemp(page, cid)).toBe(false);
});
for (const w of [390, 320]) test(`MD-265 at ${w} px: Keep on the member's card and at the top of the full sheet`, async ({ app, page }) => {
  const h = await start(app, page, w), cid = h.key.slice(2); await temps(page); await page.evaluate(async k => (await import('/src/table/sheets.js')).openSheet('member', k), h.key); const member = page.locator('#tabledrawer [data-sheet="member"]'), keep = member.getByRole('button', { name: `Keep ${h.name} in my bag` });
  await expect(keep).toBeVisible(); await page.screenshot({ path: `test-results/shots/keep-member-${w}.png` }); await member.getByRole('button', { name: 'Open sheet' }).click(); const strip = page.locator('.ch-keep'); await expect(strip).toBeVisible(); await page.screenshot({ path: `test-results/shots/keep-sheet-${w}.png` });
  const b = strip.getByRole('button'); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); await b.click(); await expect.poll(() => isTemp(page, cid)).toBe(false); await expect(page.locator('.ch-keep button')).toHaveCount(0); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
