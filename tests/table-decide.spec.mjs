// PD-466: at a Just me table a big moment stops play until the player has decided (docs/design/table-panel-mobile.md, section 12).
import { test, expect } from './helpers/app.mjs';
import { createMap, randomIntoParty, openSheet, closeSheet, until } from './helpers/table.mjs';

const shot = (p, name) => p.screenshot({ path: `test-results/shots/${name}.png` });
const sideways = p => p.evaluate(() => { const d = document.querySelector('#tabledrawer'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth); });

async function solo(app, page, { w = 390, h = 700, n = 1, pace = 'fast' } = {}) {
  await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  for (let i = 0; i < n; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(p => window.__pdTable.submit('g/mode', { pace: p }), pace);
  return page.evaluate(() => Object.values(window.__pdTable.view().game.cards).map(c => c.card.cid));
}
/** A map from rows of cells: 'o' floor, 's' wall, 'D' door, 'L' locked door. */
async function map(page, rows) {
  await page.evaluate(async rows => { const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'); const t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: rows[0].length, h: rows.length, cells: rows.join('').split('') }), unrevealed: [], secret: [] }); t.emit('state'); }, rows);
  await until(page, () => !!window.__pdTable.view().game.map);
}
const ROOM = Array.from({ length: 8 }, () => 'oooooooooooo');
const WALLED = door => Array.from({ length: 6 }, (_, y) => y === 2 ? `ooooo${door}oooo` : 'ooooosoooo');
const sub = (page, k, d) => page.evaluate(([k, d]) => window.__pdTable.submit(k, d), [k, d]);
const ask = (page, kind) => page.locator(`#tabledrawer [data-question] [data-decide${kind ? `="${kind}"` : ''}]`);
const press = (page, kind, name) => ask(page, kind).getByRole('button', { name }).click();
/** What play would change if it went on. */
const still = page => page.evaluate(() => { const g = window.__pdTable.view().game, e = g.enc; return JSON.stringify([g.pos, e && [e.phase, e.round, e.turn, e.queue, e.order], g.dreq, (g.events || []).length, g.award, Object.keys(g.npcs || {}), (g.loot || []).map(l => l.id), Object.values(g.dying || {}).map(x => [x.s, x.f])]); });
/** Nothing happens for `ms`: the question stands and the table is as it was. */
async function stopped(page, kind, ms = 4000) {
  await expect(ask(page, kind)).toBeVisible(); const was = await still(page); await page.waitForTimeout(ms); expect(await still(page)).toBe(was); await expect(ask(page, kind)).toBeVisible();
}
const bot = (page, cid) => page.evaluate(c => !!Object.values(window.__pdTable.view().game.cards).find(x => x.card.cid === c).bot, cid);
const tough = (page, cid) => page.evaluate(c => { window.__pd.charOps.edit(c, { hp: { max: 60, cur: 60 } }); window.__pd.save(); }, cid);
const fight = async (page, cids, goblin = { x: 8, y: 3 }) => {
  await map(page, ROOM); for (const [i, c] of cids.entries()) { await tough(page, c); await sub(page, 'g/place', { key: 'c:' + c, x: 1, y: 2 + i }); }
  await sub(page, 'g/place', { key: 'm:Goblin', ...goblin }); await sub(page, 'g/enc', {});
};
const moved = async (page, was) => expect.poll(() => still(page), { timeout: 20000 }).not.toBe(was);
const choose = async (page, value) => { await openSheet(page, 'settings'); await page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="Who decides"]').selectOption(value); await closeSheet(page); };

test('foes come into view: play waits, Fight on goes on; a fall and the end of the fight wait too', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page, { n: 2 }); await fight(page, cids);
  await expect(ask(page, 'foe')).toContainText('Foes in view: Goblin'); await expect(ask(page, 'foe')).not.toContainText(/HP|\d+\/\d+/);
  await expect(ask(page, 'foe').getByRole('button')).toHaveText(['Fight on', /^Take over /]);
  await stopped(page, 'foe', 5000); await shot(page, 'pd466-foes-390x700'); expect(await sideways(page)).toBeLessThanOrEqual(1);
  let was = await still(page); await press(page, 'foe', 'Fight on'); await moved(page, was);
  await page.waitForTimeout(1500); await expect(ask(page, 'foe')).toHaveCount(0);   // asked once
  // a friend falls
  await page.evaluate(c => { window.__pd.charOps.edit(c, { hp: { max: 60, cur: 0 } }); window.__pd.save(); }, cids[1]);
  await expect(ask(page, 'fall')).toContainText('falls. Death saves have begun.', { timeout: 20000 }); await stopped(page, 'fall', 4000); await shot(page, 'pd466-fall-390x700');
  await press(page, 'fall', /^Take over /); await expect.poll(() => bot(page, cids[1])).toBe(false);
  // the fight is over
  await sub(page, 'g/down', { key: 'm:Goblin' });
  await expect(ask(page, 'fight')).toContainText(/The fight is over: \d+ XP/, { timeout: 20000 }); await expect(ask(page, 'fight')).toContainText('Hurt:');
  await expect(page.locator('#tabledrawer [data-key="xp"]')).toHaveCount(0);
  await stopped(page, 'fight', 7000);   // longer than the 5 s after which XP used to be given
  await shot(page, 'pd466-over-390x700'); await press(page, 'fight', 'Take the XP');
  await expect(ask(page, 'fight').getByRole('button')).toHaveText(['Rest', 'Explore on']); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.award)).toBeFalsy();
  await stopped(page, 'fight', 3000); await shot(page, 'pd466-rest-390x700'); await press(page, 'fight', 'Explore on'); await expect(ask(page)).toHaveCount(0);
});

