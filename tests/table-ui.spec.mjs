// v5.1b: the Party drawer on two pages of one browser over the loopback net: DM tracker projection, party cards, roll feed, request inbox, privacy. Screenshots go to test-results for owner review.
import { test, expect } from './helpers/app.mjs';
import { createMap, openMore, ink, editView, openSheet, closeSheet } from './helpers/table.mjs';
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
    { name: 'Goblin 1', total: 15, kind: 'monster', vis: 'band', hp: { cur: 3, max: 7 }, ac: 15 },
    { name: 'Assassin', total: 12, kind: 'monster', hp: { cur: 30, max: 30 }, vis: 'hidden' },
    { name: 'Dana the Wise', total: 9, kind: 'pc', hp: { cur: 8, max: 20 } }] }; });
  await until(b, () => { const p = window.__pdTable.view().game.proj; return p && p.rows.length === 2; });
  await openSheet(b, 'party'); const txt = await b.locator('#tabledrawer').innerText();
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
  await expect(page.locator('#tabledrawer [data-log]')).toContainText(/Thorn rolls Athletics/);   // PD-459: a public roll is a line of the log
  expect(await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.feed))).not.toContain('Secret');
  await openSheet(b, 'ask'); await b.fill('#tabledrawer input[type=text]:not([aria-label^="LAN"])', 'I deal 5 to Goblin 1'); await b.getByRole('button', { name: 'Send to DM' }).click();
  await expect(page.locator('#tabledrawer')).toContainText('I deal 5 to Goblin 1');
  await page.getByRole('button', { name: 'Done' }).click();
  await until(page, () => window.__pdTable.view().game.reqs.length === 0);
  await page.screenshot({ path: 'test-results/shots/table-dm-feed.png' });
});

test('a player who joins mid-encounter sees the current tracker and party; phone layout', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(() => { window.__pd.bag.init = { round: 4, turn: 1, rows: [{ name: 'Orc', total: 14, kind: 'monster', vis: 'band', hp: { cur: 5, max: 30 } }, { name: 'Thorn', total: 11, kind: 'pc', hp: { cur: 14, max: 20 } }] }; });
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
  await page.setViewportSize({ width: 390, height: 780 }); await openSheet(page, 'people');
  const mk = page.getByRole('button', { name: 'Make host' }).first();
  const yes = page.locator('.gt.modal-back button.primary');
  await expect(async () => {   // the poll re-renders the roster (and folds it); retry the whole open-and-tap under load
    await page.evaluate(() => { document.querySelectorAll('details.roster').forEach(d => { d.open = true; }); });
    if (!(await yes.count())) await mk.click({ timeout: 2500 });
    await expect(yes).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 40000 });
  const top = await yes.evaluate(el => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el === t || el.contains(t); });
  expect(top).toBe(true);
  await expect(page.locator('.gt.modal-back')).toContainText('Hand over the DM role');   // run 15 P2: host and DM are different roles; the dialog says where the DM role moves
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

