// PD-462: a tap on the map aims at what is there, a button acts (docs/design/table-panel-mobile.md, section 4).
import { test, expect } from './helpers/app.mjs';
import { openTable, twoPlayers, until, createMap, randomIntoParty, ink, done, on, placeAt } from './helpers/table.mjs';

const board = p => p.locator('#tabledrawer canvas[data-map]');
const tap = async (p, x, y) => { await expect(board(p)).toHaveCount(1); await board(p).click(await on(board(p), { x: x * 40 + 20, y: y * 40 + 20 })); };
const btns = p => p.locator('#tabledrawer [data-now] .abtns button');
const hint = p => p.locator('#tabledrawer [data-now] .ahint');
const press = (p, name) => p.locator('#tabledrawer [data-now] .abtns').getByRole('button', { name, exact: true }).click();
const game = (p, fn, arg) => p.evaluate(([f, a]) => new Function('g', 'a', `return (${f})(g, a)`)(window.__pdTable.view().game, a), [fn.toString(), arg]);
/** Nothing in the hint is cut off, and nothing above the buttons has to be scrolled to. */
async function whole(p) {
  const r = await p.evaluate(() => { const d = document.querySelector('#tabledrawer'), s = d.querySelector('.ascroll'), l = [...d.querySelectorAll('.ahint .nowtext, .ahint .mapstatus')]; return { cut: l.filter(e => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflow !== 'visible').map(e => e.textContent), scroll: s.scrollHeight - s.clientHeight, wide: d.scrollWidth - d.clientWidth }; });
  expect(r.cut).toEqual([]); expect(r.scroll).toBeLessThanOrEqual(1); expect(r.wide).toBeLessThanOrEqual(1);
}
/** A table for one: a person-held character at 1,1 who carries a mace, on a blank map; monsters wait to be played. */
async function solo(app, page, size = [390, 700]) {
  await page.setViewportSize({ width: size[0], height: size[1] }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page); await createMap(page);
  await until(page, () => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(c => { const pd = window.__pd, o = pd.charOps; o.edit(c, { class: 'Fighter', species: 'Human', stats: { ...o.find(c).stats, str: { base: 16 } }, items: [], spells: [], hp: { max: 30, cur: 30 } }); o.addItem(c, { name: 'Mace', type: 'melee', equipped: true });
    pd.bag.init = { round: 1, turn: 0, rows: ['Orc 1', 'Lurker'].map(name => ({ name, kind: 'npc', total: 0, ac: 1, hp: { cur: 90, max: 90 } })) }; pd.save(); window.__pdTable.emit('state'); }, cid);
  return { cid, key: 'c:' + cid };
}
const myTurn = (p, key, k = key) => p.waitForFunction(([who]) => { const t = window.__pdTable, e = t.view().game.enc; if (!e || e.phase !== 'combat') return false; if (e.order[e.turn] === who && !(e.acts[who] || {}).action) return true; t.submit('g/endturn', {}); return false; }, [k], { timeout: 20000, polling: 500 });

for (const [w, h] of [[390, 700], [320, 640]]) {
  test(`${w}x${h}: a whole own turn by taps: aim at a foe, move to it, attack, end the turn`, async ({ app, page }) => {
    test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const { key } = await solo(app, page, [w, h]);
    await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 1 }); t.submit('g/enc', {}); }, key);
    await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat'); await myTurn(page, key);
    await expect(hint(page)).toContainText('Nothing in reach: the nearest foe is 15 ft away.'); await whole(page);
    await expect(page.locator('#tabledrawer [data-now] select')).toHaveCount(0);   // no picker among the buttons: the target is a tap
    await tap(page, 4, 1); await expect(hint(page)).toContainText('Orc 1 is 15 ft away.'); await expect(btns(page)).toHaveText(['Move to it, 10 ft', 'More…', 'End turn']);
    await page.screenshot({ path: `test-results/shots/pd462-moveto-${w}x${h}.png` }); await whole(page);
    await press(page, 'Move to it, 10 ft'); await until(page, k => window.__pdTable.view().game.pos[k].x === 3, key);
    await expect(btns(page)).toHaveText(['Attack Orc 1', 'More…', 'End turn']); await expect(hint(page)).toContainText('Mace on Orc 1, +'); await expect(hint(page)).toContainText('20 ft · Action'); await whole(page);
    await page.screenshot({ path: `test-results/shots/pd462-attack-${w}x${h}.png` });
    await press(page, 'Attack Orc 1'); await until(page, k => window.__pdTable.view().game.enc.acts[k]?.action, key);
    await expect(btns(page).filter({ hasText: /^Attack/ })).toHaveCount(0); await whole(page);
    await press(page, 'End turn'); await until(page, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== k; }, key);
    expect(errors).toEqual([]);
  });
}