test('a closed door on the way: Leave it is not asked again; another door, Open it', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page); await map(page, WALLED('D'));
  await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'l1', x: 8, y: 2, kind: 'loot', label: 'a chest' }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'door')).toContainText('is at a closed door', { timeout: 30000 }); await expect(ask(page, 'door')).not.toContainText('chest');
  await stopped(page, 'door', 8000); await shot(page, 'pd466-door-390x700'); await press(page, 'door', 'Leave it');
  await page.waitForTimeout(9000); await expect(ask(page, 'door')).toHaveCount(0); expect(await page.evaluate(() => window.__pdTable.view().game.map.cells[2 * 10 + 5])).toBe('D');
  // a new scene: the door is asked about afresh
  await sub(page, 'g/leave', {}); await page.waitForTimeout(1200); await map(page, WALLED('D'));
  await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'l2', x: 8, y: 2, kind: 'loot', label: 'a chest' }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'door')).toBeVisible({ timeout: 30000 }); await press(page, 'door', 'Open it');
  await until(page, () => window.__pdTable.view().game.map.cells[2 * 10 + 5] === 'O'); await until(page, () => !(window.__pdTable.view().game.loot || []).length);   // and on through it
});

test('a door opened by hand while asked, and a captive gone: nothing blocks', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page); await map(page, WALLED('D'));
  await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'l1', x: 8, y: 2, kind: 'loot', label: 'a chest' }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'door')).toBeVisible({ timeout: 30000 });
  await page.evaluate(c => window.__pdTable.submit('g/dreq', { key: 'c:' + c, act: 'open', x: 5, y: 2 }), cids[0]);
  await expect(ask(page, 'door')).toHaveCount(0); await until(page, () => !(window.__pdTable.view().game.loot || []).length);
  await sub(page, 'g/loot', { id: 'n1', x: 8, y: 3, kind: 'npc', label: 'Old Bram (unconscious captive)', hp: { cur: 0, max: 8 } });
  await expect(ask(page, 'captive')).toBeVisible({ timeout: 30000 }); await sub(page, 'g/unloot', { id: 'n1' }); await expect(ask(page)).toHaveCount(0);
});

