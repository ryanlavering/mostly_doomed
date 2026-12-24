// PD-460: the phone's home screen (docs/design/table-panel-mobile.md, sections 1, 3, 4, 8 and 9): one screen that does not scroll, the map, log and party never move, sheets and Back.
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, until, createMap, openSheet, closeSheet, sheetBody, on, justMe } from './helpers/table.mjs';
import { DEPTH } from '../src/table/sheets.js';
import { MAX_BUTTONS, MAX_MENU } from '../src/table/home.js';

test('@quick the limits of section 8', () => { expect([MAX_BUTTONS, MAX_MENU, DEPTH]).toEqual([4, 8, 2]); });

const places = p => p.evaluate(() => Object.fromEntries(['.htop', '.hmap', '.hmid', '.hrowslot'].map(s => { const r = document.querySelector('#tabledrawer ' + s).getBoundingClientRect(); return [s, [r.left, r.top, r.width, r.height].map(Math.round)]; })));
/** Nothing on the home screen scrolls or runs off; what can be touched is 40 px or more. */
async function fits(p, state, size) {
  const r = await p.evaluate(() => {
    const d = document.querySelector('#tabledrawer'), h = d.querySelector('.home'), box = d.getBoundingClientRect(), over = [d, h, document.documentElement].map(e => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]);
    const small = [], out = [];
    for (const e of h.querySelectorAll('.htop button, .abtns button, .ascroll button, .ascroll select, .hrowslot button, [data-log] button, .hsheet .shead button, .menulist button')) {
      const q = e.getBoundingClientRect(); if (!q.width) continue;
      if (q.width < 39.5 || q.height < 39.5) small.push(`${e.className} ${e.textContent.slice(0, 30)} ${Math.round(q.width)}x${Math.round(q.height)}`);
      if (q.left < box.left - 1 || q.right > box.right + 1) out.push(e.textContent.slice(0, 30));
    }
    return { over, small, out, buttons: h.querySelectorAll('.abtns button').length };
  });
  for (const [x, y] of r.over) { expect(x, state + ' scrolls sideways').toBeLessThanOrEqual(1); expect(y, state + ' scrolls').toBeLessThanOrEqual(1); }
  expect(r.small, state + ' small targets').toEqual([]); expect(r.out, state + ' off the panel').toEqual([]); expect(r.buttons, state).toBeLessThanOrEqual(MAX_BUTTONS);
  await p.screenshot({ path: `test-results/shots/pd460-${state}-${size}.png` });
}
const settled = p => p.waitForFunction(() => { const c = document.querySelector('#tabledrawer canvas[data-map]'); return c && !c.hasAttribute('data-fitting'); }, null, { timeout: 8000 });

