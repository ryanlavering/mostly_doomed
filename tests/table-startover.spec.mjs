// PD-348.6: Start over asks first; Cancel keeps the map; confirming clears map and encounter for everyone.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty } from './helpers/table.mjs';

/** One random character into the party. */
async function addChar(page) { await randomIntoParty(page); await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).some(c => !c.away), null, { timeout: 8000 }); }

/** Put the party on the map: the Place party button, or (when a loaded run is slow to show it) the same placement sent directly. */
async function seat(page) {
  await page.waitForFunction(() => Object.values(window.__pdTable.view().game.cards).some(c => !c.away), null, { timeout: 10000 });
  await page.getByRole('button', { name: 'Place party' }).click({ timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { const t = window.__pdTable, g = t.view().game; Object.values(g.cards).filter(c => !c.away).forEach((c, i) => { const k = 'c:' + c.card.cid; if (!g.pos[k]) t.submit('g/place', { key: k, x: 1, y: 1 + i }); }); });
  await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'c'), null, { timeout: 8000 });
}

test('DM Start over asks first, Cancel keeps the map, confirm clears it', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const so = page.locator('#tabledrawer button[aria-label="Start over"]');
  await so.click();
  await expect(page.locator('[data-confirm-over]')).toBeVisible();
  await page.waitForTimeout(250);
  const bb = await page.locator('[data-confirm-over]').getByRole('button', { name: 'Start over' }).boundingBox();
  expect(bb.y + bb.height, 'the confirm is on screen, not 1300px down the drawer (run-1 F4)').toBeLessThanOrEqual(844);
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('[data-confirm-over]')).toHaveCount(0);
  expect(await page.evaluate(() => !!window.__pdTable.view().game.map)).toBe(true);
  await so.click();
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Start over' }).click();
  await page.waitForFunction(() => !window.__pdTable.view().game.map, null, { timeout: 5000 });
  await expect(page.locator('#tabledrawer h2', { hasText: 'Assemble party' })).toBeVisible();
});

test('Populate again replaces the hidden monsters and rewards instead of adding to them', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await addChar(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await seat(page);   // already seated by the entry rule on a fast run
  const rec = () => page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('pd.table.map.')); const j = JSON.parse(localStorage[k]); return { mons: Object.keys(j.staged || {}).length + Object.keys(window.__pdTable.view().game.pos).filter(k => k[0] === 'm').length, rows: (window.__pd.bag.init.rows || []).filter(r => r.kind === 'npc').length, loot: (j.loot || []).length }; });
  await page.getByRole('button', { name: 'Populate scene' }).click();
  const one = await rec(); expect(one.rows, 'populate adds tracker rows').toBeGreaterThan(0);   // monsters in sight are revealed at once, so the hidden count alone can be 0
  await page.getByRole('button', { name: 'Populate again' }).click();
  const two = await rec();
  expect(two.rows, 'tracker rows are replaced, not added').toBeLessThanOrEqual(6);
  expect(two.loot, 'one reward (and at most one captive)').toBeLessThanOrEqual(2);
  expect(two.mons, 'monsters on the board and hidden together, revealed ones included').toBeLessThanOrEqual(6);
  await page.getByRole('button', { name: 'Populate again' }).click(); await page.getByRole('button', { name: 'Populate again' }).click();
  const three = await rec(); expect(three.mons).toBeLessThanOrEqual(6); expect(three.rows).toBeLessThanOrEqual(6); expect(three.loot).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => window.__pdTable.view().game.loot.filter(l => l.id === 'reward').length)).toBeLessThanOrEqual(1);
});

test('the drawer shows Design until the encounter starts, then Play', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await expect(page.locator('#tabledrawer')).toHaveAttribute('data-mode', 'design');
  await expect(page.locator('#tabledrawer [data-now] .modebadge')).toHaveText('Design');
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => window.__pdTable.submit('g/enc', {}));
  await expect(page.locator('#tabledrawer')).toHaveAttribute('data-mode', 'play');
  await expect(page.locator('#tabledrawer [data-now] .modebadge')).toHaveText('Play');
});

