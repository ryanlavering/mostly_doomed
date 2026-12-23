// PD-464: Undo (docs/design/table-panel-mobile.md, section 7): the last step goes back, at once; never something hidden, half done or already answered.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet, closeSheet, randomIntoParty, fullAuto } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const ctx = { host: 'dm', isActive: () => true }, red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, ctx);
const enc = encode({ w: 12, h: 8, cells: Array.from({ length: 96 }, () => 'o') });
/** A fight: Ann's A to move, then an orc, then Ben's B. */
function fight({ orc = 9 } = {}) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc });
  for (const [u, cid] of [['ann', 'a'], ['ben', 'b']]) g = red(g, 'g/card', { card: { cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30 } }, u);
  for (const [key, x] of [['c:a', 1], ['c:b', 1]]) g = red(g, 'g/place', { key, x, y: key === 'c:a' ? 1 : 5 });
  g = red(g, 'g/place', { key: 'm:Orc', x: orc, y: 1 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc', total: 10 }, { key: 'c:b', total: 5 }] });
}
const move = (g, x, a = 'ann') => red(g, 'g/move', { key: 'c:a', from: { x: g.pos['c:a'].x, y: g.pos['c:a'].y }, path: [{ x, y: 1 }], tell: true }, a);
const back = (g, a = 'ann') => red(g, 'g/unstep', { id: g.step && g.step.id }, a);

test('@quick a move goes back, on the log too; only the one who made it or the DM', () => {
  const start = fight(), g = move(start, 2); expect(g.step).toMatchObject({ label: 'move', key: 'c:a' });
  expect(back(g, 'ben')).toBe(g);
  for (const who of ['ann', 'dm']) {
    const u = back(g, who); expect([u.pos, u.use, u.step]).toEqual([start.pos, start.use, undefined]);
    expect(u.events.at(-2)).toMatchObject({ k: 'move', gone: true }); expect(u.events.at(-1)).toMatchObject({ k: 'back', w: 'Taken back: move' });
  }
  const two = move(g, 3), u = back(two); expect(u.pos['c:a'].x).toBe(2); expect(u.events.filter(e => e.k === 'move').map(e => [!!e.gone, e.n])).toEqual([[false, 5], [true, 5]]);
  expect(back(u)).toBe(u);   // one step, not two
});

test('@quick Dash, Dodge and End turn go back; a question in between is no bar', () => {
  const start = fight();
  for (const [k, d, label] of [['g/act', { key: 'c:a', act: 'dash', tell: true }, 'Dash'], ['g/stance', { key: 'c:a', act: 'dodge' }, 'Dodge'], ['g/endturn', { hand: true }, 'end turn']]) {
    let g = red(start, k, d, 'ann'); expect(g.step.label).toBe(label);
    g = red(g, 'g/req', { text: 'hm' }, 'ben'); expect(g.step.label).toBe(label);
    const u = back(g); expect([u.enc, u.use, u.reqs.length]).toEqual([start.enc, start.use, 1]);
  }
});

test('@quick a hit applied to a sheet after the step does not come back with it', () => {
  let g = red(fight(), 'g/fx', { key: 'c:b', dmg: 3 }); const hit = g.fx.at(-1); expect(hit).toBeTruthy();
  g = move(g, 2); expect(g.step.label).toBe('move');
  expect(red(g, 'g/fxdone', { id: hit.id }, 'ben').step.label).toBe('move');   // the move never touched the hits: undo is still fine
  const touched = { ...g, step: { ...g.step, before: { ...g.step.before, fx: g.fx } } }, after = red(touched, 'g/fxdone', { id: hit.id }, 'ben');
  expect(after.fx).toEqual([]); expect(after.step).toBeUndefined();
});

test('@quick no offer after an opportunity attack, once the next creature acts, after a blow or new ground, for a bot, or while paused', () => {
  const near = fight({ orc: 2 }), away = red(near, 'g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }, { x: 1, y: 3 }], tell: true }, 'ann');
  expect(away.oa.length).toBe(1); expect(away.step).toBeUndefined();
  let g = red(fight(), 'g/endturn', { hand: true }, 'ann'); expect(g.step).toBeTruthy();
  g = red(g, 'g/move', { key: 'm:Orc', from: { x: 9, y: 1 }, path: [{ x: 8, y: 1 }] }); expect(g.step).toBeUndefined();   // the orc has moved on
  const moved = move(fight(), 2);
  expect(red(moved, 'g/map', { enc: encode({ w: 12, h: 8, cells: Array.from({ length: 96 }, (_, i) => i ? 'o' : 'w') }) }).step).toBeUndefined();
  expect(red(moved, 'g/down', { key: 'm:Orc' }).step).toBeUndefined();
  expect(red(fight(), 'g/endturn', {}).step).toBeUndefined();   // a bot ends its turn without the hand
  const paused = red(moved, 'g/pause', { on: true }); expect(back(paused, 'ann')).toBe(paused); expect(back(paused, 'dm').pos['c:a'].x).toBe(1);
});

/** A solo table in a fight: one random character beside a goblin, the character to move. */
async function solo(app, page, { hidden = false } = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' }); await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await fullAuto(page);
  await randomIntoParty(page); await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => !c.away));
  await closeSheet(page); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const key = await page.evaluate(hidden => {
    const t = window.__pdTable, pd = window.__pd, key = 'c:' + Object.values(t.view().game.cards)[0].card.cid;
    localStorage.setItem('pd.table.automon', '0');
    t.submit('g/autoplay', { cid: key.slice(2), on: false });   // taken over: a person's turn, not the bot's
    pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'npc', vis: 'band', ac: 5, hp: { cur: 1, max: 7 } }, ...(hidden ? [{ name: 'Orc', total: 1, kind: 'npc', vis: 'hidden', hp: { cur: 9, max: 9 } }] : [])] }; pd.save();
    t.submit('g/unplace', { key }); t.submit('g/place', { key, x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 });
    return key;
  }, hidden);
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.waitForFunction(k => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] === k) return true; t.submit('g/endturn', {}); return false; }, key, { timeout: 15000, polling: 500 });
  await page.waitForTimeout(700);   // the table notes what was there when the fight came up
  return key;
}
const link = page => page.locator('#tabledrawer [data-log] [data-undo]');
const game_ = page => page.evaluate(() => window.__pdTable.view().game);