const long = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });
test('a locked door: a failed try is asked again, a good one opens it; then Leave it is final', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page), lock = dc => page.evaluate(async dc => { const { rawLocal, putRawLocal } = await import('/src/map/mappane.js'), t = window.__pdTable, r = JSON.parse(rawLocal(t)); r.lockDc = dc; delete r.lockDcs; putRawLocal(t, JSON.stringify(r)); }, dc);
  await map(page, WALLED('L')); await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'l1', x: 8, y: 2, kind: 'loot', label: 'a chest' }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'door')).toContainText('is at a locked door.', { timeout: 30000 }); await expect(ask(page, 'door')).not.toContainText(/DC|chest/);
  await lock(30); await press(page, 'door', 'Try the lock'); await expect(ask(page, 'door')).toContainText('The lock holds', { timeout: 20000 }); await stopped(page, 'door', 4000);
  await lock(1); await press(page, 'door', 'Try again');
  await long(page, () => window.__pdTable.view().game.map.cells[2 * 10 + 5] === 'O', null); await long(page, () => !(window.__pdTable.view().game.loot || []).length, null); await expect(ask(page)).toHaveCount(0);
});

test('Undo of the XP asks for it again; a death save of your own character waits as long as it takes', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page, { n: 2 }); await fight(page, cids); await press(page, 'foe', 'Fight on'); await long(page, () => window.__pdTable.view().game.enc.phase === 'combat', null);
  await sub(page, 'g/down', { key: 'm:Goblin' }); await expect(ask(page, 'fight')).toBeVisible({ timeout: 20000 }); await press(page, 'fight', 'Take the XP'); await expect(ask(page, 'fight').getByRole('button')).toHaveText(['Rest', 'Explore on']);
  await page.evaluate(async () => { const { offerOf } = await import('/src/table/undo.js'), o = offerOf(window.__pdTable); if (!o) throw new Error('no undo offered'); o.go(); });
  await expect(ask(page, 'fight').getByRole('button')).toHaveText(['Take the XP']); await press(page, 'fight', 'Take the XP'); await press(page, 'fight', 'Explore on'); await expect(ask(page)).toHaveCount(0);
  await sub(page, 'g/place', { key: 'm:Orc', x: 10, y: 6 }); await long(page, () => window.__pdTable.view().game.enc.phase !== 'free', null).catch(() => {});
  await expect(ask(page, 'foe')).toContainText('Orc', { timeout: 20000 }); await press(page, 'foe', 'Fight on');
  await sub(page, 'g/autoplay', { cid: cids[0], on: false }); await page.evaluate(c => { window.__pd.charOps.edit(c, { hp: { max: 60, cur: 0 } }); window.__pd.save(); }, cids[0]);
  await long(page, c => { const g = window.__pdTable.view().game; return ((g.dying || {})['c:' + c] || {}).st === 'dying'; }, cids[0]);
  await expect(ask(page, 'fall')).toBeVisible({ timeout: 20000 }); await press(page, 'fall', 'Fight on');
  await long(page, c => ((window.__pdTable.view().game.dying || {})['c:' + c] || {}).due === true, cids[0]);
  const was = await still(page); await page.waitForTimeout(9000); expect(await still(page)).toBe(was);
});

test('a captive within reach: Examine tells what a check shows, then Free', async ({ app, page }) => {
  test.setTimeout(120000); const cids = await solo(app, page); await map(page, ROOM);
  await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'n1', x: 5, y: 2, kind: 'npc', label: 'Old Bram (hurt captive)', hp: { cur: 3, max: 8 }, awake: true }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'captive')).toContainText('is next to Old Bram', { timeout: 30000 }); await expect(ask(page, 'captive')).not.toContainText('3/8');
  await expect(ask(page, 'captive').getByRole('button')).toHaveText(['Free', 'Examine', 'Leave']); await stopped(page, 'captive', 5000); await shot(page, 'pd466-captive-390x700');
  await press(page, 'captive', 'Examine'); await expect(ask(page, 'captive')).toContainText(/rolls \d+:/);
  await expect(ask(page, 'captive').getByRole('button')).toHaveText(['Free', 'Leave']); expect(await page.evaluate(() => (window.__pdTable.view().game.exams || []).length)).toBe(0);
  await press(page, 'captive', 'Free'); await until(page, () => !(window.__pdTable.view().game.loot || []).length); await expect(ask(page)).toHaveCount(0);
});