test('a plain square shows the path and Go; a second tap does the same; a step out of a foe\'s reach warns and offers Disengage', async ({ app, page }) => {
  test.setTimeout(90000); const { key } = await solo(app, page);
  await page.evaluate(k => window.__pdTable.submit('g/place', { key: k, x: 1, y: 1 }), key); await until(page, k => !!window.__pdTable.view().game.pos[k], key);
  await tap(page, 1, 1); await tap(page, 4, 1); await expect(btns(page)).toHaveText(['Go 15 ft', 'Cancel']); await whole(page);
  await press(page, 'Cancel'); await expect(btns(page).filter({ hasText: 'Go ' })).toHaveCount(0); expect(await game(page, (g, k) => g.pos[k], key)).toMatchObject({ x: 1, y: 1 });
  await tap(page, 1, 1); await tap(page, 4, 1); await press(page, 'Go 15 ft'); await until(page, k => window.__pdTable.view().game.pos[k].x === 4, key);
  await tap(page, 4, 1); await tap(page, 2, 1); await expect(btns(page)).toHaveText(['Go 10 ft', 'Cancel']); await tap(page, 2, 1); await until(page, k => window.__pdTable.view().game.pos[k].x === 2, key);
  await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: 'm:Orc 1', x: 3, y: 1 }); t.submit('g/enc', {}); }, key);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat'); await myTurn(page, key);
  await tap(page, 0, 3); await expect(hint(page)).toContainText("Leaving Orc 1's reach provokes an opportunity attack."); await expect(btns(page)).toHaveText(['Go 10 ft', 'Disengage', 'Cancel']); await whole(page);
  await expect(page.locator('#tabledrawer .hmap button')).toHaveCount(0);   // nothing floats over the map
  await press(page, 'Disengage'); await until(page, k => window.__pdTable.view().game.use[k]?.dis, key); await expect(btns(page).filter({ hasText: 'Disengage' })).toHaveCount(0);
});

test('a door, a reward and a captive: walk to it, then open, take, examine, free', async ({ app, page }) => {
  test.setTimeout(120000); const { key } = await solo(app, page);
  await ink(page, 'D'); await tap(page, 6, 1); await done(page);
  await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/loot', { id: 'r1', kind: 'loot', label: 'Strongbox', x: 1, y: 6 }); t.submit('g/loot', { id: 'n1', kind: 'npc', label: 'Old Tam', x: 6, y: 6 }); }, key);
  await until(page, () => window.__pdTable.view().game.loot.length === 2 && window.__pdTable.view().game.map);
  await tap(page, 6, 1); await expect(hint(page)).toContainText('A closed door, out of reach.'); await expect(btns(page)).toHaveText(['Walk to it', 'Cancel']); await whole(page);
  await press(page, 'Walk to it'); await until(page, k => Math.abs(window.__pdTable.view().game.pos[k].x - 6) <= 1 && window.__pdTable.view().game.pos[k].x !== 1, key);
  await tap(page, 6, 1); await expect(btns(page)).toHaveText(['Open', 'Cancel']); await press(page, 'Open');
  await until(page, () => { const m = window.__pdTable.view().game.map; return m.cells[1 * m.w + 6] === 'O'; });
  await tap(page, 6, 1); await expect(btns(page).first()).toHaveText('Close'); await page.screenshot({ path: 'test-results/shots/pd462-door.png' }); await press(page, 'Cancel');
  await tap(page, 1, 6); await press(page, 'Walk to it'); await until(page, k => window.__pdTable.view().game.pos[k].y >= 5, key);
  await tap(page, 1, 6); await expect(hint(page)).toContainText('Reward: Strongbox.'); await expect(btns(page)).toHaveText(['Take it', 'Examine', 'Cancel']); await whole(page);
  await press(page, 'Take it'); await until(page, () => window.__pdTable.view().game.loot.length === 1);
  await tap(page, 6, 6); await press(page, 'Walk to it'); await until(page, k => Math.abs(window.__pdTable.view().game.pos[k].x - 6) <= 1, key);
  await tap(page, 6, 6); await expect(btns(page)).toHaveText(['Free', 'Examine', 'Cancel']); await press(page, 'Free'); await until(page, () => window.__pdTable.view().game.loot.length === 0);
});

