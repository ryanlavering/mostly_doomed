// PD-450: from "Just me" to free movement on a rolled scene: the card, a roll, a hand pick, Begin.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, closeSheet, openSheet } from './helpers/table.mjs';

test('roll the scene, change a row by hand, Begin: the party stands on the new map and play has started', async ({ app, page }) => {
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page);
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.locator('#tabledrawer [data-key="sceneroll"]').getByRole('button', { name: 'Open the table' }).click();   // PD-476: Just me opens on the scene screen
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'); await expect(card).toBeHidden(); await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await expect(card).toBeVisible(); await expect(card.locator('[data-begin]')).toBeDisabled();
  await card.locator('[data-rollall]').click(); await expect(card.locator('select').first()).not.toHaveValue('');
  for (const [id, n] of [['place', '8'], ['weather', '6'], ['time', '2'], ['trouble', '1']]) await card.locator(`[data-scenerow="${id}"] select`).selectOption(n);
  await expect(card.locator('.scenewords')).toContainText('A forest at noon, in fog.'); await expect(card.locator('.scenewords')).toContainText('25 ft');
  await expect(card.locator('[data-begin]')).toBeDisabled();   // nobody to play yet
  await card.getByRole('button', { name: 'Open the table' }).click();   // closing this screen before there is a map goes back to the start screen (PD-476)
  await randomIntoParty(page); await randomIntoParty(page); await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(2); await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400); await page.screenshot({ path: 'test-results/shots/scene-card.png' });
  expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(1);
  await card.locator('[data-begin]').click();
  await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.enc && Object.keys(g.pos).filter(k => k[0] === 'c').length; }), { timeout: 15000 }).toBe(2);
  const g = await page.evaluate(() => { const g = window.__pdTable.view().game; return { mood: g.map.mood, label: g.map.label, pub: JSON.stringify(g.map) }; });
  expect(g.mood).toEqual({ far: 5, time: 'noon', sky: 'fog', out: true }); expect(g.label).toBe('Forest, noon, fog'); expect(g.pub).not.toMatch(/ambush|seed|entries/i);
  await page.waitForTimeout(900); await page.screenshot({ path: 'test-results/shots/scene-board.png' }); await expect(page.locator('#tabledrawer canvas').first()).toBeInViewport({ ratio: .3 }); expect(errs).toEqual([]);
});

// Owner 2026-12-23: "Roll all again on scene doesn't change drop downs": the redraw put the old roll back over the new one.
test('Roll all again, and one row rolled again: every drop-down shows the roll that is stored', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page);
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.locator('#tabledrawer [data-key="sceneroll"]').getByRole('button', { name: 'Open the table' }).click();   // PD-476: Just me opens on the scene screen
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click();
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'); await expect(card).toBeVisible();
  const look = () => page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('md.table.scene.')); return { stored: k && localStorage.getItem(k), shown: Object.fromEntries([...document.querySelectorAll('#tabledrawer [data-scenerow]')].map(r => [r.dataset.scenerow, +r.querySelector('select').value])) }; });
  const agree = async () => { await expect(card.locator('[data-rollall]')).toHaveText('Roll all again', { timeout: 15000 }); const { stored, shown } = await look(), rolls = JSON.parse(stored); for (const [id, n] of Object.entries(shown)) expect(n, `${id} in ${stored}`).toBe(+rolls[id]); return JSON.stringify(shown); };
  await card.locator('[data-rollall]').click(); await expect(card.locator('select').first()).not.toHaveValue(''); await agree();
  const seen = new Set(); for (let i = 0; i < 5; i++) { await card.locator('[data-rollall]').click(); await page.waitForTimeout(150); seen.add(await agree()); }
  expect(seen.size).toBeGreaterThan(1);
  const one = new Set(), row = card.locator('[data-scenerow="place"]'); for (let i = 0; i < 6; i++) { await row.locator('button').first().click(); await page.waitForTimeout(150); await agree(); one.add(await row.locator('select').inputValue()); }
  expect(one.size).toBeGreaterThan(1);
});

// Owner 2026-12-23: "Dropdown like bot speed reset when bots move": the redraw replaced the drop-down and shut its list.
test('an open drop-down stays while the table moves on, and the choice counts', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await openTable(page); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.locator('#tabledrawer [data-key="sceneroll"]').getByRole('button', { name: 'Open the table' }).click();   // PD-476: Just me opens on the scene screen
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click();
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'), sel = card.locator('[data-scenerow="weather"] select'); await expect(card).toBeVisible();
  const press = () => page.evaluate(() => { const e = window.__sel = document.querySelector('#tabledrawer [data-key="sceneroll"] [data-scenerow="weather"] select'); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }), same = () => page.evaluate(() => window.__sel.isConnected), news = i => page.evaluate(i => window.__pdTable.submit('g/mode', { pace: i % 2 ? 'fast' : 'slow' }), i);
  /* found and pressed in one go: a redraw between the two would leave the test pressing a list that is gone */
  await press(); for (let i = 0; i < 6; i++) { await news(i); await page.waitForTimeout(120); expect(await same()).toBe(true); }
  await sel.selectOption('6'); await expect.poll(same).toBe(false); await expect(sel).toHaveValue('6');   // chosen: the panel catches up, the choice stands
  await press(); await news(0); await page.waitForTimeout(400); expect(await same()).toBe(true);
  await page.locator('#tabledrawer .hsheet h2').first().dispatchEvent('pointerdown'); await expect.poll(same).toBe(false); await expect(sel).toHaveValue('6');   // a press elsewhere lets go
});