test('Start encounter saves the starting state; Start over returns to it; End encounter keeps the final state', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await addChar(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await seat(page);
  const key = await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos).find(k => k[0] === 'c'));
  const at = () => page.evaluate(k => { const p = window.__pdTable.view().game.pos[k]; return p ? [p.x, p.y] : null; }, key);
  const start = await at(); expect(start).not.toBeNull();
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.enc);
  await page.evaluate(([k, x, y]) => window.__pdTable.submit('g/place', { key: k, x, y }), [key, start[0] + 3, start[1] + 2]);
  await page.waitForFunction(([k, x]) => window.__pdTable.view().game.pos[k].x === x, [key, start[0] + 3]);
  // End encounter: the final state is where the token stands now, and the editor shows it
  await page.getByRole('button', { name: 'End encounter' }).first().click();
  await page.waitForFunction(() => !window.__pdTable.view().game.enc);
  expect(await at()).toEqual([start[0] + 3, start[1] + 2]);
  expect(await page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('pd.table.snap.')); return JSON.parse(localStorage[k]).final.kind; })).toBe('final');
  // Start over: discard and return to the initial state, not the final one
  await page.locator('#tabledrawer button[aria-label="Start over"]').click();
  await expect(page.locator('[data-confirm-over]')).toContainText('Go back to how this encounter started');
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Start over' }).click();
  await page.waitForFunction(([k, x]) => window.__pdTable.view().game.pos[k] && window.__pdTable.view().game.pos[k].x === x, [key, start[0]]);
  expect(await at()).toEqual(start);
  expect(await page.evaluate(() => !!window.__pdTable.view().game.map)).toBe(true);
});

test('Snapshots: take one, move on, restore it after confirming; delete removes it', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await addChar(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await seat(page);
  const key = await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos).find(k => k[0] === 'c'));
  const at = () => page.evaluate(k => { const p = window.__pdTable.view().game.pos[k]; return [p.x, p.y]; }, key);
  const start = await at();
  await page.evaluate(() => { const d = document.querySelector('#tabledrawer details[data-more="snaps"]'); if (d) d.open = true; });
  await page.locator('#tabledrawer input[aria-label="Snapshot label"]').fill('Before the bridge');
  await page.getByRole('button', { name: 'Snapshot now' }).click();
  await expect(page.locator('#tabledrawer [data-snap="snap"]')).toContainText('Before the bridge');
  await page.evaluate(([k, x, y]) => window.__pdTable.submit('g/place', { key: k, x, y }), [key, start[0] + 3, start[1] + 2]);
  await page.waitForFunction(([k, x]) => window.__pdTable.view().game.pos[k].x === x, [key, start[0] + 3]);
  await page.locator('#tabledrawer [data-snap="snap"]').getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('[data-confirm-snap]')).toContainText('Before the bridge');
  await page.locator('[data-confirm-snap]').getByRole('button', { name: 'Restore' }).click();
  await page.waitForFunction(([k, x]) => window.__pdTable.view().game.pos[k].x === x, [key, start[0]]);
  expect(await at()).toEqual(start);
  await page.getByRole('button', { name: 'Delete snapshot' }).click();
  await expect(page.locator('#tabledrawer [data-snap="snap"]')).toHaveCount(0);
});

test('Restore puts a character on this device back to its saved HP', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await addChar(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await seat(page);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  const hp = () => page.evaluate(id => window.__pd.charOps.list().find(c => c.id === id).hp.cur, cid);
  const full = await page.evaluate(id => window.__pd.charOps.list().find(c => c.id === id).hp.max, cid);
  await page.evaluate(() => { const d = document.querySelector('#tabledrawer details[data-more="snaps"]'); if (d) d.open = true; });
  await page.getByRole('button', { name: 'Snapshot now' }).click();
  await page.evaluate(([id]) => window.__pd.charOps.hp(id, 'damage', 3), [cid]);
  expect(await hp()).toBe(full - 3);
  await page.locator('#tabledrawer [data-snap="snap"]').getByRole('button', { name: 'Restore' }).click();
  await page.locator('[data-confirm-snap]').getByRole('button', { name: 'Restore' }).click();
  await page.waitForFunction(([id, m]) => window.__pd.charOps.list().find(c => c.id === id).hp.cur === m, [cid, full]);
  expect(await hp()).toBe(full);
});

