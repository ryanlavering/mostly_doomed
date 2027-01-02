// MD-51 (owner, 2026-12-24): some of the party died and the others go on: a point of deus ex machina brings one back between scenes, or a newcomer joins the fray and takes the place.
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty, until } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { deusOf, deusWhy, leftDead } from '../src/table/trail.js';
import { newcomerLevel, nearlyXp, timeFor, deadSeats, roundChance, COMES, START_POINTS } from '../src/table/deus.js';
import { TOUGH } from '../src/map/scene.js';
import { encode, makeMap } from '../src/map/grid.js';

let S = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++S }, { host: 'dm', isActive: () => true });
const seat = (g, cid, level = 1) => red(g, 'g/seat', { bot: true, card: { cid, name: cid.toUpperCase(), level, hp: { cur: 9, max: 9 }, speed: 30 } });
const enter = g => { g = red(g, 'g/map', { enc: encode(makeMap(12, 12)), label: 'T' }); Object.values(g.cards).forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 + i }); }); return red(g, 'g/enc'); };
const won = g => red({ ...g, combats: (g.combats | 0) + 1, pos: { ...g.pos, 'm:Orc': { x: 9, y: 9 } }, enc: { ...g.enc, phase: 'combat', order: [...Object.keys(g.pos).filter(k => k[0] === 'c'), 'm:Orc'], turn: 0, round: 1, init: {}, acts: {}, down: {}, queue: [], stance: {} } }, 'g/down', { key: 'm:Orc' }), scene = g => red(won(enter(g)), 'g/leave'), dead = (g, ...cids) => ({ ...g, dying: Object.fromEntries(cids.map(c => ['c:' + c, { s: 0, f: 3, st: 'dead' }])) });
const fought = g => ({ ...g, combats: (g.combats | 0) + 1 });
const start = () => seat(seat(game.init(), 'a'), 'b');

test('@quick MD-168: three points for the whole game: no fight won ever adds one', () => {
  let g = start(); expect(deusOf(g)).toEqual({ n: 3 }); for (let i = 0; i < 5; i++) g = scene(g); expect(deusOf(g).n).toBe(3);
  g = red(dead(g, 'a'), 'g/deus', { cid: 'a' }); expect(deusOf(g).n).toBe(2); for (let i = 0; i < 11; i++) g = scene(g); expect(deusOf(g).n).toBe(2); expect(g.events.some(e => /deus ex machina/.test(e.w || ''))).toBe(false);
  let old = { ...g, trail: { ...g.trail, deus: { n: 1, s: 4 } } }; old = scene(old); expect(deusOf(old).n, 'a game saved before the change').toBe(1); expect(deusOf(red(dead(old, 'a'), 'g/deus', { cid: 'a' })).n).toBe(0);
});
test('@quick a point: the DM alone, between fights, for a dead one, while somebody lives, as the house rule has it', () => {
  const g = dead(enter(start()), 'a'), up = red(g, 'g/deus', { cid: 'a' }); expect(up.dying).toEqual({}); expect(up.elog.at(-1)).toBe('A is back from the dead. Do not ask how.'); expect(red(up, 'g/deus', { cid: 'a' })).toBe(up);
  expect(red(g, 'g/deus', { cid: 'a' }, 'p')).toBe(g); expect(red(g, 'g/deus', { cid: 'b' })).toBe(g); const fight = { ...g, enc: { ...g.enc, phase: 'combat', order: ['c:b'], turn: 0, round: 1 } }; expect(deusWhy(fight, 'a')).toBe('After the fight.'); expect(red(fight, 'g/deus', { cid: 'a' })).toBe(fight);
  expect(deusWhy(dead(g, 'a', 'b'), 'a')).toBe(null); expect(deusWhy({ ...g, trail: { ...g.trail, deus: { n: 0, s: 3 } } }, 'a')).toBe('No points left.');
  for (const [rule, why] of [['points', ''], ['new', null], ['none', null]]) expect(deusWhy(red(g, 'g/allowset', { on: false, dead: rule }), 'a')).toBe(why);
});
test('@quick a newcomer takes the seat of the dead one, a fight short of the next level; when they come, and at what level', () => {
  let g = seat(dead(enter(start()), 'a'), 'n', 2); expect(red(g, 'g/recruit', { cid: 'n', for: 'b' }), 'b lives').toBe(g); expect(red(g, 'g/recruit', { cid: 'n', for: 'a' }, 'p')).toBe(g);
  g = red(g, 'g/recruit', { cid: 'n', for: 'a' }); expect(Object.values(g.cards).map(c => c.card.cid)).toEqual(['b', 'n']); expect(g.pos['c:a']).toBeUndefined(); expect(g.dying).toEqual({}); expect(g.trail.by.n).toEqual({ lv: 2, n: 5 }); expect(g.elog.at(-1)).toBe('N comes to take the place of A.');
  g = won(red(g, 'g/place', { key: 'c:n', x: 3, y: 3 })); expect(g.trail.by.n.due).toBe(3);
  expect([[], [1, 1], [3, 3, 3], [4, 3, 3], [5, 4]].map(newcomerLevel)).toEqual([1, 1, 2, 2, 4]); expect(nearlyXp(1, [0, 300, 900])).toBe(270); expect(nearlyXp(2, [0, 300, 900])).toBe(840); expect(nearlyXp(3, [0, 300, 900])).toBe(900);
  const e = enter(start()), late = { who: ['a'] }, f = (r, x = e) => ({ ...x, enc: { ...x.enc, phase: 'combat', round: r, order: ['c:a'], turn: 0 } }); expect(timeFor(e, late), 'no fight').toBe(false); expect(timeFor(f(1), late)).toBe(false); expect(timeFor(f(2), late)).toBe(true); expect(timeFor({ ...f(2), halt: true }, late)).toBe(false); expect(timeFor(fought(e), late), 'the fight is over').toBe(false); expect(timeFor(dead(f(2), 'a', 'b'), late)).toBe(false);
  const done = { ...late, done: [0, 3] }; expect([2, 3, 4].map(r => timeFor(f(r), done)), 'one roll a round, none again after an undo').toEqual([false, false, true]); expect(timeFor(f(2, fought(e)), done), 'the next fight').toBe(true);
  expect(deadSeats(dead(e, 'a')).map(c => c.cid)).toEqual(['a']);
});
test('@quick MD-80: the chance of a newcomer within three rounds goes from half at the lowest danger to a tenth at doomed', () => {
  expect(Object.keys(COMES)).toEqual(Object.keys(TOUGH)); const in3 = m => +(1 - (1 - roundChance(m)) ** 3).toFixed(6); expect(Object.keys(TOUGH).map(in3)).toEqual([.5, .4, .3, .2, .1]); expect(roundChance('easy')).toBeCloseTo(.206, 3); expect(roundChance('doomed')).toBeCloseTo(.035, 3);
});