// playtest run 10 P1: a monster row added to the tracker before its token must not be published
test('monster rows stay private until the token stands visible; New map keeps the chosen size; scroll survives re-render', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' });
  await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana'));
  await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(() => { window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Troll', total: 12, kind: 'monster', hp: { cur: 40, max: 40 }, ac: 15 }] }; });
  // no map yet: a monster row is private by default (playtest run 11); the DM's checkbox publishes it
  await openSheet(page, 'party'); await expect(page.locator('#tabledrawer [data-withheld]')).toBeVisible();
  expect(await page.evaluate(() => { const p = window.__pdTable.view().game.proj; return !p || !p.rows.some(r => r.name === 'Troll'); })).toBe(true);
  await page.getByLabel('Show monsters to players').check(); await closeSheet(page);
  await page.waitForFunction(() => { const p = window.__pdTable.view().game.proj; return p && p.rows.some(r => r.name === 'Troll'); });
  // create a map from the UI, choosing 20x20
  await createMap(page, '20');
  await page.waitForFunction(() => window.__pdTable.view().game.map);
  expect(await page.evaluate(() => window.__pdTable.view().game.map.w)).toBe(20);
  // with a map and no token, a new monster row is withheld
  await page.evaluate(() => { window.__pd.bag.init.rows.push({ name: 'Orc', total: 9, kind: 'monster', hp: { cur: 15, max: 15 }, ac: 13 }); });
  await page.waitForFunction(() => { const p = window.__pdTable.view().game.proj; return p && !p.rows.some(r => r.name === 'Orc'); });
  await openSheet(page, 'party'); await expect(page.locator('#tabledrawer [data-withheld]')).toBeVisible();
  // the board's scroll position survives a re-render
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(page.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', '');
  await openMore(page, 'tools'); for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom +' }).click(); await closeSheet(page);   // the map opens whole, with nothing to pan (PD-348.17)
  await page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'); d.scrollLeft = 150; d.scrollTop = 120; });
  await page.waitForTimeout(100);
  await page.evaluate(() => { window.__pd.bag.init.rows.push({ name: 'Imp', total: 3, kind: 'monster', hp: { cur: 5, max: 5 }, ac: 12 }); window.__pdTable.submit('g/mode', { move: 'any' }); });
  await page.waitForTimeout(1500);
  const sc = await page.evaluate(() => { const d = document.querySelector('#tabledrawer .mapscroll'); return [d.scrollLeft, d.scrollTop]; });
  expect(sc).toEqual([150, 120]);
  // scrolling right after a redraw, before the frames that put the old position back, holds (GitHub, 2026-12-22)
  const quick = await page.evaluate(async () => { const old = document.querySelector('#tabledrawer .mapscroll'), w0 = old.querySelector('canvas').getBoundingClientRect().width; [...document.querySelectorAll('#tabledrawer button')].find(b => b.textContent === 'Zoom +').click(); let d = document.querySelector('#tabledrawer .mapscroll'); for (let i = 0; i < 20 && d === old; i++) { await null; d = document.querySelector('#tabledrawer .mapscroll'); }
    d.scrollLeft = 40; d.scrollTop = 30; const f = () => new Promise(r => requestAnimationFrame(r)); await f(); await f(); await f(); return [d.querySelector('canvas').getBoundingClientRect().width > w0, d.scrollLeft, d.scrollTop];   /* PD-460: one scroller for good; the redraw is seen by the zoom */ });
  expect(quick).toEqual([true, 40, 30]);
});

test('with a paint tool on, a two-finger drag pans the board and does not paint (run 10 P2)', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' });
  await page.setViewportSize({ width: 390, height: 780 });
  await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible();
  await page.evaluate(() => window.__pdTable.start('Dana'));
  await page.waitForFunction(() => window.__pdTable.view().ready);
  await createMap(page, '20');
  await page.waitForFunction(() => window.__pdTable.view().game.map);
  await expect(page.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', '');
  await openMore(page, 'tools'); for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom +' }).click(); await closeSheet(page);   // the map opens whole, with nothing to pan (PD-348.17)
  await ink(page, 's');
  const r = await page.evaluate(async () => {
    const cv = document.querySelector('#tabledrawer canvas[data-map]'), sc = cv.parentElement, b = cv.getBoundingClientRect();
    const ev = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 1 }));
    const before = sc.scrollLeft, x0 = b.left + 100, y0 = b.top + 100;
    ev('pointerdown', 1, x0, y0); ev('pointerdown', 2, x0 + 40, y0);
    ev('pointermove', 1, x0 - 60, y0); ev('pointermove', 2, x0 - 20, y0);
    ev('pointerup', 2, x0 - 20, y0); ev('pointerup', 1, x0 - 60, y0);
    await new Promise(f => setTimeout(f, 300));   // the board is redrawn when the fingers lift, and keeps its place
    return { before, after: document.querySelector('#tabledrawer .mapscroll').scrollLeft };
  });
  expect(r.after).toBeGreaterThan(r.before);
  const walls = await page.evaluate(async () => (await import('/src/map/mappane.js')).loadLocal(window.__pdTable).cells.filter(c => c === 's').length);
  expect(walls).toBe(0);
});

test('a button being pressed survives a redraw: the click still lands, and the redraw follows (found by table-attack-ui, 2026-12-22)', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await app.nav.toPlay(); await page.click('#partybtn'); await expect(page.locator('#tabledrawer')).toBeVisible(); await page.waitForFunction(() => !!window.__pdTable); await page.evaluate(() => window.__pdTable.start('Dana')); await page.waitForFunction(() => window.__pdTable.view().ready);
  const b = page.getByRole('button', { name: 'Build a map' }); await expect(async () => { await b.scrollIntoViewIfNeeded({ timeout: 1000 }); }).toPass({ timeout: 5000 }); await page.waitForTimeout(300); let r; await expect(async () => { r = await b.boundingBox(); expect(r).not.toBeNull(); }).toPass({ timeout: 5000 });
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.evaluate(() => { window.__pdTable.submit('g/mode', { pace: 'slow' }); window.__pdTable.emit('state'); }); await page.waitForTimeout(250); await page.mouse.up();
  await expect(editView(page)).toBeVisible({ timeout: 5000 }); await expect(page.locator('#tabledrawer canvas[data-map]')).toBeVisible();
});