test('Every turn: each friend\'s turn waits for Let it play or Take over; the foes do not ask', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page); await choose(page, 'turn'); await fight(page, cids, { x: 10, y: 6 });
  await press(page, 'foe', 'Fight on');
  await expect(ask(page, 'turn')).toContainText(/'s turn\./, { timeout: 20000 }); await stopped(page, 'turn', 5000); await shot(page, 'pd466-turn-390x700');
  const was = await still(page); await press(page, 'turn', 'Let it play'); await moved(page, was);
  await expect(ask(page, 'turn')).toBeVisible({ timeout: 30000 }); await press(page, 'turn', /^Take over /); await expect.poll(() => bot(page, cids[0])).toBe(false); await expect(ask(page)).toHaveCount(0);
});

test('an open question survives a reload, asked once; switching to Full auto goes on', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page); await fight(page, cids);
  await expect(ask(page, 'foe')).toBeVisible(); await page.reload(); await app.ready(); await app.nav.toPlay(); if (!await page.locator('#tabledrawer').isVisible()) await page.click('#partybtn');
  await until(page, () => window.__pdTable && window.__pdTable.view().ready); await expect(ask(page, 'foe')).toHaveCount(1, { timeout: 15000 }); await stopped(page, 'foe', 3000);
  let was = await still(page); await choose(page, 'auto'); await expect(ask(page)).toHaveCount(0); await moved(page, was);
  await choose(page, 'big'); await page.waitForTimeout(1500); await expect(ask(page)).toHaveCount(0);   // the foes it went on past are not asked about again
  await sub(page, 'g/down', { key: 'm:Goblin' }); await expect(ask(page, 'fight')).toBeVisible({ timeout: 20000 });
  await page.reload(); await app.ready(); await app.nav.toPlay(); if (!await page.locator('#tabledrawer').isVisible()) await page.click('#partybtn');
  await until(page, () => window.__pdTable && window.__pdTable.view().ready); await expect(ask(page, 'fight')).toHaveCount(1, { timeout: 15000 });
  await choose(page, 'auto'); await expect(ask(page)).toHaveCount(0); await until(page, () => !window.__pdTable.view().game.award);   // the XP is given, as automatic play gives it
});

test('Full auto at a door and a captive: opens and frees by itself; switching mid-question too', async ({ app, page }) => {
  test.setTimeout(150000); const cids = await solo(app, page); await map(page, WALLED('D'));
  await sub(page, 'g/place', { key: 'c:' + cids[0], x: 1, y: 2 }); await sub(page, 'g/loot', { id: 'n1', x: 8, y: 2, kind: 'npc', label: 'Mira (captive)', hp: { cur: 5, max: 8 }, awake: true }); await sub(page, 'g/enc', {});
  await expect(ask(page, 'door')).toBeVisible({ timeout: 30000 }); await choose(page, 'auto');
  await until(page, () => window.__pdTable.view().game.map.cells[2 * 10 + 5] === 'O'); await expect.poll(() => page.evaluate(() => (window.__pdTable.view().game.loot || []).length), { timeout: 30000 }).toBe(0); await expect(ask(page)).toHaveCount(0);
});