// The point of it (owner): watch the party fight. Nobody taps anything between Begin and the end.
for (const [name, r] of Object.entries({ 'guards in a warehouse': { place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 }, 'a captive in a foggy forest at night': { place: 8, layout: 1, time: 5, weather: 6, trouble: 4, prize: 2 } }))
  test(`watching: ${name} plays itself to an end`, async ({ app, page }) => {
    test.setTimeout(150000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await app.open({ query: 'tablenet=loopback' }); await openTable(page); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.locator('#tabledrawer [data-key="sceneroll"]').getByRole('button', { name: 'Open the table' }).click();   // PD-476: Just me opens on the scene screen
    const card = page.locator('#tabledrawer [data-key="sceneroll"]');
    for (let i = 0; i < 4; i++) { await randomIntoParty(page); await expect.poll(() => page.evaluate(() => Object.keys(window.__pdTable.view().game.cards).length)).toBe(i + 1); }
    await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'fast' }));
    await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); await expect(card).toBeVisible();
    for (const [id, n] of Object.entries(r)) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
    await card.locator('select[aria-label="Who decides"]').selectOption('auto');   // PD-466: nobody taps anything
    await card.locator('[data-begin]').click();
    let last = '', still = Date.now(), fought = false;
    const end = await (async () => { for (;;) {
      const s = await page.evaluate(() => { const g = window.__pdTable.view().game, e = g.enc, m = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /map/.test(k) && /enc/.test(localStorage.getItem(k) || '')) || '') || '{}'); return { n: window.__pdTable.ops.size, phase: e && e.phase, round: e && e.round, defeat: !!(e && e.defeat), left: Object.keys(m.staged || {}).filter(k => k[0] === 'm').length, award: !!g.award, strip: (document.querySelector('#tabledrawer .now, #tabledrawer [data-now]') || document.querySelector('#tabledrawer')).innerText.slice(0, 200), log: (g.elog || []).slice(-4) }; });
      if (s.phase === 'combat') fought = true; const sig = s.n + '|' + s.phase; if (sig !== last) { last = sig; still = Date.now(); }
      if (s.defeat) return 'defeat'; if (r.place === 1 && s.round >= 2) return 'fighting'; if (fought && s.phase !== 'combat' && s.phase !== 'rolling' && !s.left) return 'won';
      if (Date.now() - still > 20000) return 'stuck: ' + JSON.stringify(s); await page.waitForTimeout(400); } })();
    console.log(name, '->', end); expect(end).toMatch(/^(won|defeat|fighting)$/);
    if (end === 'fighting') {   // take over with one tap, and give back
      const b = page.locator('#tabledrawer [data-takeover]').first(), key = await b.getAttribute('data-takeover'), bot = () => page.evaluate(k => Object.values(window.__pdTable.view().game.cards).find(c => 'c:' + c.card.cid === k).bot === true, key);
      await openSheet(page, 'turns'); await expect(b).toHaveText('Take over'); await b.click(); await expect.poll(bot).toBe(false); const back = page.locator(`#tabledrawer [data-takeover="${key}"]`); await expect(back).toHaveText('Give back'); await back.click(); await expect.poll(bot).toBe(true); await closeSheet(page);
      // the fight ends: XP by itself, then the next adventure from the same drawer, on a new map
      // every monster that shows up flees at once; the card waits until none is left, hidden ones included
      await expect.poll(() => page.evaluate(() => { const t = window.__pdTable, g = t.view().game, e = g.enc; if (e.phase === 'combat') for (const k of e.order.filter(k => k[0] === 'm' && !e.down[k])) t.submit('g/down', { key: k, fled: true }); const m = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /map/.test(k) && /enc/.test(localStorage.getItem(k) || '')) || '') || '{}'); return e.phase !== 'combat' && !Object.keys(m.staged || {}).some(k => k[0] === 'm') && !g.award; }), { timeout: 60000 }).toBe(true);
      const next = page.locator('#tabledrawer [data-key="sceneroll"]'); await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !g.award && window.__pd.charOps.list().some(c => c.xp > 0); }), { timeout: 15000 }).toBe(true);
      await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Wrap up', exact: true }).click(); await page.locator('#tabledrawer [data-sheet="wrap"]').getByRole('button', { name: 'Next adventure' }).click(); await next.locator('[data-scenerow="place"] select').selectOption('3'); await next.locator('[data-begin]').click();
      await expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return g.enc && g.map.label.startsWith('Street market') && Object.keys(g.pos).some(k => k[0] === 'c'); }), { timeout: 15000 }).toBe(true);
    }
    expect(errs).toEqual([]);
  });