for (const [w, h] of [[390, 700], [320, 640], [1280, 800]]) {
  const size = `${w}x${h}`;
  test(`${size}: nothing scrolls; map, log and party stay put in free movement, watching, my turn and a DM question`, async ({ app, page, context }) => {
    test.setTimeout(120000); const errors = []; await page.setViewportSize({ width: w, height: h });
    const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: w, height: h }); b.on('pageerror', e => errors.push(e.message));
    const cid = await b.evaluate(() => { const id = localStorage.getItem('md.table.cid'); window.__pd.charOps.addItem(id, { name: 'Mace', type: 'melee', equipped: true }); return id; });
    await fits(page, 'dm-setup', size); await fits(b, 'player-setup', size);
    await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
    await page.evaluate(id => { const t = window.__pdTable; localStorage.setItem('md.table.allow', JSON.stringify({ rules: { attack: { free: 'count', fight: 'wait' } } })); localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.emit('state'); }, cid);
    await until(b, id => !!window.__pdTable.view().game.pos['c:' + id], cid); await settled(b); await settled(page);
    const at = { dm: await places(page), player: await places(b) };
    const same = async (p, who, state) => { await settled(p); expect(await places(p), `${who} ${state}`).toEqual(at[who]); await fits(p, state, size); };
    await same(page, 'dm', 'dm-scene'); await same(b, 'player', 'player-scene');
    await b.evaluate(() => { const c = document.querySelector('#tabledrawer canvas[data-map]'); c.__mine = 1; });

    await page.evaluate(() => window.__pdTable.submit('g/enc', {})); await until(b, () => !!window.__pdTable.view().game.enc);
    await same(b, 'player', 'free'); await same(page, 'dm', 'dm-free');
    await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); if (t.view().game.enc.phase !== 'combat') { t.submit('g/encend', {}); t.submit('g/enc', {}); } });
    await until(b, () => window.__pdTable.view().game.enc?.phase === 'combat');
    const turn = mine => page.waitForFunction(([k, m]) => { const t = window.__pdTable, e = t.view().game.enc; if (!e || e.phase !== 'combat' || !t.view().game.allow) return false; if ((e.order[e.turn] === k) === m) return true; t.submit('g/endturn', {}); return false; }, ['c:' + cid, mine], { timeout: 15000, polling: 500 });
    await turn(false); await expect(b.locator('#tabledrawer .hturn b')).not.toHaveText('Your turn'); await same(b, 'player', 'watching');
    await turn(true); await expect(b.locator('#tabledrawer .hturn b')).toHaveText('Your turn'); await same(b, 'player', 'myturn');
    /* PD-461/462: aiming changes the buttons, never the places */
    const aim = async (x, y) => { const cv = b.locator('#tabledrawer canvas[data-map]'); await cv.click(await on(cv, { x: x * 40 + 20, y: y * 40 + 20 })); };
    await aim(2, 1); await same(b, 'player', 'aim-foe'); await aim(1, 3); await expect(b.locator('#tabledrawer .abtns').getByRole('button', { name: /^Go / })).toBeVisible(); await same(b, 'player', 'aim-square');
    await b.locator('#tabledrawer .abtns').getByRole('button', { name: 'Cancel' }).click(); await same(b, 'player', 'aim-gone');
    await turn(false); await aim(2, 1); await expect(b.locator('#tabledrawer .abtns button')).toHaveText(['Close']); await same(b, 'player', 'watching-look'); await b.locator('#tabledrawer .abtns button').click(); await turn(true);
    await b.locator('#tabledrawer [data-now]').getByRole('button', { name: /^Attack( |$)/ }).click();
    const card = page.locator('#tabledrawer [data-allow]'); await expect(card).toBeInViewport(); await same(page, 'dm', 'dm-question'); await same(b, 'player', 'asking');
    await openSheet(page, 'people'); await expect(page.locator('#tabledrawer .swaits')).toContainText('Play waits'); await page.locator('#tabledrawer .swaits').getByRole('button', { name: 'Show' }).click(); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden();
    await page.locator('#tabledrawer [data-folded]').click(); await closeSheet(page);   // PD-467: Show folds the sheet; here it is closed again, so that the parts are measured without its bar
    await card.getByRole('button', { name: 'Allow' }).click(); await expect(card).toHaveCount(0); await same(page, 'dm', 'dm-after');
    expect(await b.evaluate(() => document.querySelector('#tabledrawer canvas[data-map]').__mine)).toBe(1);   // one canvas through all of it
    expect(errors).toEqual([]);
  });

  test(`${size}: sheets, ‹, ✕, the map, Esc, swipe down and the browser's Back`, async ({ app, page }) => {
    test.setTimeout(90000); await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' });
    await openTable(page); await justMe(page);
    await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await createMap(page);
    const box = page.locator('#tabledrawer .hsheet'), title = box.locator('.shead h2'), url = page.url(), stateNow = () => page.evaluate(() => [history.length, !!history.state?.pdSheet]);
    await openSheet(page, 'menu'); expect(await sheetBody(page, 'menu').locator('.mi').count()).toBeLessThanOrEqual(MAX_MENU); await fits(page, 'menu', size);
    const [len, marked] = await stateNow(); expect(marked).toBe(true);
    await openSheet(page, 'party'); await expect(title).toHaveText('Party'); expect(await stateNow()).toEqual([len, true]); await fits(page, 'party-sheet', size);
    await box.locator('.sx').click(); await expect(title).toHaveText('Menu'); await expect(box.locator('.sback')).toBeHidden();   // the party is a full screen: its one button goes back
    await openSheet(page, 'party'); await page.goBack(); await expect(title).toHaveText('Menu'); await page.goBack(); await expect(box).toBeHidden(); expect((await stateNow())[1]).toBe(false); expect(page.url()).toBe(url);
    for (const id of ['log', 'shown', 'snaps', 'ask', 'people', 'settings']) { await openSheet(page, id); await expect(box).toBeVisible(); await fits(page, 'sheet-' + id, size); await closeSheet(page); }
    await expect.poll(async () => (await stateNow())[1]).toBe(false); expect((await stateNow())[0]).toBeLessThanOrEqual(len);   // one entry, used again and again
    await openSheet(page, 'menu'); await page.keyboard.press('Escape'); await expect(box).toBeHidden();
    await openSheet(page, 'menu'); await page.locator('#tabledrawer .hveil').click({ position: { x: 20, y: 20 } }); await expect(box).toBeHidden();
    await openSheet(page, 'menu'); { const r = await box.locator('.shead').boundingBox(); await page.mouse.move(r.x + 30, r.y + 10); await page.mouse.down(); await page.mouse.move(r.x + 30, r.y + 90, { steps: 4 }); await page.mouse.up(); } await expect(box).toBeHidden();
    expect(await page.evaluate(async () => { const s = await import('/src/table/sheets.js'); s.openSheet('menu'); s.pushSheet('party'); s.pushSheet('ask'); const d = s.sheetDepth(); s.homeSheets(); return d; })).toBe(DEPTH);
    await expect.poll(async () => (await stateNow())[1]).toBe(false); expect(page.url()).toBe(url);
  });
}

