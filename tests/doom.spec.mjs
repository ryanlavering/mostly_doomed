// MD-128: "Get doomed already!": one tap rolls a whole game onto a card; Play or ten seconds starts just that game, Pause holds, Reroll rolls all of it again, Back leaves nothing behind.
import { test, expect } from './helpers/app.mjs';
import { rollOffer, swapHero, ownHero, cleanOffer, ODDS } from '../src/game/doom.js';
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
test('@quick MD-135: Reroll keeps what was chosen; another hero fills the gap; rolled heroes come at the level of the player\'s own', () => {
  for (const rules of ['5e', 'pf2']) for (let i = 1; i <= 15; i++) {
    const rng = seeded(i * 104729), a = rollOffer({ rules, rng }), b = rollOffer({ rules, rng, was: a, keep: { danger: true, rolls: ['place', 'time'], heroes: [1, 3] } });
    expect([b.danger, b.rolls.place, b.rolls.time, b.heroes[1].patch, b.heroes[3].patch]).toEqual([a.danger, a.rolls.place, a.rolls.time, a.heroes[1].patch, a.heroes[3].patch]); expect(b.rolls.seed).not.toBe(a.rolls.seed); expect(b.heroes[0].patch.name).not.toBe(a.heroes[0].patch.name);
    const wiz = swapHero(b, 0, { cls: 'Wizard', rng }); expect(wiz.heroes[0].patch.class).toBe('Wizard'); expect(wiz.heroes.slice(1).map(h => h.patch)).toEqual(b.heroes.slice(1).map(h => h.patch));
    const mine = swapHero(wiz, 2, { own: ownHero({ id: 'c9', name: 'Oda', class: 'Rogue', species: 'Elf', level: 3 }) }); expect(mine.heroes[2]).toEqual({ own: 'c9', name: 'Oda', species: 'Elf', class: 'Rogue', level: 3 });
    for (const n of [0, 1, 3]) { expect(mine.heroes[n].patch.level).toBe(3); for (const k of ['name', 'species', 'class', 'stats']) expect(mine.heroes[n].patch[k]).toEqual(wiz.heroes[n].patch[k]); expect(mine.heroes[n].patch.hp.max).toBeGreaterThan(wiz.heroes[n].patch.hp.max); }
    expect(swapHero(mine, 2, { rng }).heroes.map(h => h.patch.level)).toEqual([1, 1, 1, 1]); expect(cleanOffer(JSON.parse(JSON.stringify(mine)))).toBeTruthy();
  }
});
const row = (p, id) => card(p).locator(`[data-row="${id}"]`), hero = (p, i) => card(p).locator(`[data-hero="${i}"]`), back = p => p.locator('.gfhead').getByRole('button', { name: '‹ Back' });
test('MD-135: the place, the danger and the heroes can be changed; the clock stands still, Reroll keeps them, and Play starts just that', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback' });
  const own = await page.evaluate(async () => { const id = await window.__pd.randomCharacter({ class: 'Wizard', level: 3 }), c = window.__pd.bag.characters.find(x => x.id === id); window.__pd.charOps.hp(id, 'damage', 4); window.__pd.save(); return { id, name: c.name }; }), none = await bag(page);
  for (const [w, h] of [[320, 640], [390, 780], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await tap(page).click(); await at(page, 'place').click(); await fits(page, '.gflow'); await page.screenshot({ path: `test-results/shots/doom-place-${w}.png` }); await back(page).click(); await hero(page, 0).click(); await fits(page, '.gflow'); await page.screenshot({ path: `test-results/shots/doom-hero-${w}.png` }); await back(page).click(); await expect(at(page, 'play')).toBeVisible(); await back(page).click(); await expect(card(page)).toHaveCount(0); }
  await page.setViewportSize({ width: 390, height: 780 }); await tap(page).click(); await at(page, 'danger').click(); await expect(row(page, 'danger')).toBeFocused();
  await row(page, 'danger').selectOption({ label: 'Deadly' }); await row(page, 'place').selectOption({ label: 'Crypt' }); await row(page, 'time').selectOption({ label: 'Night' }); await expect(card(page).locator('h1')).toHaveText(/^Crypt, night/); await page.keyboard.press('Escape');
  await expect(card(page).locator('.ddanger')).toHaveAttribute('data-danger', 'deadly'); await expect(at(page, 'pause')).toHaveText('Go on');
  await hero(page, 1).click(); const was = await card(page).locator('h2').first().textContent(); await at(page, 'another').click(); await expect(card(page).locator('h2').first()).not.toHaveText(was); await row(page, 'class').selectOption('Cleric'); const cleric = await card(page).locator('h2').first().textContent(); await at(page, 'done').click();
  await hero(page, 0).click(); await card(page).locator(`[data-own="${own.id}"]`).click(); await expect(hero(page, 0)).toContainText(own.name); await expect(hero(page, 1)).toContainText('Cleric, level 3');
  await page.screenshot({ path: 'test-results/shots/doom-kept.png' }); await expect(card(page).locator('.dtip')).toHaveText(`Reroll keeps: Deadly, Crypt, Night, ${own.name}, ${cleric}.`); await fits(page, '.gflow');
  const before = await names(page); await at(page, 'reroll').click(); const now = await names(page); expect(now.slice(0, 2)).toEqual([own.name, cleric]); expect(now.slice(2).some(n => before.includes(n))).toBe(false); await expect(card(page).locator('h1')).toHaveText(/^Crypt, night/); await expect(card(page).locator('.ddanger')).toHaveAttribute('data-danger', 'deadly');
  await page.waitForTimeout(1200); await expect(card(page).locator('.dcount')).toHaveText(''); expect(await bag(page)).toEqual(none);
  const label = await card(page).locator('h1').textContent(); await at(page, 'play').click(); await expect.poll(() => game(page), { timeout: 15000 }).toBeTruthy(); const g = await game(page); expect(g.names.sort()).toEqual([...now].sort()); expect(g.label).toBe(label);
  expect(await page.evaluate(id => { const c = window.__pd.bag.characters.find(x => x.id === id); return [localStorage.getItem('md.table.tough'), !!c.temporary, c.hp.max - (c.hp.cur ?? c.hp.max), window.__pd.bag.characters.length]; }, own.id)).toEqual(['deadly', false, 0, none[0] + 3]);
});
test('MD-135: other rules roll other heroes, and the game is played by them; a row given back to the dice is rolled again', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await tap(page).click(); const was = await names(page); await at(page, 'place').click();
  await row(page, 'size').selectOption({ label: 'Tiny' }); await row(page, 'size').selectOption({ label: 'Roll it' }); await expect(row(page, 'size').locator('option:checked')).toHaveText(/, rolled$/);
  await row(page, 'rules').selectOption('pf2'); await at(page, 'done').click(); const now = await names(page); expect(now.some(n => was.includes(n))).toBe(false); await expect(card(page).locator('.dtip')).toHaveText(/^Reroll keeps: Second edition/);
  await at(page, 'reroll').click(); await at(page, 'play').click(); await expect.poll(() => game(page), { timeout: 25000 }).toBeTruthy(); expect(await page.evaluate(() => [window.__pdTable.view().game.rules, ...new Set(window.__pd.bag.characters.map(c => c.system))])).toEqual(['pf2', 'pf2']);
});