test('@quick MD-81: the points a game begins with go by the danger: 3, 3, 2, 1, 0; set once, by the DM', () => {
  expect(Object.keys(TOUGH).map(k => START_POINTS[k])).toEqual([3, 3, 2, 1, 0]); const g = dead(enter(start()), 'a'), none = red(g, 'g/deus', { start: 0 });
  expect(deusOf(none)).toEqual({ n: 0 }); expect(deusWhy(none, 'a')).toBe('No points left.'); expect(red(none, 'g/deus', { start: 3 }), 'once').toBe(none); expect(red(g, 'g/deus', { start: 2 }, 'p')).toBe(g);
  for (const bad of [4, -1, 1.5, '2', null]) expect(red(g, 'g/deus', { start: bad })).toBe(g);
  let on = red(start(), 'g/deus', { start: 0 }); for (let i = 0; i < 5; i++) on = scene(on); expect(deusOf(on), 'none are earned').toEqual({ n: 0 });
});
test('@quick MD-226: one whose place was taken can be brought back too: by the DM, with a point, after the fight; and only once', () => {
  let g = dead(enter(start()), 'a'); g = { ...g, tally: { maps: 0, won: 0, ran: 0, foes: 0, back: 0, neu: 0, who: {}, lost: [{ cid: 'a', nm: 'A', by: '', at: 'T' }] } }; expect(leftDead(g), 'still has the seat').toEqual([]);
  g = red(seat(g, 'n', 2), 'g/recruit', { cid: 'n', for: 'a' }); expect(leftDead(g).map(x => x.cid)).toEqual(['a']); expect(deusWhy(g, 'a')).toBe(''); expect(deusWhy(g, 'x')).toBe(null); expect(red(g, 'g/deus', { cid: 'a' }, 'p')).toBe(g);
  expect(deusWhy({ ...g, enc: { ...g.enc, phase: 'combat', order: ['c:b'], turn: 0, round: 1 } }, 'a')).toBe('After the fight.'); expect(deusWhy({ ...g, trail: { ...g.trail, deus: { n: 0 } } }, 'a')).toBe('No points left.'); expect(deusWhy(red(g, 'g/allowset', { on: false, dead: 'new' }), 'a')).toBe(null);
  const up = red(g, 'g/deus', { cid: 'a' }); expect(deusOf(up).n).toBe(2); expect(up.elog.at(-1)).toBe('A was not as dead as your medicine check said.'); expect(up.tally).toMatchObject({ lost: [], back: 1 }); expect(red(up, 'g/deus', { cid: 'a' })).toBe(up);
});
test('MD-81: a game that begins at doomed has no points, and an easier danger later gives none', async ({ app, page }) => {
  test.setTimeout(60000); await page.addInitScript(() => { if (!localStorage.getItem('md.table.tough')) localStorage.setItem('md.table.tough', 'doomed'); }); await party(app, page, 'manual');
  await until(page, () => ((window.__pdTable.view().game.trail || {}).deus || {}).n === 0); await page.evaluate(() => { localStorage.setItem('md.table.tough', 'easy'); window.__pdTable.emit('state'); }); await page.waitForTimeout(500); expect((await state(page)).deus.n).toBe(0);
  await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll')); const row = page.locator('#tabledrawer [data-deusrow]'); await expect(row).toContainText('Somebody new may turn up in a later fight.'); await expect(row.getByRole('button')).toHaveCount(0);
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
  const q = page.locator('#tabledrawer [data-decide="deus"]'); await expect(q).toContainText('is dead. Bring them back? 2 points left.'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/deus-ask.png` });
  const b = q.getByRole('button', { name: 'Bring them back (1 point)' }); await expect.poll(() => b.evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); await b.click(); await expect(q).toHaveCount(0);
  await expect.poll(async () => { const s = await state(page); return [Object.keys(s.dying).length, s.deus && s.deus.n, s.hp.cur === Math.floor(s.hp.max / 2)]; }).toEqual([0, 1, true]); await page.waitForTimeout(800); expect(Object.keys((await state(page)).dying)).toEqual([]);
});
test('MD-80: one roll a round in a fight: a bad one brings nobody, a good one brings a newcomer who takes the seat, one at a time', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'manual');
  const r = await page.evaluate(async () => { const D = await import('/src/table/deus.js'), t = window.__pdTable, pd = window.__pd, [a, b, c] = window.__cids, g = () => t.view().game, key = 'md.table.late.' + t.meta.roomId, late = () => JSON.parse(localStorage.getItem(key)), out = {};
    pd.charOps.hp(b, 'damage', 200); t.submit('g/down', { key: 'c:' + b, dead: true }); D.awaitNewcomers(t, g()); out.waiting = late().who.length;
    let rolls = 0; const luck = v => () => { rolls++; return v; }, st = r => { const x = g(); return { ...x, enc: { ...x.enc, phase: 'combat', round: r, order: ['c:' + c], turn: 0 } }; }, tick = (r, v) => D.tickNewcomers(t, st(r), true, luck(v)), seats = () => Object.values(g().cards).map(x => x.card.cid);
    await tick(1, 0); out.at = !!late().at; await tick(1, 0); out.first = rolls; await tick(2, .99); await tick(2, 0); out.second = rolls; out.nobody = seats().length === 3 && seats().includes(a);
    await tick(3, 0); const s = seats(), id = s.find(x => !window.__cids.includes(x)), ch = pd.bag.characters.find(x => x.id === id), card = Object.values(g().cards).find(x => x.card.cid === id);
    out.one = { n: s.length, a: s.includes(a), b: s.includes(b), level: ch.level, xp: ch.xp, temp: !!ch.temporary, on: !!g().pos['c:' + id], bot: !!card.bot, left: late().who.length, kept: pd.bag.characters.some(x => x.id === a) };
    await tick(4, 0); out.both = [seats().length, seats().includes(b), late()]; return out; });
  expect(r).toEqual({ waiting: 2, at: true, first: 0, second: 1, nobody: true, one: { n: 3, a: false, b: true, level: 2, xp: 840, temp: true, on: true, bot: true, left: 1, kept: true }, both: [3, false, null] });
});
test('the card of the next scene names the dead at 320 px, and a point can be spent there, in Full auto too', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll'));
  const row = page.locator('#tabledrawer [data-deusrow]'); await expect(row).toContainText('2 points left. Or somebody new may turn up in a later fight.'); const b = row.getByRole('button', { name: /^Bring .* back for 1 point$/ }); await expect(async () => { await b.scrollIntoViewIfNeeded(); await expect.poll(() => b.evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); }).toPass();   /* the card is drawn anew while bots play */ expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/deus-card.png` });
  await expect(page.locator('.smem[data-gone]')).toHaveText(/dead$/); await b.click(); await expect(row).toHaveCount(0); await expect(page.locator('.smem[data-gone]')).toHaveCount(0); expect((await state(page)).deus.n).toBe(1);
});
test('MD-164: the points show in the corner of the map; the score sheet says what they do and brings a dead one back, in Full auto too', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); const d = page.locator('#tabledrawer'), chip = d.locator('[data-tally]'), box = d.locator('[data-deusbox]'); await until(page, () => !!(window.__pdTable.view().game.trail || {}).deus); const n = (await state(page)).deus.n; expect(n).toBeGreaterThan(0);
  await expect(chip).toHaveAttribute('aria-label', new RegExp(`, ${n} points? of deus ex machina\\. Open the score sheet$`)); await expect(chip.locator('[data-gi="star"]')).toBeVisible();
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); await expect.poll(async () => { const r = await chip.boundingBox(); return !!r && r.height >= 44 && r.x >= 0 && r.x + r.width <= width; }).toBe(true); }
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await expect(async () => { const veil = d.locator('.hactveil'); if (await veil.isVisible()) await veil.click({ timeout: 1000 }); await chip.click({ timeout: 1000 }); await expect(box).toBeVisible({ timeout: 1000 }); }).toPass();   /* the game may just have asked about the dead: look at the map first */ await expect(box).toContainText(`${n} point${n === 1 ? '' : 's'} left`); await expect(box).toContainText('brings one dead hero back'); await page.screenshot({ path: 'test-results/shots/deus-score.png' });
  await box.getByRole('button', { name: /^Bring .* back for 1 point$/ }).click(); await expect.poll(async () => (await state(page)).deus.n).toBe(n - 1); expect((await state(page)).dying).toEqual({}); await expect(box.getByRole('button')).toHaveCount(0); await expect(box).toHaveAttribute('data-deusbox', String(n - 1));
});
test('a slow press on the scene card lands although the table changes under the finger (MD-61)', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('roll'));
  const row = page.locator('#tabledrawer [data-deusrow]'), b = row.getByRole('button', { name: /^Bring .* back for 1 point$/ });
  await page.waitForFunction(() => !!(window.__pdTable.view().game.trail || {}).deus);   // the points a game begins with are there
  // MD-267: rows still come in above it in the first moments and push it down: the finger goes down once it has stayed put and is under the pointer
  const top = () => b.evaluate(x => x.getBoundingClientRect().top); await expect(async () => { await b.scrollIntoViewIfNeeded({ timeout: 1000 }); const y = await top(); await page.waitForTimeout(700); expect(await top()).toBe(y); await b.hover({ timeout: 1000 }); expect(await b.evaluate(x => x.matches(':hover'))).toBe(true); }).toPass();
  await page.mouse.down(); const same = await b.evaluate(async el => { for (let i = 0; i < 12; i++) { window.__pdTable.emit('state'); await new Promise(r => setTimeout(r, 50)); } return el.isConnected; }); await page.mouse.up();
  expect(same, 'the pressed button is not replaced').toBe(true); await expect(row).toHaveCount(0); expect((await state(page)).deus.n).toBe(1);
  await page.evaluate(() => { document.querySelector('#tabledrawer [data-rollall]').dataset.old = '1'; window.__pdTable.emit('state'); }); await expect(page.locator('#tabledrawer [data-rollall][data-old]'), 'and the card is drawn anew after it').toHaveCount(0);
});
test('a place filled by hand counts as the replacement: nobody else comes for it', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'auto'); const r = await page.evaluate(async () => { const P = await import('/src/table/party.js'), D = await import('/src/table/deus.js'), t = window.__pdTable, late = () => JSON.parse(localStorage.getItem('md.table.late.' + t.meta.roomId)), g = () => t.view().game;
    D.awaitNewcomers(t, g()); const before = late().who.length; await P.fillParty(t, { size: 3 }); const dead = D.deadSeats(g()).length; D.awaitNewcomers(t, g()); return { before, dead, late: late(), n: Object.keys(g().cards).length }; });
  expect(r).toEqual({ before: 1, dead: 1, late: null, n: 3 });   // until the scene begins the dead one can still be brought back
});
test('MD-168: Full auto stops and asks once when a hero has died and a point is left; Leave them holds in the next scene too, and nothing is asked without points', async ({ app, page }) => {
  test.setTimeout(90000); await party(app, page, 'auto'); const q = page.locator('#tabledrawer [data-decide="deus"]'), waits = () => page.evaluate(async () => (await import('/src/table/decide.js')).waits(window.__pdTable));
  await expect(q).toBeVisible(); await expect(q).toContainText('is dead. Bring them back? 2 points left.'); expect(await waits()).toBe(true);
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); for (const b of await q.getByRole('button').all()) await expect.poll(() => b.evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  await page.screenshot({ path: 'test-results/shots/deus-auto.png' }); await expect(q.locator('[data-tie]')).toHaveText(/^Moving on in \d+: $/); await q.getByRole('button', { name: 'Pause' }).click(); await page.waitForTimeout(1500); await expect(q.locator('[data-tie]')).toHaveText('Paused. ');
  await q.getByRole('button', { name: 'Leave them' }).click(); await expect(q).toHaveCount(0); expect(await waits()).toBe(false); expect((await state(page)).deus.n).toBe(2);
  await page.evaluate(async () => { (await import('/src/table/decide.js')).newScene(window.__pdTable); window.__pdTable.emit('state'); }); await page.waitForTimeout(700); await expect(q).toHaveCount(0);
  const again = (n, i = 1) => page.evaluate(([n, i]) => { const t = window.__pdTable, c = window.__cids[i]; if (n === 0) while (((t.view().game.trail || {}).deus || {}).n > 0) { const d = window.__cids[0]; t.submit('g/deus', { cid: d }); t.submit('g/down', { key: 'c:' + d, dead: true }); } window.__pd.charOps.hp(c, 'damage', 200); t.submit('g/down', { key: 'c:' + c, dead: true }); }, [n, i]);
  await again(1); await expect(q, 'another death is another question').toHaveCount(1); await q.getByRole('button', { name: 'Bring them back (1 point)' }).click(); await expect.poll(async () => (await state(page)).deus.n).toBe(1); await expect(q).toHaveCount(0);
  await again(1); await expect(q, 'and so is the same hero dying again').toHaveCount(1); await q.getByRole('button', { name: 'Leave them' }).click();
  await again(0, 0); await page.waitForTimeout(700); expect((await state(page)).deus.n).toBe(0); await expect(q).toHaveCount(0); expect(await waits()).toBe(false);
});
test('MD-169: nobody answers in ten seconds: the dead are left and the game moves on; the star still brings them back; switched off, nothing is asked', async ({ app, page }) => {
  test.setTimeout(90000); await party(app, page, 'auto'); const q = page.locator('#tabledrawer [data-decide="deus"]'); await expect(q).toBeVisible(); await expect(q).toHaveCount(0, { timeout: 20000 }); expect((await state(page)).deus.n).toBe(2);
  await page.evaluate(() => { localStorage.setItem('md.table.tiebreak', '0'); const t = window.__pdTable, c = window.__cids[1]; window.__pd.charOps.hp(c, 'damage', 200); t.submit('g/down', { key: 'c:' + c, dead: true }); }); await page.waitForTimeout(1500); await expect(q).toHaveCount(0);
  await page.locator('#tabledrawer [data-tally]').click(); await page.locator('#tabledrawer [data-deusbox]').getByRole('button', { name: /^Bring .* back for 1 point$/ }).first().click(); await expect.poll(async () => (await state(page)).deus.n).toBe(1);
});

