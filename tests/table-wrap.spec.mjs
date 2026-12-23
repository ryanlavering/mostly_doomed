// PD-465: after a fight: Wrap up and Explore on. Wrap up is one sheet: who made it, XP, level up, keep a stranger, a rest, the next adventure.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, createMap, randomIntoParty, until, closeSheet } from './helpers/table.mjs';

const btns = p => p.locator('#tabledrawer [data-now] .abtns button');
const sideways = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); });

test('Just me after a fight: Wrap up holds XP, level up, the stranger, rest and the next adventure; Explore on puts it away', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await page.evaluate(() => localStorage.setItem('pd.table.decide.' + window.__pdTable.meta.roomId, 'auto'));
  await randomIntoParty(page); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(x => !x.away).card.cid);
  await page.evaluate(c => { const t = window.__pdTable, pd = window.__pd; pd.charOps.edit(c, { level: 1, xp: 290, temporary: { room: t.meta.roomId, since: 0 } }); pd.save();
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'monster', hp: { cur: 7, max: 7 }, ac: 13 }] };
    t.submit('g/place', { key: 'c:' + c, x: 1, y: 2 }); t.submit('g/place', { key: 'm:Goblin', x: 5, y: 2 }); t.submit('g/enc', {}); }, cid);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.evaluate(() => window.__pdTable.submit('g/down', { key: 'm:Goblin' }));
  await expect(btns(page).first()).toHaveText('Wrap up'); await expect(btns(page).nth(1)).toHaveText('Explore on');
  await expect(page.locator('#tabledrawer [data-question]')).toHaveCount(0); await expect(page.locator('#tabledrawer [data-key="xp"]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-after-390x700.png' });
  await btns(page).first().click();
  const sheet = page.locator('#tabledrawer [data-sheet="wrap"]');
  await expect(sheet.locator('[data-whomadeit]')).toContainText('HP'); await expect(sheet.locator('[data-survivors]')).toBeVisible(); await expect(sheet.locator('[data-key="restoffer"]')).toBeVisible();
  await expect(sheet.locator('[data-key="sceneroll"], [data-wrapnext]').first()).toBeVisible(); await expect(sheet.locator('[data-levelup]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-wrap-390x700.png' }); expect(await sideways(page)).toBeLessThanOrEqual(1);
  for (const [w, h] of [[320, 640], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await expect(sheet.locator('[data-key="xp"]')).toBeVisible(); await page.screenshot({ path: `test-results/shots/pd465-wrap-${w}x${h}.png` }); expect(await sideways(page)).toBeLessThanOrEqual(1); }
  await page.setViewportSize({ width: 390, height: 700 });
  await sheet.locator('[data-key="xp"]').getByRole('button', { name: 'Award XP' }).click();
  await expect(sheet.locator('[data-levelup]')).toContainText('can reach level 2'); await expect(sheet.locator('[data-key="xp"]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/pd465-wrap-levelup-390x700.png' });
  await closeSheet(page); await btns(page).filter({ hasText: 'Explore on' }).click();
  await expect(btns(page).filter({ hasText: 'Wrap up' })).toHaveCount(0); await expect(page.locator('#tabledrawer [data-question]')).toHaveCount(0);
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
  await expect(btns(page).first()).toHaveText('Wrap up'); await expect(btns(b).first()).toHaveText('Wrap up'); await expect(btns(b).nth(1)).toHaveText('Explore on');
  await btns(b).first().click(); const sheet = b.locator('#tabledrawer [data-sheet="wrap"]');
  await expect(sheet.locator('[data-levelup]')).toContainText('Thorn can reach level 4');
  await expect(sheet.locator('[data-key="xp"], [data-key="restoffer"], [data-survivors], [data-wrapnext]')).toHaveCount(0);
  await b.screenshot({ path: 'test-results/shots/pd465-wrap-player-390x700.png' });
  await sheet.getByRole('button', { name: 'Level up Thorn' }).click(); await expect(b.locator('#chlvapply, .ch-hint.warn').first()).toBeVisible(); await b.screenshot({ path: 'test-results/shots/pd465-levelup-screen-390x700.png' });
});
