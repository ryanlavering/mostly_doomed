// MD-51 (owner, 2026-12-24): some of the party died and the others go on: a point of deus ex machina brings one back between scenes, or a newcomer joins the fray and takes the place.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { deusOf, deusWhy } from '../src/table/trail.js';
import { newcomerLevel, nearlyXp, timeFor, deadSeats } from '../src/table/deus.js';
import { encode, makeMap } from '../src/map/grid.js';

let S = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++S }, { host: 'dm', isActive: () => true });
const seat = (g, cid, level = 1) => red(g, 'g/seat', { bot: true, card: { cid, name: cid.toUpperCase(), level, hp: { cur: 9, max: 9 }, speed: 30 } });
const enter = g => { g = red(g, 'g/map', { enc: encode(makeMap(12, 12)), label: 'T' }); Object.values(g.cards).forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i }); }); return red(g, 'g/enc'); };
const fought = g => ({ ...g, combats: (g.combats | 0) + 1 }), scene = g => red(fought(enter(g)), 'g/leave'), dead = (g, ...cids) => ({ ...g, dying: Object.fromEntries(cids.map(c => ['c:' + c, { s: 0, f: 3, st: 'dead' }])) });
const start = () => seat(seat(game.init(), 'a'), 'b');

test('@quick three points; one more for every five scenes survived, never more than three; none for a scene without a fight or without survivors', () => {
  let g = start(); expect(deusOf(g)).toEqual({ n: 3, s: 0 }); for (let i = 0; i < 5; i++) g = scene(g); expect(deusOf(g)).toEqual({ n: 3, s: 5 });
  g = red(dead(g, 'a'), 'g/deus', { cid: 'a' }); expect(deusOf(g).n).toBe(2); for (let i = 0; i < 4; i++) g = scene(g); expect(deusOf(g)).toEqual({ n: 2, s: 9 }); g = scene(g); expect(deusOf(g)).toEqual({ n: 3, s: 10 }); expect(g.events.some(e => /one more point of deus ex machina/.test(e.w || ''))).toBe(true);
  expect(deusOf(red(enter(g), 'g/leave')).s).toBe(10); expect(deusOf(red(dead(fought(enter(g)), 'a', 'b'), 'g/leave')).s).toBe(10);
  let off = red(start(), 'g/allowset', { on: false, mile: 'off' }); expect(deusOf(scene(off)).s).toBe(1);
});
test('@quick a point: the DM alone, between fights, for a dead one, while somebody lives, as the house rule has it', () => {
  const g = dead(enter(start()), 'a'), up = red(g, 'g/deus', { cid: 'a' }); expect(up.dying).toEqual({}); expect(up.elog.at(-1)).toBe('A is back from the dead. Do not ask how.'); expect(red(up, 'g/deus', { cid: 'a' })).toBe(up);
  expect(red(g, 'g/deus', { cid: 'a' }, 'p')).toBe(g); expect(red(g, 'g/deus', { cid: 'b' })).toBe(g); const fight = { ...g, enc: { ...g.enc, phase: 'combat', order: ['c:b'], turn: 0, round: 1 } }; expect(deusWhy(fight, 'a')).toBe('After the fight.'); expect(red(fight, 'g/deus', { cid: 'a' })).toBe(fight);
  expect(deusWhy(dead(g, 'a', 'b'), 'a')).toBe(null); expect(deusWhy({ ...g, trail: { ...g.trail, deus: { n: 0, s: 3 } } }, 'a')).toBe('No points left.');
  for (const [rule, why] of [['points', ''], ['new', null], ['none', null]]) expect(deusWhy(red(g, 'g/allowset', { on: false, dead: rule }), 'a')).toBe(why);
});
test('@quick a newcomer takes the seat of the dead one, a scene short of the next level; when they come, and at what level', () => {
  let g = seat(dead(enter(start()), 'a'), 'n', 2); expect(red(g, 'g/recruit', { cid: 'n', for: 'b' }), 'b lives').toBe(g); expect(red(g, 'g/recruit', { cid: 'n', for: 'a' }, 'p')).toBe(g);
  g = red(g, 'g/recruit', { cid: 'n', for: 'a' }); expect(Object.values(g.cards).map(c => c.card.cid)).toEqual(['b', 'n']); expect(g.pos['c:a']).toBeUndefined(); expect(g.dying).toEqual({}); expect(g.trail.by.n).toEqual({ lv: 2, n: 5 }); expect(g.elog.at(-1)).toBe('N comes to take the place of A.');
  g = red(red(fought(g), 'g/place', { key: 'c:n', x: 3, y: 3 }), 'g/leave'); expect(g.trail.by.n.due).toBe(3);
  expect([[], [1, 1], [3, 3, 3], [4, 3, 3], [5, 4]].map(newcomerLevel)).toEqual([1, 1, 2, 2, 4]); expect(nearlyXp(1, [0, 300, 900])).toBe(270); expect(nearlyXp(2, [0, 300, 900])).toBe(840); expect(nearlyXp(3, [0, 300, 900])).toBe(900);
  const e = enter(start()), late = { n: 0, who: ['a'] }, f = r => ({ ...e, enc: { ...e.enc, phase: 'combat', round: r, order: ['c:a'], turn: 0 } }); expect(timeFor(e, late)).toBe(false); expect(timeFor(f(1), late)).toBe(false); expect(timeFor(f(2), late)).toBe(true); expect(timeFor({ ...f(2), halt: true }, late)).toBe(false); expect(timeFor(fought(e), late), 'the fight was short').toBe(true); expect(timeFor(dead(f(2), 'a', 'b'), late)).toBe(false);
  expect(deadSeats(dead(e, 'a')).map(c => c.cid)).toEqual(['a']);
});