test('a killing blow taken back: the goblin stands again, the XP and the tracker are as before', async ({ app, page }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const key = await solo(app, page);
  const before = await page.evaluate(() => ({ xp: window.__pd.charOps.list().map(c => c.xp || 0), award: window.__pdTable.view().game.award || null }));
  await page.evaluate(async key => { const t = window.__pdTable, hp = await import('/src/table/hppane.js'); hp.changeHp(t, t.view().game, 'm:Goblin', 'damage', 5, window.__pd, true); }, key);
  await until(page, () => !window.__pdTable.view().game.enc || window.__pdTable.view().game.enc.phase !== 'combat' || window.__pdTable.view().game.enc.down['m:Goblin']);
  await expect(link(page)).toBeVisible(); await page.screenshot({ path: 'test-results/shots/pd464-kill-390x844.png' }); await link(page).click();
  await until(page, () => window.__pdTable.view().game.enc?.phase === 'combat' && !window.__pdTable.view().game.enc.down['m:Goblin'] && !!window.__pdTable.view().game.pos['m:Goblin']);
  expect(await page.evaluate(() => window.__pd.bag.init.rows[0])).toMatchObject({ hp: { cur: 1 } }); expect(await page.evaluate(() => !!window.__pd.bag.init.rows[0].dead)).toBe(false);
  expect(await page.evaluate(() => ({ xp: window.__pd.charOps.list().map(c => c.xp || 0), award: window.__pdTable.view().game.award || null }))).toEqual(before);
  await expect(page.locator('#tabledrawer [data-log]')).toContainText('Taken back: damage Goblin');
  await openSheet(page, 'log'); await expect(page.locator('#tabledrawer [data-sheet="log"] .ev.gone').first()).toBeVisible(); await page.screenshot({ path: 'test-results/shots/pd464-log-390x844.png' });
  expect(errors).toEqual([]);
});