test('a table with another person at it asks nothing', async ({ app, page, context }) => {
  test.setTimeout(90000); const { twoPlayers } = await import('./helpers/table.mjs'); const b = await twoPlayers(app, page, context); await createMap(page);
  await sub(page, 'g/place', { key: 'm:Goblin', x: 3, y: 3 }); await sub(page, 'g/enc', {}); await page.waitForTimeout(2500);
  await expect(page.locator('[data-decide]')).toHaveCount(0); await expect(b.locator('[data-decide]')).toHaveCount(0);
  await openSheet(page, 'settings'); await expect(page.locator('select[aria-label="Who decides"]')).toHaveCount(0);
});

// Big moments on a rolled scene: every question is answered with its first button, and the adventure still comes to an end.
test('a rolled scene with its questions answered runs to an end', async ({ app, page }) => {
  test.setTimeout(280000); await solo(app, page, { n: 4 });
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Roll the scene' }).click(); const card = page.locator('#tabledrawer [data-key="sceneroll"]');
  for (const [id, n] of Object.entries({ place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 })) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(n));
  await expect(card.locator('select[aria-label="Who decides"]')).toHaveValue('big'); await shot(page, 'pd466-scene-390x700'); await card.locator('[data-begin]').click();
  const seen = [];
  await expect(async () => {
    // a long chase (a last hero running from a swarm) would outlast the test: after round 6 what is left flees
    await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e && e.phase === 'combat' && e.round > 6) for (const k of e.order.filter(k => k[0] === 'm' && !e.down[k])) t.submit('g/down', { key: k, fled: true }); });
    const told = page.locator('#tabledrawer [data-now] [data-question]').getByRole('button', { name: 'Dismiss', exact: true }); if (await told.count()) await told.first().click({ timeout: 2000 }).catch(() => {});   // a word about a bot's natural 20: it stands where the buttons are
    const q = ask(page); if (await q.count()) { seen.push(await q.first().getAttribute('data-decide')); await q.getByRole('button').first().click({ timeout: 2000 }).catch(() => {}); }
    const wrap = page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Wrap up', exact: true }), next = page.locator('#tabledrawer [data-sheet="wrap"]').getByRole('button', { name: 'Next adventure' });   // PD-465: the next adventure is in Wrap up
    if (!(await next.isVisible()) && await wrap.isVisible()) await wrap.click({ timeout: 2000 }).catch(() => {});
    const done = (await next.count()) + (await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'Next adventure' }).count());
    if (!done) await closeSheet(page);
    expect(done).toBeGreaterThan(0);
  }).toPass({ timeout: 250000, intervals: [1500] });
  console.log('questions asked:', seen.join(' '));
  expect(seen.length).toBeGreaterThan(0);
});

for (const [w, h] of [[320, 640], [1280, 800]]) test(`${w}x${h}: the question fits, and Who decides is in Settings`, async ({ app, page }) => {
  test.setTimeout(90000); const cids = await solo(app, page, { w, h, n: 4 }); await fight(page, cids);
  await expect(ask(page, 'foe')).toBeVisible(); await expect(ask(page, 'foe').getByRole('button')).toHaveCount(2); await shot(page, `pd466-foes-${w}x${h}`); expect(await sideways(page)).toBeLessThanOrEqual(1);
  for (const b of await ask(page, 'foe').getByRole('button').all()) { await expect(b).toBeInViewport({ ratio: 1 }); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40); }
  await press(page, 'foe', 'Fight on'); await page.waitForTimeout(1500); await sub(page, 'g/down', { key: 'm:Goblin' }); await expect(ask(page, 'fight')).toBeVisible({ timeout: 20000 }); await shot(page, `pd466-over-${w}x${h}`); expect(await sideways(page)).toBeLessThanOrEqual(1);
  await openSheet(page, 'settings'); await expect(page.locator('#tabledrawer [data-sheet="settings"] select[aria-label="Who decides"]')).toHaveValue('big'); await shot(page, `pd466-settings-${w}x${h}`); expect(await sideways(page)).toBeLessThanOrEqual(1);
});
