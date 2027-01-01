// MD-157: the menu keeps its place while the game goes on behind it, can pause the game, and has nothing loose at its foot.
import { test, expect } from './helpers/app.mjs';
import { justMe, openSheet, closeSheet, sheetBody, createMap, randomIntoParty } from './helpers/table.mjs';

const halted = page => page.evaluate(() => !!window.__pdTable.view().game.halt);
const top = page => page.evaluate(() => document.querySelector('#tabledrawer .sbody').scrollTop);
async function table(app, page, size = { width: 390, height: 560 }) {
  await page.setViewportSize(size); await app.open({ query: 'tablenet=loopback&seed=5' }); await justMe(page); await createMap(page); await randomIntoParty(page);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; t.submit('g/place', { key: k, x: 2, y: 2 }); t.submit('g/enc', {}); });
}

test('a sheet stays where it was scrolled to while the game redraws it, also when it was short for a moment, and on the way back to it', async ({ app, page }) => {
  await table(app, page); await openSheet(page, 'settings');
  await page.evaluate(() => { document.querySelector('#tabledrawer .sbody').scrollTop = 170; }); await page.waitForTimeout(200); const at = await top(page); expect(at).toBeGreaterThan(100);
  for (let i = 0; i < 5; i++) await page.evaluate(i => { const t = window.__pdTable; t.submit('g/elog', { text: 'a bot did ' + i }); t.emit('state'); }, i); expect(await top(page)).toBe(at);
  // something in it goes away and comes back: the browser moves the sheet up, the next redraw puts it back
  await page.evaluate(async () => { const b = document.querySelector('#tabledrawer .sbody'); for (const s of b.children) s.style.display = 'none'; void b.scrollHeight; await new Promise(r => setTimeout(r, 250)); for (const s of b.children) s.style.display = ''; window.__pdTable.emit('state'); });
  await expect.poll(() => top(page)).toBe(at);
  // the same with a redraw while it is short
  await page.evaluate(async () => { const b = document.querySelector('#tabledrawer .sbody'), t = window.__pdTable, wait = ms => new Promise(r => setTimeout(r, ms)), s = document.createElement('style'); s.textContent = '#tabledrawer .sbody>*{display:none!important}'; document.head.append(s); void b.scrollHeight; await wait(60); t.emit('state'); await wait(60); t.emit('state'); await wait(60); s.remove(); t.emit('state'); });
  await expect.poll(() => top(page)).toBe(at);
  await page.locator('#tabledrawer .sback').click(); await expect(sheetBody(page, 'menu')).toBeVisible(); await closeSheet(page);
  await openSheet(page, 'settings'); expect(await top(page)).toBe(0);   // closed and opened anew: from the top
  await closeSheet(page); await page.setViewportSize({ width: 390, height: 400 }); await openSheet(page, 'menu'); await page.evaluate(() => { document.querySelector('#tabledrawer .sbody').scrollTop = 60; }); await page.waitForTimeout(200); const was = await top(page); expect(was).toBeGreaterThan(20);
  await page.evaluate(async () => (await import('/src/table/sheets.js')).pushSheet('help')); await expect(sheetBody(page, 'help')).toBeVisible(); await page.locator('#tabledrawer .sback').click(); await expect(sheetBody(page, 'menu')).toBeVisible(); expect(await top(page)).toBe(was);
});

test('what is under a finger is not replaced until it lets go', async ({ app, page }) => {
  await table(app, page); await openSheet(page, 'settings');
  const mark = await page.evaluate(() => { const b = document.querySelector('#tabledrawer .sbody'), n = b.querySelector('[data-devicebox]'); n.__mine = 1; n.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true }), { touches: [1] })); for (let i = 0; i < 3; i++) window.__pdTable.emit('state'); return b.querySelector('[data-devicebox]').__mine; }); expect(mark).toBe(1);
  await page.evaluate(() => document.querySelector('#tabledrawer [data-devicebox]').dispatchEvent(Object.assign(new Event('touchend', { bubbles: true }), { touches: [] })));
  await expect.poll(() => page.evaluate(() => document.querySelector('#tabledrawer [data-devicebox]').__mine || 0)).toBe(0);   // and then it is drawn, without waiting for more news
});

test('pausing in menus: off at first; switched on, a menu pauses and closing or folding it goes on; a pause by hand is left alone', async ({ app, page }) => {
  await table(app, page); await openSheet(page, 'settings'); const box = page.locator('#tabledrawer [data-menupause]'); await expect(box).not.toBeChecked(); await page.waitForTimeout(300); expect(await halted(page)).toBe(false);
  await box.check(); await expect.poll(() => halted(page)).toBe(true); await closeSheet(page); await expect.poll(() => halted(page)).toBe(false);
  await openSheet(page, 'menu'); await expect.poll(() => halted(page)).toBe(true); await openSheet(page, 'people'); expect(await halted(page)).toBe(true);
  await page.evaluate(async () => (await import('/src/table/sheets.js')).foldSheet()); await expect.poll(() => halted(page)).toBe(false); await page.locator('#tabledrawer [data-folded]').click(); await expect.poll(() => halted(page)).toBe(true);
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: false })); await expect.poll(() => page.evaluate(() => localStorage.getItem('md.table.menupaused') || ''), 'a tick has seen it').toBe(''); await page.waitForTimeout(400); expect(await halted(page)).toBe(false); await closeSheet(page);   // resumed by hand: not paused again
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await openSheet(page, 'menu'); await closeSheet(page); await page.waitForTimeout(400); expect(await halted(page)).toBe(true);
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: false })); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('turns')); await page.waitForTimeout(400); expect(await halted(page)).toBe(false);   // the turn order is play, not a menu
});

test('a reload with the menu open does not leave the game paused', async ({ app, page }) => {
  await table(app, page); await page.evaluate(() => localStorage.setItem('md.table.menupause', '1')); await openSheet(page, 'menu'); await expect.poll(() => halted(page)).toBe(true);
  await page.reload(); await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready && window.__pdTable.view().game.enc, null, { timeout: 15000 }); await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Continue/.test(x.textContent) && x.offsetParent); if (b) b.click(); });
  await expect.poll(() => halted(page), { timeout: 10000 }).toBe(false);
});

for (const width of [320, 390]) test(`Story, Help and Settings hold what hung under the menu, ${width} px`, async ({ app, page }) => {
  await table(app, page, { width, height: 700 }); const d = page.locator('#tabledrawer');
  // measured in one go: a redraw may replace a button between two looks
  const fits = async name => { expect(await d.locator('.sbody').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0); expect(await d.locator('.sbody').evaluate(b => [...b.querySelectorAll('button, select, label')].filter(n => n.offsetParent && n.getBoundingClientRect().height < 40).map(n => n.textContent)), name).toEqual([]); await page.screenshot({ path: `test-results/shots/menu-${name}-${width}.png` }); };
  await openSheet(page, 'menu'); for (const b of await sheetBody(page, 'menu').locator('.mout').allTextContents()) expect(b).toMatch(/Save game|New game|Start screen|Full screen/); await fits('menu');
  await d.locator('[data-go="story"]').click(); await expect(sheetBody(page, 'story').locator('button').first()).toHaveText('The story so far'); await expect(sheetBody(page, 'story').locator('[data-tochain]')).toBeVisible(); await fits('story');
  await d.locator('.sback').click(); await d.locator('[data-go="help"]').click(); await expect(sheetBody(page, 'help').locator('[data-toguide]')).toBeVisible(); await fits('help');
  await openSheet(page, 'menu').catch(() => {}); await closeSheet(page); await openSheet(page, 'settings'); await fits('settings');
});