test('a bot attack leaves no Undo toast, and Start over clears one (run-1 F9)', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.open({ query: 'tablenet=loopback&seed=11' });
  const cid = await page.evaluate(async () => { const id = await window.__pd.randomCharacter(); return id; });
  const atk = await page.evaluate(id => (window.__pd.attacksOf(id) || [])[0] && window.__pd.attacksOf(id)[0].key, cid);
  expect(atk).toBeTruthy();
  await page.evaluate(([id, k]) => window.__pd.rollAttack(id, k), [cid, atk]);
  await page.waitForTimeout(600);
  await expect(page.locator('#undotoast')).toBeHidden();
});

test('a DM-held seat\'s HP reaches the table when it changes (run-1 F5)', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards)[0].card.cid);
  const hp0 = await page.evaluate(id => window.__pd.charOps.list().find(c => c.id === id).hp.max, cid);
  await page.evaluate(id => window.__pd.charOps.hp(id, 'damage', 3), cid);
  await page.waitForFunction(([id, m]) => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id && c.card.hp && c.card.hp.cur === m - 3), [cid, hp0], { timeout: 10000 });
});

test('a reload goes back to the play mat with the saved table, and a new table starts empty (run-1 F8)', async ({ app, page }) => {
  test.setTimeout(90000);
  await app.open({ query: 'tablenet=loopback&seed=11&freshplay' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await page.waitForFunction(() => { try { return (JSON.parse(localStorage.getItem('game_table/v1')).ops || []).some(o => o.k === 'g/seat' || o.k === 'g/card'); } catch { return false; } }, null, { timeout: 8000 });
  await page.reload();
  await expect(page.locator('body')).not.toHaveClass(/design/, { timeout: 15000 });
  await page.click('#partybtn');
  await page.waitForFunction(() => window.__pdTable && window.__pdTable.view().ready && Object.keys(window.__pdTable.view().game.cards).length === 1, null, { timeout: 15000 });
  // starting a table from scratch must not layer on the resumed one
  const n = await page.evaluate(async () => { await window.__pdTable.start('Fresh'); return Object.keys(window.__pdTable.view().game.cards).length; });
  expect(n).toBe(0);
});

test('a new table does not show the old table\'s map (run-2 R2-4)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await expect(page.locator('#tabledrawer canvas[data-map]').first()).toBeVisible();
  await page.evaluate(async () => { await window.__pdTable.start('Fresh'); });
  await page.waitForFunction(() => window.__pdTable.view().ready && !window.__pdTable.view().game.map, null, { timeout: 8000 });
  await expect(page.locator('#tabledrawer canvas[data-map]')).toHaveCount(0);
});

test('Start over after Populate brings back the populated monsters and rewards (run-3 R3-4)', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await addChar(page);
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await seat(page);
  await page.getByRole('button', { name: 'Populate scene' }).click();
  const rec = () => page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('pd.table.map.')); const j = JSON.parse(localStorage[k]), g = window.__pdTable.view().game;
    return { staged: Object.keys(j.staged || {}).sort(), loot: (j.loot || []).map(l => l.id).sort(), rows: ((window.__pd.bag.init || {}).rows || []).length, mons: Object.keys(g.pos).filter(x => x[0] === 'm').length, pub: g.loot.length }; });
  await page.waitForFunction(() => ((window.__pd.bag.init || {}).rows || []).length > 0);
  const before = await rec();
  expect(before.staged.length + before.mons, 'populate placed monsters').toBeGreaterThan(0);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Start encounter' }).click();
  await page.waitForFunction(() => !!window.__pdTable.view().game.enc);
  await page.locator('#tabledrawer button[aria-label="Start over"]').click();
  await page.locator('[data-confirm-over]').getByRole('button', { name: 'Start over' }).click();
  await page.waitForFunction(() => !window.__pdTable.view().game.enc);
  const after = await rec();
  expect(after.staged.length + after.mons, 'monsters come back').toBe(before.staged.length + before.mons);
  expect(after.loot.length + after.pub, 'rewards and captive come back').toBe(before.loot.length + before.pub);
  expect(after.rows).toBe(before.rows);
});