test('the DM: a hidden monster (HP told to nobody, then shown) and a foe\'s card', async ({ app, page }) => {
  test.setTimeout(90000); const { key } = await solo(app, page);
  await placeAt(page, 'Lurker', 5, 5, { hidden: true });
  await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 8, y: 1 }); }, key);
  await until(page, () => !!window.__pdTable.view().game.pos['m:Orc 1']);
  await tap(page, 5, 5); await expect(hint(page)).toContainText('Lurker is hidden from players.'); await expect(btns(page)).toHaveText(['Show to players', 'HP and more', 'Move', 'Close']); await whole(page);
  await page.screenshot({ path: 'test-results/shots/pd462-hidden-390x700.png' });
  const before = await game(page, g => JSON.stringify([g.elog, g.events || []]));
  await press(page, 'HP and more'); const sheet = page.locator('#tabledrawer [data-sheet="foe"]'); await expect(sheet).toContainText('HP 90/90');
  await sheet.getByLabel('Amount for Lurker').fill('7'); await sheet.getByRole('button', { name: 'Damage' }).click(); await expect(sheet).toContainText('HP 83/90');
  expect(await game(page, g => JSON.stringify([g.elog, g.events || []]))).toBe(before);
  await page.locator('#tabledrawer .hsheet .sx').click(); await press(page, 'Move'); await expect(hint(page)).toContainText('Tap where Lurker goes.'); await tap(page, 5, 6);
  await expect(btns(page).first()).toHaveText('Show to players'); await press(page, 'Show to players'); await until(page, () => window.__pdTable.view().game.pos['m:Lurker']?.y === 6);
  await tap(page, 8, 1); await expect(btns(page)).toHaveText(['HP and more', 'Hide', 'Move', 'Close']); await press(page, 'HP and more');
  await expect(sheet.locator('[data-hpedit="m:Orc 1"]')).toBeVisible(); await expect(sheet.getByRole('button', { name: 'Remove token' })).toBeVisible(); await page.screenshot({ path: 'test-results/shots/pd462-foecard-390x700.png' });
  await page.locator('#tabledrawer .hsheet .sx').click(); await press(page, 'Close'); await expect(btns(page).filter({ hasText: 'HP and more' })).toHaveCount(0);
});

test('a player: a friend, a foe (bands only), nothing to see on a square that hides a monster; a whole turn by taps', async ({ app, page, context }) => {
  test.setTimeout(150000); await page.setViewportSize({ width: 390, height: 700 });
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 700 }); const errors = []; b.on('pageerror', e => errors.push(e.message));
  const cid = await b.evaluate(() => { const id = localStorage.getItem('md.table.cid'); window.__pd.charOps.addItem(id, { name: 'Mace', type: 'melee', equipped: true }); return id; }), key = 'c:' + cid;
  await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
  await page.evaluate(() => { localStorage.setItem('md.table.automon', '0'); const pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [['Orc 1', 17, 41], ['Lurker', 12, 9]].map(([name, ac, cur]) => ({ name, kind: 'npc', total: 0, ac, hp: { cur, max: 90 } })) }; pd.save(); window.__pdTable.emit('state'); });
  await placeAt(page, 'Lurker', 7, 7, { hidden: true });
  await page.evaluate(k => { const t = window.__pdTable; t.submit('g/place', { key: k, x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 1 }); t.submit('g/enc', {}); }, key);
  await until(b, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.waitForFunction(k => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] !== k) return true; t.submit('g/endturn', {}); return false; }, key, { timeout: 20000, polling: 500 });
  await until(b, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== k; }, key);
  await tap(b, 4, 1); await expect(btns(b)).toHaveText(['Close']); await expect(hint(b)).toContainText('Orc 1'); const said = await hint(b).textContent(); expect(said).not.toMatch(/\d+\/\d+|AC|41|17/); await press(b, 'Close');
  const at = async (x, y) => { await tap(b, x, y); await b.waitForTimeout(150); const r = [await hint(b).textContent().catch(() => ''), await btns(b).allTextContents()]; await tap(b, x, y); await b.waitForTimeout(150); return JSON.stringify(r).replace(/\d+ ft/g, 'N ft'); };
  const hidden = await at(7, 7); expect(hidden).not.toContain('Lurker'); expect(hidden.replace(/\d+/g, '')).toBe((await at(7, 6)).replace(/\d+/g, ''));
  await myTurn(page, key); await until(b, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] === k && !(e.acts[k] || {}).action; }, key);
  await tap(b, 1, 1); await tap(b, 4, 1); await press(b, 'Move to it, 10 ft'); await until(b, k => window.__pdTable.view().game.pos[k].x === 3, key);
  await press(b, 'Attack Orc 1'); await until(b, k => window.__pdTable.view().game.enc.acts[k]?.action, key); await whole(b);
  await press(b, 'End turn'); await until(b, k => { const e = window.__pdTable.view().game.enc; return e.order[e.turn] !== k; }, key);
  expect(errors).toEqual([]);
});
