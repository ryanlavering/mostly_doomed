// MD-128: "Get doomed already!": one tap rolls a whole game onto a card; Play or ten seconds starts just that game, Pause holds, Reroll rolls all of it again, Back leaves nothing behind.
import { test, expect } from './helpers/app.mjs';
import { rollOffer, cleanOffer, ODDS } from '../src/game/doom.js';
import { TOUGH } from '../src/map/scene.js';
import { SHEETS } from '../src/characters.js';

const seeded = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
test('@quick MD-128: an offer is four heroes of the rules with names of their own, a rolled place and a danger; every danger comes up', () => {
  const seen = new Set();
  for (const rules of ['5e', 'pf2']) for (let i = 1; i <= 40; i++) {
    const o = rollOffer({ rules, avoid: ['Hamza'], rng: seeded(i * 7919) }); seen.add(o.danger); expect(cleanOffer(JSON.parse(JSON.stringify(o)))).toEqual(JSON.parse(JSON.stringify(o)));
    expect(new Set(o.heroes.map(h => h.patch.name)).size).toBe(4); for (const h of o.heroes) { expect(Object.keys(SHEETS[rules].classes)).toContain(h.patch.class); expect(h.patch.hp.max).toBeGreaterThan(0); }
  }
  expect([...seen].sort()).toEqual(Object.keys(TOUGH).sort()); expect(Object.keys(ODDS)).toEqual(Object.keys(TOUGH));
  for (const bad of [null, {}, { rules: '5e', danger: 'x' }, { ...rollOffer({ rules: '5e', rng: seeded(1) }), heroes: [] }]) expect(cleanOffer(bad)).toBeNull();
});

const start = p => p.locator('.startscreen'), card = p => p.locator('.gflow .doom'), tap = p => start(p).getByRole('button', { name: /Get doomed already!/ }), names = p => card(p).locator('.dhero b').allTextContents(), at = (p, k) => card(p).locator(`[data-doom="${k}"]`);
const bag = p => p.evaluate(() => [window.__pd.bag.characters.length, !!window.__pdTable.active]), left = async p => +(await card(p).locator('.dcount').textContent() || 0);
const game = p => p.evaluate(() => { const v = window.__pdTable.active && window.__pdTable.view(); return v && v.ready && v.game.map && v.game.enc ? { names: Object.values(v.game.cards).map(c => c.card.name), label: v.game.map.label, bots: Object.values(v.game.cards).every(c => c.bot) } : null; });
const fits = async (p, sel) => expect(await p.evaluate(sel => { const out = []; for (const n of document.querySelectorAll('.gflow, .startscreen')) if (n.scrollWidth > n.clientWidth + 1) out.push('sideways'); for (const r of document.querySelectorAll(sel)) for (const n of r.querySelectorAll('*')) { if (!n.getClientRects().length || n.closest('svg')) continue; const b = n.getBoundingClientRect(); if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14) out.push('small ' + n.textContent); if (n.matches('button') && (b.height < 44 || b.width < 44 || b.right > innerWidth + 1)) out.push('target ' + n.textContent); if (n.matches('.dfoot') && b.bottom > innerHeight + 1) out.push('foot off'); } return out; }, sel)).toEqual([]);

test('MD-128: Pause holds, Reroll rolls everything and counts from ten again, Back leaves nothing; Play starts what the card showed', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback' }); const none = await bag(page);
  for (const [w, h] of [[320, 640], [390, 780], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await fits(page, '.startscreen'); await tap(page).click(); await at(page, 'pause').click(); await fits(page, '.gflow'); await page.screenshot({ path: `test-results/shots/doom-${w}.png` }); await page.locator('.gfhead').getByRole('button', { name: '‹ Back' }).click(); await expect(card(page)).toHaveCount(0); await expect(tap(page)).toBeVisible(); }
  await page.setViewportSize({ width: 390, height: 780 }); await expect(tap(page)).toHaveClass(/gold/); await tap(page).click(); expect(await left(page)).toBe(10); await expect.poll(() => left(page)).toBeLessThan(9);
  await at(page, 'pause').click(); await expect(at(page, 'pause')).toHaveText('Go on'); const was = await names(page), art = await card(page).locator('.dart').innerHTML(); await page.waitForTimeout(1500); await expect(card(page).locator('.dcount')).toHaveText('');
  await at(page, 'reroll').click(); expect(await left(page)).toBe(10); const now = await names(page); expect(now.some(n => was.includes(n))).toBe(false); expect(await card(page).locator('.dart').innerHTML()).not.toBe(art); expect(await bag(page)).toEqual(none);
  const label = await card(page).locator('h1').textContent(), danger = await card(page).locator('.ddanger').getAttribute('data-danger'); await at(page, 'play').click(); await expect.poll(() => game(page), { timeout: 15000 }).toBeTruthy();
  const g = await game(page); expect(g.names.sort()).toEqual([...now].sort()); expect(g.label).toBe(label); expect(g.bots).toBe(true); expect(await page.evaluate(() => localStorage.getItem('md.table.tough'))).toBe(danger); await expect(start(page)).toBeHidden(); expect((await bag(page))[0]).toBe(none[0] + 4);
});
test('MD-128: left alone it begins after ten seconds; the next one keeps the running game in Saved games, and starts what it showed', async ({ app, page }) => {
  test.setTimeout(120000); await app.open({ query: 'tablenet=loopback' }); await tap(page).click(); const first = await names(page), t = Date.now();
  await expect.poll(() => game(page), { timeout: 25000 }).toBeTruthy(); expect(Date.now() - t).toBeGreaterThan(8000); expect((await game(page)).names.sort()).toEqual([...first].sort());
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await page.reload(); await app.ready(); if (!await start(page).isVisible()) { await page.locator('#tabledrawer [aria-label="Menu"]').first().click(); await page.getByRole('button', { name: /Start screen/ }).first().click(); }
  await expect(start(page).locator('[data-start="Continue"]')).toBeVisible(); await expect(tap(page)).not.toHaveClass(/gold/); await tap(page).click(); await expect(card(page).locator('.dnote')).toContainText('goes to Saved games'); const second = await names(page);
  await at(page, 'play').click(); await expect.poll(async () => { try { const g = await game(page); return g && g.names.sort().join(); } catch { return ''; } }, { timeout: 30000 }).toBe([...second].sort().join());
  expect(await page.evaluate(() => import('/src/game/saves.js').then(m => m.all()).then(l => l.map(r => r.party.sort().join())))).toEqual([[...first].sort().join()]);
});
test('MD-134: after a game with other rules the button still rolls a D&D game', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await page.evaluate(() => import('/src/game/roster.js').then(m => { const k = 'md.party.last', l = m.lastGame(); localStorage.setItem(k, JSON.stringify({ ...l, rules: 'pf2', party: [] })); })); expect(await page.evaluate(() => import('/src/game/roster.js').then(m => m.lastGame().rules))).toBe('pf2');
  await tap(page).click(); await at(page, 'play').click(); await expect.poll(() => game(page), { timeout: 25000 }).toBeTruthy();
  expect(await page.evaluate(() => [window.__pdTable.view().game.rules || '5e', ...new Set(window.__pd.bag.characters.map(c => c.system || '5e'))])).toEqual(['5e', '5e']);
});
