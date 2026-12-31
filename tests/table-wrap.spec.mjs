// PD-465: after a fight: After the fight and Keep exploring. After the fight is one sheet: who made it, XP, level up, a rest, the next adventure.
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, createMap, randomIntoParty, until, closeSheet, justMe } from './helpers/table.mjs';

const btns = p => p.locator('#tabledrawer [data-now] .abtns button');
const sideways = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); });

test('Just me after a fight: After the fight holds XP, level up, rest and the next adventure; Keep exploring puts it away', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await page.evaluate(() => localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'));
  await randomIntoParty(page); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(x => !x.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable, pd = window.__pd; pd.charOps.edit(c, { level: 1, xp: 290, temporary: { room: t.meta.roomId, since: 0 } }); pd.save();
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'monster', hp: { cur: 7, max: 7 }, ac: 13 }] };
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 }); t.submit('g/place', { key: 'm:Goblin', x: 5, y: 2 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Goblin' }));
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'free'); await expect(btns(page).filter({ hasText: 'After the fight' })).toHaveCount(0);   // MD-256: in Full auto it goes by itself, and nobody can level up yet
  await expect(page.locator('#tabledrawer [data-question]')).toHaveCount(0); await expect(page.locator('#tabledrawer [data-key="xp"]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-after-390x700.png' });
  await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('wrap'));
  const sheet = page.locator('#tabledrawer [data-sheet="wrap"]');
  await expect(sheet.locator('[data-whomadeit]')).toContainText('HP'); await expect(sheet.locator('[data-survivors]')).toHaveCount(0);   // MD-257
  await expect(sheet.locator('[data-key="restoffer"]')).toBeVisible();
  await expect(sheet.locator('[data-key="sceneroll"], [data-wrapnext]').first()).toBeVisible(); await expect(sheet.locator('[data-levelup]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-wrap-390x700.png' }); expect(await sideways(page)).toBeLessThanOrEqual(1);
  for (const [w, h] of [[320, 640], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await expect(sheet.locator('[data-key="xp"]')).toBeVisible(); await page.screenshot({ path: `test-results/shots/pd465-wrap-${w}x${h}.png` }); expect(await sideways(page)).toBeLessThanOrEqual(1); }
  await page.setViewportSize({ width: 390, height: 700 });
  await sheet.locator('[data-key="xp"]').getByRole('button', { name: 'Award XP' }).click();
  await expect(sheet.locator('[data-levelup]')).toContainText('can reach level 2'); await expect(sheet.locator('[data-key="xp"]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-wrap-levelup-390x700.png' });
  await closeSheet(page); await expect(btns(page).nth(1)).toHaveText('After the fight'); await expect(btns(page).nth(1)).not.toHaveClass(/primary/); await expect(btns(page).first()).toHaveClass(/primary/);   // a new level: offered, not the default
  await btns(page).filter({ hasText: 'Keep exploring' }).click();
  await expect(btns(page).filter({ hasText: 'After the fight' })).toHaveCount(0); await expect(page.locator('#tabledrawer [data-question]')).toHaveCount(0);
});

test('a player sees only their own part: their level, not the XP or the rest offer', async ({ app, page, context }) => {
  test.setTimeout(120000); const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 700 });
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + Object.values(t.view().game.cards)[0].card.cid; window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'monster', hp: { cur: 7, max: 7 }, ac: 13 }] };
    t.submit('g/place', { key: k, x: 1, y: 2 }); t.submit('g/place', { key: 'm:Goblin', x: 5, y: 2 }); t.submit('g/enc', {}); });
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await b.evaluate(() => { const v = window.__pdTable.view(), o = window.__pd.charOps; o.edit(v.game.cards[v.me].card.cid, { level: 3, xp: 2700 }); window.__pd.save(); });
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Goblin' }));
  for (const p of [page, b]) { await expect(btns(p).first()).toHaveText('Keep exploring'); await expect(btns(p).nth(1)).toHaveText('After the fight'); }
  await btns(b).nth(1).click(); const sheet = b.locator('#tabledrawer [data-sheet="wrap"]');
  await expect(sheet.locator('[data-levelup]')).toContainText('Thorn can reach level 4');
  await expect(sheet.locator('[data-key="xp"], [data-key="restoffer"], [data-survivors], [data-wrapnext]')).toHaveCount(0);
  await b.screenshot({ path: 'test-results/shots/pd465-wrap-player-390x700.png' });
  await sheet.getByRole('button', { name: 'Level up Thorn' }).click(); await expect(b.locator('#chlvapply, .ch-hint.warn').first()).toBeVisible(); await b.screenshot({ path: 'test-results/shots/pd465-levelup-screen-390x700.png' });
});