test('a spell slot comes back; twice in a row goes two steps back; after a reload there is no offer and no error', async ({ app, page }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const key = await solo(app, page);
  const slots = () => page.evaluate(k => JSON.stringify(window.__pd.charOps.find(k.slice(2)).slots || {}), key);
  await page.evaluate(k => window.__pd.charOps.edit(k.slice(2), { class: 'Wizard', level: 3 }), key);
  const full = await slots();
  await page.evaluate(async k => { const u = await import('/src/table/undo.js'), t = window.__pdTable; u.undoPoint(t, 'spell', 'Magic Missile', k); const s = { ...(window.__pd.charOps.find(k.slice(2)).slots || {}) }; window.__pd.charOps.edit(k.slice(2), { slots: { ...s, 1: { ...(s[1] || {}), used: 1 } } }); t.submit('g/cast', { key: k, name: 'Magic Missile', time: 'action', level: 1 }); }, key);
  expect(await slots()).not.toBe(full);
  await page.evaluate(async k => { const t = window.__pdTable, hp = await import('/src/table/hppane.js'); hp.changeHp(t, t.view().game, k, 'damage', 2, window.__pd, true); t.submit('g/elog', { text: 'ouch' }); }, key);
  const hp = () => page.evaluate(k => window.__pd.charOps.find(k.slice(2)).hp.cur, key), hurt = await hp();
  await expect(link(page)).toHaveAttribute('aria-label', /^Undo: damage/); await link(page).click();
  await expect.poll(hp).toBe(hurt + 2);
  await expect(link(page)).toHaveAttribute('aria-label', 'Undo: Magic Missile'); await link(page).click();
  await expect.poll(slots).toBe(full);
  await page.waitForTimeout(1500);   // the party card catches up with the sheet after the undos
  await page.evaluate(async k => { const t = window.__pdTable, p = t.view().game.pos[k]; t.submit('g/move', { key: k, from: { x: p.x, y: p.y }, path: [{ x: p.x, y: p.y + 1 }], tell: true }); }, key);
  await expect(link(page)).toHaveCount(1);
  await page.reload(); await app.ready(); await app.nav.toPlay(); if (!await page.locator('#tabledrawer').isVisible()) await page.click('#partybtn');
  await until(page, () => window.__pdTable && window.__pdTable.view().ready && !!window.__pdTable.view().game.enc);
  await page.waitForTimeout(1500); await expect(link(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a bot about to act waits for the undone turn and plays it once when it comes again; a hidden monster stays unseen', async ({ app, page }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const key = await solo(app, page, { hidden: true });
  await page.evaluate(() => localStorage.setItem('pd.table.automon', '1'));
  const turn = () => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn]; });
  const places = () => page.evaluate(() => ['.htop', '.hmap', '.hmid', '.hrowslot'].map(x => { const r = document.querySelector('#tabledrawer ' + x).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })), at = await places();
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'End turn', exact: true }).click();
  await expect(link(page)).toBeVisible(); expect(await places()).toEqual(at);   // the Undo moves nothing
  expect((await link(page).boundingBox()).height).toBeGreaterThanOrEqual(39.5);
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => { const d = document.querySelector('#tabledrawer'); return d.scrollWidth - d.clientWidth; })).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/shots/pd464-endturn-320x640.png' }); await page.setViewportSize({ width: 1280, height: 800 }); await page.screenshot({ path: 'test-results/shots/pd464-endturn-1280x800.png' }); await page.setViewportSize({ width: 390, height: 844 });
  await link(page).click();
  await expect.poll(turn).toBe(key); await page.waitForTimeout(3000); expect(await turn()).toBe(key);   // the goblin's waiting turn did not go ahead
  expect(await page.evaluate(() => Object.keys(window.__pdTable.view().game.pos))).not.toContain('m:Orc');
  expect(JSON.stringify(await game_(page))).not.toMatch(/\bm:Orc\b|"Orc"/);
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'End turn', exact: true }).click();
  await expect.poll(turn, { timeout: 30000 }).toBe(key);
  expect(errors).toEqual([]);
});

test('at a real table a player\'s attack goes back only when the DM allows it', async ({ app, page, context }) => {
  test.setTimeout(120000); const b = await twoPlayers(app, page, context); const errors = []; page.on('pageerror', e => errors.push(e.message)); b.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 }); await b.setViewportSize({ width: 390, height: 844 });
  const cid = await b.evaluate(() => localStorage.getItem('pd.table.cid'));
  await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
  await page.evaluate(id => { const t = window.__pdTable; localStorage.setItem('pd.table.automon', '0'); window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin', total: 1, kind: 'npc', vis: 'band', ac: 5, hp: { cur: 40, max: 40 } }] }; window.__pd.save(); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Goblin', x: 2, y: 1 }); }, cid);
  await until(b, () => window.__pdTable.view().game.enc?.phase === 'combat');
  await page.waitForFunction(k => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn] === k) return true; t.submit('g/endturn', {}); return false; }, 'c:' + cid, { timeout: 15000, polling: 500 });
  await b.waitForTimeout(700);
  await b.locator('#tabledrawer [data-now]').getByRole('button', { name: /^Dodge/ }).or(b.locator('#tabledrawer [data-now]').getByRole('button', { name: /^Attack/ })).first().waitFor();
  const hp = () => page.evaluate(() => window.__pd.bag.init.rows[0].hp.cur);
  await b.evaluate(async id => { const a = await import('/src/table/attack.js'); a.attackNow(window.__pdTable, window.__pdTable.view().game, 'c:' + id, window.__pd); }, cid);
  await expect(link(b)).toBeVisible({ timeout: 20000 }); await page.waitForTimeout(1500); const after = await hp();
  await link(b).click();
  const q = page.locator('#tabledrawer [data-undo-ask]'); await expect(q).toContainText(/takes back: attack Goblin/); await page.screenshot({ path: 'test-results/shots/pd464-ask-390x844.png' });
  await q.getByRole('button', { name: 'Allow' }).click(); await expect(q).toHaveCount(0);
  await expect.poll(hp).toBe(40); expect(after).toBeLessThanOrEqual(40);
  await expect(b.locator('#tabledrawer [data-log]')).toContainText('Taken back: attack Goblin');
  expect(errors).toEqual([]);
});
