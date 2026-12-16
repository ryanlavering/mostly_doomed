// v5.1b: the Party drawer on two pages of one browser over the loopback net: DM tracker projection, party cards, roll feed, request inbox, privacy. Screenshots go to test-results for owner review.
import { test, expect } from './helpers/app.mjs';
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 });

async function twoPlayers(app, page, context) {
  await app.open({ query: 'tablenet=loopback' });
  await page.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); });
  await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana'));   // the DM starts the table
  await until(page, () => window.__pdTable.view().ready);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage();
  await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag);
  await b.evaluate(() => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); const id = o.create('Thorn'); o.edit(id, { hp: { max: 20, cur: 14 }, ac: 16, class: 'Fighter', level: 3 }); localStorage.setItem('pd.table.cid', id); });
  await b.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(b, () => window.__pdTable.view().ready);
  await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' }));
  await until(page, () => window.__pdTable.view().members.length === 2);
  return b;
}

test('DM shares a tracker projection; the player sees bands, no hidden rows, and their own card', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 2, turn: 0, rows: [
    { name: 'Goblin 1', total: 15, kind: 'monster', hp: { cur: 3, max: 7 }, ac: 15 },
    { name: 'Assassin', total: 12, kind: 'monster', hp: { cur: 30, max: 30 }, vis: 'hidden' },
    { name: 'Dana the Wise', total: 9, kind: 'pc', hp: { cur: 8, max: 20 } }] }; });
  await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.length === 2; });
  const txt = await b.locator('#tabledrawer').innerText();
  expect(txt).toContain('Goblin 1'); expect(txt).toContain('bloodied'); expect(txt).not.toContain('Assassin'); expect(txt).not.toContain('3/7');
  // the player's own card reaches the DM
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await expect(page.locator('#tabledrawer')).toContainText('Thorn'); await expect(page.locator('#tabledrawer')).toContainText('HP 14/20');
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game))).not.toContain('Assassin');
  await page.screenshot({ path: 'test-results/shots/table-dm.png' }); await b.screenshot({ path: 'test-results/shots/table-player.png' });
});

test('a roll from the player lands in the DM feed; a request reaches the DM inbox and Done clears it', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await b.waitForTimeout(700);   // let the poller note the log start
  await b.evaluate(() => { window.__pd.bag.log.push({ ts: Date.now(), notation: '1d20+5', label: 'Athletics · Thorn', total: '17', detail: '12 + 5' }); window.__pd.bag.log.push({ ts: Date.now() + 1, notation: '1d20', label: 'Secret', total: '4', secret: true }); });
  await until(page, () => window.__pdTable.view().game.feed.length >= 1);
  await expect(page.locator('#tabledrawer .feed')).toContainText('Athletics · Thorn');
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.feed))).not.toContain('Secret');
  await b.fill('#tabledrawer input[type=text]', 'I deal 5 to Goblin 1'); await b.getByRole('button', { name: 'Send to DM' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('I deal 5 to Goblin 1');
  await page.getByRole('button', { name: 'Done' }).click();
  await until(page, () => window.__pdTable.view().game.reqs.length === 0);
  await page.screenshot({ path: 'test-results/shots/table-dm-feed.png' });
});

test('a player who joins mid-encounter sees the current tracker and party; phone layout', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 4, turn: 1, rows: [{ name: 'Orc', total: 14, kind: 'monster', hp: { cur: 5, max: 30 } }, { name: 'Thorn', total: 11, kind: 'pc', hp: { cur: 14, max: 20 } }] }; });
  await until(b, () => window.__pdTable.view().game.proj && window.__pdTable.view().game.proj.round === 4);
  const c = await context.newPage(); await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(page.url()); await c.waitForFunction(() => window.__pd && window.__pd.bag);
  const meta = await page.evaluate(() => window.__pdTable.meta);
  await c.evaluate(() => import('/src/table/tablepane.js').then(m => m.toggleTable()));
  await c.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(c, () => window.__pdTable.view().ready);
  await c.evaluate(() => window.__pdTable.submit('join', { name: 'Cy' }));
  await until(c, () => { const p = window.__pdTable.view().game.proj; return p && p.round === 4 && p.rows.length === 2; });
  await expect(c.locator('#tabledrawer')).toContainText('Round 4'); await expect(c.locator('#tabledrawer')).toContainText('critical');
  await c.screenshot({ path: 'test-results/shots/table-phone-latejoin.png' });
});

test('Make host confirm opens above the full-screen drawer on a phone (run 9 P2)', async ({ app, page, context }) => {
  await twoPlayers(app, page, context);
  await page.setViewportSize({ width: 390, height: 780 });
  const mk = page.getByRole('button', { name: 'Make host' }).first();
  await expect(async () => { await page.evaluate(() => { document.querySelectorAll('details.roster').forEach(d => { d.open = true; }); }); await expect(mk).toBeVisible({ timeout: 500 }); }).toPass({ timeout: 10000 });   // a re-render can fold the roster again
  await mk.click();
  const yes = page.locator('.gt.modal-back button.primary');
  await expect(yes).toBeVisible();
  const top = await yes.evaluate(el => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el === t || el.contains(t); });
  expect(top).toBe(true);
});

test('invite link never uses localhost when a LAN address is set; the drawer asks for it on localhost', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' });
  const r = await page.evaluate(async () => {
    const m = await import('/src/table/tablepane.js');
    const loc = { hostname: 'localhost', protocol: 'http:', origin: 'http://localhost:8123', pathname: '/index.html' };
    return [m.inviteBase(loc, '192.168.1.20:8123'), m.inviteBase(loc, 'http://192.168.1.20:8123/x'), m.inviteBase(loc, ''), m.inviteBase(loc, 'bad host!'),
      m.inviteBase({ ...loc, hostname: '192.168.1.5', origin: 'http://192.168.1.5:8123' }, '10.0.0.1:1')];
  });
  expect(r).toEqual(['http://192.168.1.20:8123/index.html', 'http://192.168.1.20:8123/index.html', 'http://localhost:8123/index.html', 'http://localhost:8123/index.html', 'http://192.168.1.5:8123/index.html']);
  await app.nav.toPlay(); await page.click('#partybtn');
  const box = page.locator('#tabledrawer .lanbox input'); await expect(box).toBeVisible();
  await box.fill('192.168.1.20:8123'); await box.dispatchEvent('change');
  expect(await page.evaluate(() => window.__pdTable.base)).toBe('http://192.168.1.20:8123' + new URL(page.url()).pathname);
});