test('a panel 760 px wide or more puts the map left and a column on the right', async ({ app, page }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 1280, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await createMap(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--tablew', '900px')); await settled(page);
  const r = await places(page), log = await page.evaluate(() => { const l = document.querySelector('#tabledrawer .hlog').getBoundingClientRect(); return [Math.round(l.left), Math.round(l.width)]; });
  expect(log[1]).toBeGreaterThanOrEqual(348); expect(log[0]).toBeGreaterThanOrEqual(r['.hmap'][0] + r['.hmap'][2] - 1); expect(r['.hmap'][2]).toBeGreaterThan(500);   // the game's wide layout: the log in the column beside the map
  await fits(page, 'wide', '1280x800'); await openSheet(page, 'party'); await fits(page, 'wide-party', '1280x800');
});

test('the menu has a way back to the start screen, and Continue brings the game back; a cancelled swipe closes nothing', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page);
  await justMe(page); await expect(page.locator('#tabledrawer [data-home]')).toBeVisible();
  await page.locator('[data-menubtn]').click(); const box = page.locator('#tabledrawer .hsheet'); await expect(box).toBeVisible();
  await box.locator('.shead').evaluate(h => { const f = (type, y) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: 60, clientY: y })); f('pointerdown', 100); f('pointercancel', 120); f('pointerup', 260); }); await expect(box).toBeVisible();
  const way = page.getByRole('button', { name: '‹ Start screen' }); await expect.poll(async () => (await way.boundingBox())?.height || 0).toBeGreaterThanOrEqual(40); await way.click(); await expect(page.locator('#tabledrawer .startscreen')).toBeVisible();
  await page.locator('#tabledrawer [data-start="Continue"]').click(); await expect(page.locator('#tabledrawer [data-home]')).toBeVisible();
  await expect(box.locator('.pscreen')).toBeVisible(); await closeSheet(page); await expect(box).toBeHidden();   // no map yet: Continue lands on the party
});