/** Three heroes of level 3 on a floor, the first of them dead; `mode`: who decides. */
async function party(app, page, mode) {
  await page.setViewportSize({ width: 390, height: 740 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  for (let i = 0; i < 3; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(async mode => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, pd = window.__pd, cids = window.__cids = Object.values(t.view().game.cards).map(c => c.card.cid); localStorage.setItem('md.table.decide.' + t.meta.roomId, mode); for (const c of cids) pd.charOps.edit(c, { level: 3, xp: 900 });
    t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'Old' }); cids.forEach((c, i) => t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 + i })); t.submit('g/enc', {}); pd.charOps.hp(cids[0], 'damage', 200); t.submit('g/down', { key: 'c:' + cids[0], dead: true }); }, mode);
  await until(page, () => (window.__pdTable.view().game.dying['c:' + window.__cids[0]] || {}).st === 'dead');
}
const state = page => page.evaluate(() => { const g = window.__pdTable.view().game, c = window.__pd.bag.characters.find(x => x.id === window.__cids[0]); return { dying: g.dying, deus: (g.trail || {}).deus, hp: c && c.hp, death: c && c.death }; });
test('before the party moves on the game asks about each of the dead; a point brings them back with half their HP', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'big'); await page.evaluate(async () => { const { askDeus } = await import('/src/table/decide.js'); askDeus(window.__pdTable, window.__pdTable.view().game); });
  const q = page.locator('#tabledrawer [data-decide="deus"]'); await expect(q).toContainText('is dead. Bring them back? 3 points left.'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/deus-ask.png` });
  const b = q.getByRole('button', { name: 'Bring them back (1 point)' }); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); await b.click(); await expect(q).toHaveCount(0);
  await expect.poll(async () => { const s = await state(page); return [Object.keys(s.dying).length, s.deus && s.deus.n, s.hp.cur === Math.floor(s.hp.max / 2)]; }).toEqual([0, 2, true]); await page.waitForTimeout(800); expect(Object.keys((await state(page)).dying)).toEqual([]);
});
for (const mode of ['auto', 'big']) test(`not brought back: a newcomer walks in once the next scene is under way and takes the seat (${mode})`, async ({ app, page }) => {
  test.setTimeout(90000); await party(app, page, mode); await page.evaluate(() => window.__pdTable.submit('g/mode', { pace: 'ludicrous' }));
  await page.evaluate(async () => { const S = await import('/src/table/scenepane.js'), T = await import('/src/map/scenetables.js'), t = window.__pdTable, sub = t.submit.bind(t); window.__when = null; t.submit = (k, d) => { const e = t.view().game.enc, r = sub(k, d); if (k === 'g/recruit') window.__when = { ok: !!r, phase: e.phase, round: e.round }; return r; };
    S.beginScene(t, t.view().game, { ...T.rollAll(), trouble: 1, size: 1, layout: 1, place: 1 }, (await import('/src/rand.js')).mulberry32(5)); });
  if (mode === 'big') { for (let i = 0; i < 60 && !(await page.evaluate(() => window.__when)); i++) { await page.evaluate(() => { const b = document.querySelector('#tabledrawer [data-decide] button.primary'); if (b) b.click(); }); await page.waitForTimeout(500); } }
  await page.waitForFunction(() => window.__when, null, { timeout: 45000 });
  const r = await page.evaluate(() => { const g = window.__pdTable.view().game, c = Object.values(g.cards).find(x => !window.__cids.includes(x.card.cid)), ch = window.__pd.bag.characters.find(x => x.id === c.card.cid); return { when: window.__when, n: Object.keys(g.cards).length, gone: !Object.values(g.cards).some(x => x.card.cid === window.__cids[0]), level: ch.level, xp: ch.xp, temp: !!ch.temporary, on: !!g.pos['c:' + c.card.cid], bot: c.bot, points: ((g.trail || {}).deus || { n: 3 }).n }; });
  expect(r).toMatchObject({ n: 3, gone: true, level: 2, xp: 840, temp: true, on: true, bot: true, points: 3 }); expect(r.when.ok).toBe(true); expect(r.when.phase === 'free' || r.when.round >= 2).toBe(true);
  expect(await page.evaluate(() => window.__pd.bag.characters.some(c => c.id === window.__cids[0])), 'the sheet of the dead one is kept').toBe(true);
});
test('the card of the next scene names the dead at 320 px, and a point can be spent there, in Full auto too', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll'));
  const row = page.locator('#tabledrawer [data-deusrow]'); await expect(row).toContainText('3 points left. Or somebody new turns up early in the next scene.'); const b = row.getByRole('button', { name: /^Bring .* back for 1 point$/ }); await expect(async () => { await b.scrollIntoViewIfNeeded(); expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44); }).toPass();   /* the card is drawn anew while bots play */ expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/deus-card.png` });
  await expect(page.locator('.smem[data-gone]')).toHaveText(/dead$/); await b.click(); await expect(row).toHaveCount(0); await expect(page.locator('.smem[data-gone]')).toHaveCount(0); expect((await state(page)).deus.n).toBe(2);
});
test('a slow press on the scene card lands although the table changes under the finger (MD-61)', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll'));
  const row = page.locator('#tabledrawer [data-deusrow]'), b = row.getByRole('button', { name: /^Bring .* back for 1 point$/ }); await expect(async () => { await b.scrollIntoViewIfNeeded(); await b.hover({ timeout: 1000 }); }).toPass();
  await page.mouse.down(); const same = await b.evaluate(async el => { for (let i = 0; i < 12; i++) { window.__pdTable.emit('state'); await new Promise(r => setTimeout(r, 50)); } return el.isConnected; }); await page.mouse.up();
  expect(same, 'the pressed button is not replaced').toBe(true); await expect(row).toHaveCount(0); expect((await state(page)).deus.n).toBe(2);
  await page.evaluate(() => { document.querySelector('#tabledrawer [data-rollall]').dataset.old = '1'; window.__pdTable.emit('state'); }); await expect(page.locator('#tabledrawer [data-rollall][data-old]'), 'and the card is drawn anew after it').toHaveCount(0);
});
test('a place filled by hand counts as the replacement: nobody else comes for it', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); const r = await page.evaluate(async () => { const P = await import('/src/table/party.js'), D = await import('/src/table/deus.js'), t = window.__pdTable, late = () => JSON.parse(localStorage.getItem('md.table.late.' + t.meta.roomId)), g = () => t.view().game;
    D.awaitNewcomers(t, g()); const before = late().who.length; await P.fillParty(t, { size: 3 }); const dead = D.deadSeats(g()).length; D.awaitNewcomers(t, g()); return { before, dead, late: late(), n: Object.keys(g().cards).length }; });
  expect(r).toEqual({ before: 1, dead: 1, late: null, n: 3 });   // until the scene begins the dead one can still be brought back
});