for (const how of ['replaced', 'left']) test(`MD-226: a hero left for dead (${how}) catches up in a later place: the star, one point, their old level, in by the way the party came, with a word to say`, async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'manual'); await until(page, () => !!(window.__pdTable.view().game.trail || {}).deus); const n = (await state(page)).deus.n;
  await page.evaluate(async how => { const { encode, makeMap } = await import('/src/map/grid.js'), D = await import('/src/table/deus.js'), P = await import('/src/table/party.js'), t = window.__pdTable, pd = window.__pd, [a, b, c] = window.__cids;
    if (how === 'replaced') P.unseat(t, a); t.submit('g/leave', {}); t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'New' }); for (const k of [b, c]) pd.charOps.edit(k, { level: 4, xp: 2700 });
    [b, c].forEach((k, i) => t.submit('g/place', { key: 'c:' + k, x: 1, y: 1 + i })); D.tickPoints(t, t.view().game, true); [b, c].forEach((k, i) => t.submit('g/place', { key: 'c:' + k, x: 10, y: 7 + i })); t.submit('g/enc', { calm: true }); }, how);
  await page.waitForTimeout(900); await page.setViewportSize({ width: 320, height: 700 }); await page.locator('#tabledrawer [data-tally]').click(); const box = page.locator('#tabledrawer [data-deusbox]'), row = box.locator('[data-deusrow]'); await expect(row).toHaveCount(1); if (how === 'replaced') await expect(row).toContainText(/was left for dead: Old\..*Comes back at level 3\./);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/left-${how}.png` });
  const b = row.getByRole('button', { name: /^Bring .* back for 1 point$/ }); expect(await b.evaluate(x => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44); await b.click(); await expect(row).toHaveCount(0);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === window.__cids[0] && c.card.hp.cur > 0));
  const r = await page.evaluate(() => { const g = window.__pdTable.view().game, id = window.__cids[0], ch = window.__pd.bag.characters.find(c => c.id === id), card = Object.values(g.cards).filter(c => c.card.cid === id); return { seats: card.length, level: card[0] && card[0].card.level, pos: g.pos['c:' + id], hp: ch.hp.cur === Math.floor(ch.hp.max / 2), up: card[0] && card[0].card.hp.cur > 0, dead: !!(ch.death && ch.death.f >= 3), dying: g.dying, n: g.trail.deus.n, say: (g.events.find(e => /catches up/.test(e.w || '')) || {}).say, log: g.elog.slice(-2) }; });
  expect(r).toMatchObject({ seats: 1, level: 3, hp: true, up: true, dead: false, dying: {}, n: n - 1, say: { t: expect.stringMatching(/\w/) } }); expect(Math.max(Math.abs(r.pos.x - 1), Math.abs(r.pos.y - 1)), 'where the party came in').toBeLessThanOrEqual(1); expect(r.log.join(' ')).toMatch(/not as dead as your medicine check said\. .* catches up with the party after many wrong turns\./);
  await page.keyboard.press('Escape'); await page.waitForTimeout(700); expect((await state(page)).dying).toEqual({}); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/late-${how}.png` });
});
test('MD-295: brought back after their place was taken: in for the longest dead; with nobody dead one too many, until somebody dies for good', async ({ app, page }) => {
  test.setTimeout(60000); await party(app, page, 'manual');
  const r = await page.evaluate(async () => { const D = await import('/src/table/deus.js'), t = window.__pdTable, pd = window.__pd, [a, b, c] = window.__cids, g = () => t.view().game, late = () => JSON.parse(localStorage.getItem('md.table.late.' + t.meta.roomId)), out = {};
    const names = () => Object.values(g().cards).filter(x => !x.away).map(x => x.card.cid).map(x => ({ [a]: 'a', [b]: 'b', [c]: 'c' })[x] || 'new').sort().join(' '), die = x => { pd.charOps.hp(x, 'damage', 200); t.submit('g/down', { key: 'c:' + x, dead: true }); }, st = n => { const x = g(); return { ...x, enc: { ...x.enc, phase: 'combat', round: n, order: ['c:' + c], turn: 0 } }; };
    D.awaitNewcomers(t, g()); await D.tickNewcomers(t, st(1), true, () => 0); await D.tickNewcomers(t, st(2), true, () => 0); out.taken = names();
    die(b); D.awaitNewcomers(t, g()); out.waits = late().who.length; out.a = D.spendDeus(t, a); out.forB = [names(), late(), D.overOf(t)];
    out.b = D.spendDeus(t, b); out.more = [names(), D.overOf(t)];
    die(c); D.awaitNewcomers(t, g()); out.back = [names(), late(), D.overOf(t)];
    die(a); D.awaitNewcomers(t, g()); out.next = [names(), late().who.length, D.overOf(t)]; return out; });
  expect(r).toEqual({ taken: 'b c new', waits: 1, a: true, forB: ['a c new', null, 0], b: true, more: ['a b c new', 1], back: ['a b new', null, 0], next: ['a b new', 1, 0] });
});