/* MD-228 (owner, 2026-12-30): "it would be nice if the party started out in a "safe" map like a tavern or a street market with no monsters. They should get one story clue in the first map (if they find it) to give them some type of "impetus" for setting out." */
test('@quick MD-228: a game starts in a tavern or on a market where nobody wants a fight, unless the player chose otherwise', async () => {
  const { opening, rollAll, entryFor, tableOf } = await import('../src/map/scenetables.js'), id = (t, r) => entryFor(t, r).id, no = (t, x) => tableOf(t).list.findIndex(e => e.id === x) + 1, seen = new Set();
  for (let i = 1; i <= 60; i++) { const o = rollOffer({ rules: '5e', rng: seeded(i * 31) }); seen.add(id('place', o.rolls)); expect(id('trouble', o.rolls)).toBe('welcome');
    const rng = seeded(i), r = rollAll(rng), crypt = opening({ ...r, place: no('place', 'crypt'), trouble: no('trouble', 'welcome') }, ['place'], rng); expect(id('place', crypt)).toBe('crypt'); expect(id('trouble', crypt)).not.toBe('welcome');
    expect(id('trouble', opening({ ...r, place: no('place', 'tavern') }, ['place'], rng))).toBe('welcome'); const nest = { ...r, trouble: no('trouble', 'nest') }; expect(opening(nest, ['trouble'], rng)).toEqual(nest); }
  expect([...seen].sort()).toEqual(['street-market', 'tavern']);
});
test('MD-228: the first map has no monsters and the first clue of a story, and the party goes on from there by itself', async ({ app, page }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback' }); await tap(page).click(); await expect(card(page).locator('h1')).toHaveText(/^(Tavern|Street market)/); await at(page, 'play').click(); await expect.poll(() => game(page), { timeout: 15000 }).toBeTruthy();
  const here = () => page.evaluate(async () => { const t = window.__pdTable, g = t.view().game, m = (await import('/src/map/mappane.js')).loadLocal(t); return { label: g.map && g.map.label, foes: [...Object.keys(g.pos), ...Object.keys(m.staged || {})].filter(k => k[0] === 'm').length, clue: (m.feats || []).filter(f => f.id === 'f0').length, notes: (((g.story || {}).list || [])[0] || { notes: [] }).notes.length, fights: g.combats | 0 }; });
  await expect.poll(async () => (await here()).clue, { timeout: 15000 }).toBe(1); const first = await here(); expect(first.foes).toBe(0); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-390.png` });
  await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'ludicrous' })); let last = first; await expect.poll(async () => { const h = await here(); if (h.label === first.label) last = h; return !!h.label && h.label !== first.label; }, { timeout: 110000, intervals: [300] }).toBe(true);
  expect(last.fights).toBe(0); console.log('LOG clue found in the first place:', last.notes);
});
