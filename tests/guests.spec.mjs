// MD-129 (docs/design/guests.md): guests at a running game. The table never needs a guest.
import { test, expect } from './helpers/app.mjs';
import { until, justMe, randomIntoParty, openTable, ownStorage, openSheet, closeSheet } from './helpers/table.mjs';
import { isSolo } from '../src/table/party.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const on = (s, fn) => { const was = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true }); try { return fn(); } finally { Object.defineProperty(globalThis, 'localStorage', { value: was, configurable: true, writable: true }); } };

test('@quick a Just me table stays one with others here; not on a guest\'s device, not while somebody else is the DM', () => {
  const t = { meta: { roomId: 'r' } }, members = [{ uid: 'dm', me: true }, { uid: 'ben' }], view = (me, dm = null) => ({ me, host: 'dm', members, game: { dm } });
  on(store(), () => {
    expect(isSolo(t, view('dm'))).toBe(false); expect(isSolo(t, view('dm'), true)).toBe(true); expect(isSolo(t, view('dm'))).toBe(true); expect(isSolo(t, view('dm', 'dm'))).toBe(true);
    expect(isSolo(t, view('dm', 'ben'))).toBe(false); expect(isSolo(t, view('dm', 'dm'))).toBe(true);
  });
  on(store(), () => { expect(isSolo(t, view('ben'), true)).toBe(false); expect(isSolo(t, view('ben', 'ben'))).toBe(false); });
});

/* The table's device: a Just me game in Full auto, two bots in an empty hall with another way out. */
async function ownTable(app, page, { bots = 2 } = {}) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await justMe(page);
  for (let i = 0; i < bots; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/mode', { pace: 'fast' }); localStorage.setItem('md.table.decide.' + t.meta.roomId, 'auto'); localStorage.setItem('md.table.eyes.' + t.meta.roomId, 'mode'); });
}
const hall = page => page.evaluate(async () => {
  const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
  loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(24 * 6).fill('o') }), unrevealed: [], secret: [], name: 'Old hall', entries: [{ x: 1, y: 2, name: 'In' }, { x: 22, y: 2, name: 'Out' }] }); t.emit('state');
});
async function setOut(page) {
  await hall(page); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 1 + i })); t.submit('g/enc', {}); });
}
/** A guest's device: no character of its own unless `mine` names one. */
async function guest(page, context, { name = 'Ben', mine = '', size = [390, 700] } = {}) {
  const meta = await page.evaluate(() => window.__pdTable.meta);
  const b = await context.newPage(); await ownStorage(b, 'guest-' + name); await b.setViewportSize({ width: size[0], height: size[1] });
  await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag);
  await b.evaluate(mine => { const o = window.__pd.charOps; for (const c of [...o.list()]) o.remove(c.id); localStorage.removeItem('md.table.cid'); if (mine) localStorage.setItem('md.table.cid', o.create(mine)); }, mine);
  await openTable(b);
  await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta);
  await until(b, () => window.__pdTable.view().ready);
  await b.evaluate(n => window.__pdTable.submit('join', { name: n }), name);
  await until(page, n => window.__pdTable.view().members.some(m => m.name === n), name);
  return b;
}
/** The guest walks out of the Wi-Fi: no goodbye to the table, only the connection ends. */
const vanish = async b => { await b.evaluate(() => window.__pdTable.room.leave()); await b.close(); };
const arrived = page => expect.poll(() => page.evaluate(() => { const g = window.__pdTable.view().game; return !!g.map && g.map.label !== 'Old hall' && Object.keys(g.pos).filter(k => k[0] === 'c').length >= 2 && !!g.enc; }), { timeout: 90000 }).toBe(true);
const stillOwn = page => page.evaluate(async () => { const { isSolo } = await import('/src/table/party.js'), { playsItself } = await import('/src/table/decide.js'), { playerViewOn } = await import('/src/map/layers.js'), t = window.__pdTable; return [isSolo(t, t.view()), playsItself(t), playerViewOn(t)]; });

for (const gone of [false, true]) test(`a Just me game in Full auto goes on ${gone ? 'after a watcher has gone' : 'with a watcher'}, over a scene change, in the party's view`, async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const b = await guest(page, context);
  expect(await b.evaluate(async () => { const { isSolo } = await import('/src/table/party.js'), t = window.__pdTable; return isSolo(t, t.view()); })).toBe(false);
  if (gone) { await vanish(b); await until(page, () => window.__pdTable.view().members.some(m => !m.me && !m.online)); }
  await setOut(page);
  await expect.poll(() => stillOwn(page), { timeout: 8000 }).toEqual([true, true, true]);
  await arrived(page);
  expect(await stillOwn(page)).toEqual([true, true, true]);
});

/* ---- step 2: sitting down and standing up ---- */
import { game } from '../src/table/pd-game.js';
import { visiting, takePlay } from '../src/table/guestpane.js';
import { guestEntry, holdsNone, guestly } from '../src/table/owners.js';

let seq = 0;
const ctx = { host: 'dm', isActive: () => true };
const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++seq, l: seq }, ctx);
const pc = (cid, more = {}) => ({ cid, name: cid[0].toUpperCase() + cid.slice(1), cls: 'Fighter', level: 3, hp: { cur: 9, max: 12 }, speed: 30, ...more });
const table = () => { let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/seat', { card: pc('vex') }); g = red(g, 'g/seat', { card: pc('rook') }); return red(g, 'g/own', { on: true }); };
const entry = (g, cid) => Object.entries(g.cards).find(([, c]) => c.card.cid === cid);

test('@quick a guest takes a hero a bot plays and gives it back: the place, the token and the HP stay, and at no time is it nobody\'s', () => {
  const g = table(), sat = red(g, 'g/sit', { cid: 'vex', who: 'Ben' }, 'ben');
  expect(entry(sat, 'vex')[0]).toBe('ben'); expect(entry(sat, 'vex')[1]).toMatchObject({ guest: true, away: false, card: { hp: { cur: 9 } } });
  expect(entry(sat, 'vex')[1].seat).toBeUndefined(); expect(entry(sat, 'vex')[1].bot).toBeUndefined(); expect(Object.keys(sat.cards)).toEqual(['ben', 'bot:rook']); expect(sat.elog.at(-1)).toBe('Ben takes over Vex.');
  for (const [a, d] of [['ben', { cid: 'vex' }], ['dm', { cid: 'vex' }]]) { const back = red(sat, 'g/stand', d, a); expect(entry(back, 'vex')).toMatchObject(['bot:vex', { seat: true, bot: true, away: false }]); expect(entry(back, 'vex')[1].guest).toBeUndefined(); expect(Object.keys(back.cards)).toEqual(['bot:vex', 'bot:rook']); }
  expect(red(sat, 'g/stand', { cid: 'vex' }, 'cy')).toBe(sat);   // not somebody else's
  expect(red(sat, 'g/sit', { cid: 'vex' }, 'cy')).toBe(sat);   // the first has it
  expect(red(sat, 'g/sit', { cid: 'rook' }, 'ben')).toBe(sat);   // one hero each
  const left = game.onLeave(sat, 'ben', ctx); expect(entry(left, 'vex')).toMatchObject(['bot:vex', { seat: true, bot: true, away: false }]);
});

test('@quick no hero for a guest where the table does not run itself, where its person plays it by hand, when it is dead, or for the DM', () => {
  const g = table();
  const off = red(g, 'g/own', { on: false }); expect('own' in off).toBe(false); expect(red(off, 'g/sit', { cid: 'vex' }, 'ben')).toBe(off);
  expect(red(g, 'g/own', { on: false }, 'ben')).toBe(g);
  const byHand = red(g, 'g/autoplay', { cid: 'vex', on: false }); expect(red(byHand, 'g/sit', { cid: 'vex' }, 'ben')).toBe(byHand);
  const dead = { ...g, dying: { 'c:vex': { st: 'dead' } } }; expect(red(dead, 'g/sit', { cid: 'vex' }, 'ben')).toBe(dead);
  expect(red(g, 'g/sit', { cid: 'vex' }, 'dm')).toBe(g); expect(red(g, 'g/sit', { cid: 'nobody' }, 'ben')).toBe(g);
});

test('@quick the guest\'s card does not push the hero out, stays a guest\'s, and nobody can claim it; their own character still goes away with them', () => {
  const sat = red(table(), 'g/sit', { cid: 'vex' }, 'ben');
  expect(red(sat, 'g/card', { card: pc('thorn') }, 'ben')).toBe(sat);
  const hurt = red(sat, 'g/card', { card: pc('vex', { hp: { cur: 2, max: 12 } }) }, 'ben'); expect(hurt.cards.ben).toMatchObject({ guest: true, card: { hp: { cur: 2 } } });
  expect(red(sat, 'g/claim', { cid: 'vex' }, 'cy')).toBe(sat);
  expect(guestEntry(sat, 'ben').card.cid).toBe('vex'); expect(holdsNone(sat, 'ben')).toBe(false); expect(holdsNone(sat, 'cy')).toBe(true);
  const own = red(table(), 'g/card', { card: pc('thorn') }, 'ben'); expect(game.onLeave(own, 'ben', ctx).cards.ben).toMatchObject({ away: true });
  expect(red(own, 'g/sit', { cid: 'vex' }, 'ben')).toBe(own);
});

test('@quick the sheet that visits has nobody\'s notes and is marked; only what play changes comes home', () => {
  const sheet = { id: 'vex', name: 'Vex', system: '5e', level: 3, xp: 10, hp: { max: 12, cur: 9 }, notes: 'the DM: he is the traitor', public: true, temporary: { room: 'x', at: 1, since: 0 }, items: [{ id: 'p', name: 'Potion', type: 'potion', uses: 1 }], conditions: ['Prone'], purse: { gp: 4 } };
  const v = visiting(sheet, 5, 'r'); expect(v.notes).toBeUndefined(); expect(v.public).toBeUndefined(); expect(v.temporary).toMatchObject({ visit: true, room: 'r' });
  const home = structuredClone(sheet), back = { ...v, name: 'Hacked', level: 20, xp: 60, hp: { max: 999, cur: 500 }, items: [], conditions: undefined, purse: { gp: 9 }, notes: 'mine' };
  delete back.conditions;
  expect(takePlay(home, back)).toBe(true);
  expect(home).toMatchObject({ name: 'Vex', level: 3, xp: 60, hp: { max: 12, cur: 12 }, items: [], purse: { gp: 9 }, notes: 'the DM: he is the traitor', public: true }); expect(home.conditions).toBeUndefined();
  expect(takePlay(home, { ...back, id: 'rook' })).toBe(false);
});

const gcard = p => p.locator('#tabledrawer [data-guest]');
const vexOf = page => page.evaluate(() => { const g = window.__pdTable.view().game; return Object.entries(g.cards).map(([id, c]) => [id.startsWith('bot:') ? 'bot' : 'member', c.card.cid, !!c.bot, !!c.guest, c.card.hp.cur]); });
const heroes = page => page.evaluate(() => Object.values(window.__pdTable.view().game.cards).map(c => c.card.cid));
const visitsOn = p => p.evaluate(() => window.__pd.charOps.list().filter(c => c.temporary && c.temporary.visit).map(c => c.id));
const held = (page, cid) => page.evaluate(cid => { const c = Object.values(window.__pdTable.view().game.cards).find(c => c.card.cid === cid); return c.guest ? 'guest' : c.bot ? 'bot' : 'nobody'; }, cid);
/** Every state either device sees: the hero is a bot's or a guest's whose sheet is there. */
const watchGap = (b, cid) => b.evaluate(cid => { const t = window.__pdTable; window.__gap = []; t.on('state', () => { const c = Object.values(t.view().game.cards || {}).find(c => c.card.cid === cid); if (c && c.guest && !window.__pd.charOps.find(cid)) window.__gap.push('no sheet'); if (c && !c.guest && !c.bot) window.__gap.push('nobody'); }); }, cid);
const fits = (p, sel) => p.locator(sel).evaluate(n => [...n.querySelectorAll('button')].map(b => [b.getBoundingClientRect().height >= 44, parseFloat(getComputedStyle(b).fontSize) >= 14, b.scrollWidth <= b.clientWidth + 1]).flat().every(Boolean) && document.querySelector('#tabledrawer').scrollWidth <= document.querySelector('#tabledrawer').clientWidth + 1);

for (const size of [[390, 700], [320, 640]]) test(`${size.join('x')}: a guest joins in, the hero and its sheet go to their device and back, and Leave the table gives it to the bots`, async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const [cid] = await heroes(page);
  await page.evaluate(cid => { window.__pd.charOps.edit(cid, { notes: 'DM only: secretly a spy' }); window.__pd.save(); }, cid);
  const b = await guest(page, context, { size }); await watchGap(b, cid);
  await expect(gcard(b)).toContainText('You are watching. Join in?');
  await expect(b.locator('#tabledrawer [data-home]')).not.toContainText(/The players wait|wait for the DM/);
  await expect(gcard(b).locator('[data-sit]')).toHaveCount(2); await expect(gcard(b).locator(`[data-sit="${cid}"]`)).toContainText(/Play .+ 1 · \d+\/\d+ HP/);
  expect(await fits(b, '#tabledrawer [data-guest]')).toBe(true); await b.screenshot({ path: `test-results/shots/md129-card-${size[0]}.png` });
  await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await until(page, cid => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === cid && c.guest), cid);
  await expect(gcard(b)).toHaveCount(0);
  expect(await visitsOn(b)).toEqual([cid]); expect(await b.evaluate(cid => window.__pd.charOps.find(cid).notes, cid)).toBeUndefined();
  expect(await b.evaluate(() => window.__pd.charOps.list().filter(c => !c.temporary).length)).toBe(0);   // nothing to keep in their bag
  // play on the guest's device comes home to the table's sheet
  await b.evaluate(cid => { const o = window.__pd.charOps, c = o.find(cid); o.edit(cid, { hp: { ...c.hp, cur: 1 }, purse: { gp: 77 } }); window.__pd.save(); }, cid);
  await expect.poll(() => page.evaluate(cid => { const c = window.__pd.charOps.find(cid); return [c.hp.cur, (c.purse || {}).gp, c.notes]; }, cid)).toEqual([1, 77, 'DM only: secretly a spy']);
  await until(page, cid => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === cid && c.card.hp.cur === 1), cid);
  await openSheet(b, 'menu'); const out = b.locator('#tabledrawer [data-leavetable]');
  await expect(out).toContainText('goes back to the bots'); expect((await out.boundingBox()).height).toBeGreaterThanOrEqual(44); await b.screenshot({ path: `test-results/shots/md129-leave-${size[0]}.png` });
  expect(await b.evaluate(() => window.__gap)).toEqual([]);
  await out.click();
  await until(page, cid => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === cid && c.seat && c.bot), cid);
  await expect.poll(() => visitsOn(b)).toEqual([]);
  expect(await page.evaluate(cid => window.__pd.charOps.find(cid).hp.cur, cid)).toBe(1);
});

test('a guest who vanishes gives the hero back after 20 seconds, with the HP it had; a second guest cannot take a hero that is held', async ({ app, page, context }) => {
  test.setTimeout(180000); await ownTable(app, page);
  const [cid, other] = await heroes(page);
  const b = await guest(page, context); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  const c = await guest(page, context, { name: 'Cy' });
  await expect(gcard(c).locator('[data-sit]')).toHaveCount(1); await expect(gcard(c).locator(`[data-sit="${other}"]`)).toBeVisible();
  await gcard(c).getByRole('button', { name: 'Just watch' }).click(); await expect(gcard(c)).toHaveCount(0);
  const chip = c.locator('#tabledrawer [data-joinchip]'); expect((await chip.boundingBox()).height).toBeGreaterThanOrEqual(44); await chip.click(); await expect(gcard(c)).toBeVisible();
  await b.evaluate(cid => { const o = window.__pd.charOps, x = o.find(cid); o.edit(cid, { hp: { ...x.hp, cur: 2 } }); window.__pd.save(); }, cid);
  await until(page, cid => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === cid && c.card.hp.cur === 2), cid);
  const from = Date.now(); await vanish(b);
  await page.waitForTimeout(8000); expect(await held(page, cid)).toBe('guest');
  await expect.poll(() => held(page, cid), { timeout: 30000 }).toBe('bot');
  expect(Date.now() - from).toBeGreaterThanOrEqual(19000);
  expect(await page.evaluate(cid => window.__pd.charOps.find(cid).hp.cur, cid)).toBe(2);
});

test('the table goes on by itself while a guest holds a hero and does nothing: a scene change with the guest\'s hero along', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const [cid] = await heroes(page);
  const b = await guest(page, context); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  await setOut(page); await arrived(page);
  expect(await stillOwn(page)).toEqual([true, true, true]);
  expect(await page.evaluate(cid => !!window.__pdTable.view().game.pos['c:' + cid], cid)).toBe(true);
});

test('a guest brings their own: a random one joins the party, and leaving takes it away', async ({ app, page, context }) => {
  test.setTimeout(120000); await ownTable(app, page);
  const b = await guest(page, context);
  await gcard(b).getByRole('button', { name: 'Bring my own' }).click(); await expect(gcard(b)).toContainText('at the next scene');
  expect(await fits(b, '#tabledrawer [data-guest]')).toBe(true);
  await gcard(b).getByRole('button', { name: 'A random one' }).click();
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 3);
  await expect(gcard(b)).toHaveCount(0);
  await openSheet(b, 'menu'); await b.locator('#tabledrawer [data-leavetable]').click();
  await until(page, () => Object.values(window.__pdTable.view().game.cards).filter(c => !c.away).length === 2);
});

test('a hero picked before joining sits down as a copy from the first moment, never as the hero at home', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  await until(page, () => window.__pdTable.view().game.own === true);   // nobody else is here yet
  await page.evaluate(() => { const seen = window.__seen = new Set(); setInterval(() => { for (const c of Object.values(window.__pdTable.view().game.cards)) if (c.card.name === 'Thorn') seen.add(c.card.cid); }, 5); });
  await guest(page, context, { mine: 'Thorn' });
  await until(page, () => window.__seen.size > 0); await page.waitForTimeout(2500);
  const ids = await page.evaluate(() => [...window.__seen]); expect(ids).toHaveLength(1); expect(ids[0]).toContain('-at-');
});

test('a guest who brought a character and vanishes takes it along, off the board too', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const b = await guest(page, context, { mine: 'Thorn' });
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn'));
  await setOut(page); const placed = () => page.evaluate(() => { const g = window.__pdTable.view().game, c = Object.values(g.cards).find(c => c.card.name === 'Thorn'); return [!c.away, !!g.pos['c:' + c.card.cid]]; });
  await expect.poll(placed).toEqual([true, true]);
  await vanish(b);
  await expect.poll(placed, { timeout: 40000 }).toEqual([false, false]);
  await arrived(page);
});

test('@quick a character a guest brought is a guest\'s too: the table does not wait for it, and it goes with them', () => {
  const brought = red(table(), 'g/card', { card: pc('thorn') }, 'ben');
  expect(guestly(brought, brought.cards.ben)).toBe(true); const off = red(brought, 'g/own', { on: false }); expect(guestly(off, off.cards.ben)).toBe(false);   // a game with friends: a player like any other
  expect(guestly(brought, brought.cards['bot:vex'])).toBe(false);
  const mine = red(table(), 'g/card', { card: pc('thorn') }, 'dm'); expect(guestly({ ...mine, dm: 'dm' }, mine.cards.dm)).toBe(false);
  const gone = red(brought, 'g/stand', { cid: 'thorn' }, 'dm'); expect(gone.cards.ben).toMatchObject({ away: true }); expect(gone.elog.at(-1)).toBe('Thorn has left.');
  expect(red(brought, 'g/stand', { cid: 'thorn' }, 'cy')).toBe(brought);
});

/* ---- step 3: nobody waits long ---- */
import { asksOf, stepClock, limitOf } from '../src/table/guestclock.js';
import { standInOf } from '../src/table/standin.js';

/** A fight with `cid` up. */
const fight = (g, cid, more = {}) => ({ ...g, pos: { 'c:vex': { x: 1, y: 1, sz: 1 }, 'c:rook': { x: 1, y: 2, sz: 1 } }, enc: { phase: 'combat', round: 1, turn: 0, order: ['c:' + cid, 'c:rook'], down: {}, acts: {} }, ...more });

test('@quick what waits for a guest: the turn, a death save, a save, a reaction, a check, a vote; nothing for a bot, and nothing in a game with friends', () => {
  const sat = red(table(), 'g/sit', { cid: 'vex' }, 'ben'), kinds = g => asksOf(g).map(a => a.kind);
  expect(kinds(fight(sat, 'vex'))).toEqual(['turn']); expect(kinds(fight(sat, 'rook'))).toEqual([]); expect(kinds(sat)).toEqual([]);
  expect(kinds(fight(sat, 'vex', { dying: { 'c:vex': { st: 'dying', due: true, s: 0, f: 0 } } }))).toEqual(['dsave']);
  expect(kinds(fight(sat, 'rook', { tpl: [{ id: 't', save: 'dex', dc: 12, hits: ['c:vex'], saves: {} }], oa: [{ id: 'o', reactor: 'c:vex', tid: 100 }], conc: [{ id: 'k', key: 'c:vex', dc: 10 }], tries: [{ id: 'y', key: 'c:vex', st: 'roll' }], exams: [{ id: 'x', key: 'c:vex', st: 'roll' }] }))).toEqual(['save', 'conc', 'oa', 'try', 'exam']);
  expect(kinds(fight(sat, 'vex', { flight: { n: 1, downs: 1, st: 'ask', votes: {}, at: { x: 1, y: 1 } } }))).toEqual(['vote']);
  const { own: _o, ...friends } = fight(sat, 'vex'); expect(asksOf(friends)).toEqual([]);
  expect(asksOf(fight(table(), 'vex'))).toEqual([]);
});

test('@quick the clock: the limit, a sign restarts it, a pause stops it, two in a row give the hero back, a brought character is left alone until its guest acts', () => {
  const ask = n => ({ tag: 'turn:' + n }), limit = 45000;
  let r = {}, o; const at = (now, a, more = {}) => { o = stepClock(r, a, { now, limit, ...more }); r = o.r; return [o.act, o.left]; };
  expect(at(0, ask(1))).toEqual(['', 45000]); expect(at(44000, ask(1))).toEqual(['', 1000]);
  expect(at(44500, ask(1), { sign: 44400 })).toEqual(['', 45000]);   // a tap
  expect(at(100000, ask(1), { sign: 44400, hold: true })).toEqual(['', null]); expect(at(101000, ask(1), { sign: 44400 })).toEqual(['', 44000]);   // the pause took none of it
  expect(at(145000, ask(1), { sign: 44400 })).toEqual(['settle', null]); expect(at(146000, ask(1), { sign: 44400 })).toEqual(['', null]);   // once
  expect(at(156000, ask(1), { sign: 44400 })).toEqual(['settle', null]); expect(r.misses).toBe(1);   // it did not take: again, not a second miss
  expect(at(157000, ask(2), { sign: 44400 })).toEqual(['', 45000]); expect(at(202000, ask(2), { sign: 44400 })).toEqual(['stand', null]);
  r = {}; at(0, ask(1), { brought: true }); expect(at(45000, ask(1), { brought: true })).toEqual(['settle', null]); at(46000, ask(2), { brought: true }); expect(at(91000, ask(2), { brought: true })).toEqual(['settle', null]); expect(r.lax).toBe(true);
  at(92000, ask(3), { brought: true }); expect(at(93500, ask(3), { brought: true })).toEqual(['settle', null]);   // nothing waits any more
  expect(at(94000, ask(4), { brought: true, sign: 93900 })).toEqual(['', 45000]); expect(r.lax).toBe(false);
  r = {}; expect(at(0, ask(1), { limit: Infinity })).toEqual(['', null]); expect(at(1e9, ask(1), { limit: Infinity })).toEqual(['', null]);
});

test('@quick the limit is a house rule; the table may vote for a guest\'s hero; nobody stands in at a table that runs itself', () => {
  expect([{}, { allow: { guests: 'short' } }, { allow: { guests: 'long' } }, { allow: { guests: 'none' } }].map(limitOf)).toEqual([45000, 30000, 120000, Infinity]);
  const g = red(table(), 'g/sit', { cid: 'vex' }, 'ben'), vote = { ...fight(g, 'vex'), flight: { n: 1, downs: 1, st: 'ask', votes: {}, at: { x: 1, y: 1 }, out: [], left: [] } };
  expect(red(vote, 'g/flightvote', { v: 'stand', keys: ['c:vex'] }).flight.votes['c:vex']).toBe('stand');
  expect(red(vote, 'g/flightvote', { v: 'stand', keys: ['c:vex'] }, 'cy').flight.votes['c:vex']).toBeUndefined();
  const who = standInOf('dm', 'dm', ['dm', 'ben']); expect(who).toBe('ben');
  expect(red(g, 'g/dm', { to: 'ben', standin: true }, 'ben').dm).toBe('dm');
});

/* A short limit on the table's device; a goblin across the hall, so there is a fight. */
const limit = (page, ms) => page.evaluate(ms => localStorage.setItem('md.table.guestms', String(ms)), ms);
const startFight = async page => {
  await hall(page); await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; Object.values(t.view().game.cards).forEach((c, i) => t.submit('g/place', { key: 'c:' + c.card.cid, x: 2, y: 1 + i })); t.submit('g/place', { key: 'm:Ogre 1', x: 20, y: 3 }); t.submit('g/enc', {}); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
};
const gameOf = page => page.evaluate(() => window.__pdTable.view().game);
const myTurn = (page, cid) => until(page, cid => { const g = window.__pdTable.view().game, e = g.enc; return !!e && e.phase === 'combat' && e.order[e.turn] === 'c:' + cid; }, cid);
const turnOver = (page, cid) => expect.poll(() => page.evaluate(cid => { const e = window.__pdTable.view().game.enc; return !e || e.phase !== 'combat' || e.order[e.turn] !== 'c:' + cid; }, cid), { timeout: 30000 }).toBe(true);
const warnOn = b => b.locator('#tabledrawer .guestwarn');
/** The goblin cannot hurt anybody: the fight goes on as long as the test does. */
const harmless = page => page.evaluate(() => setInterval(() => { const t = window.__pdTable, g = t.view().game; for (const [k, x] of Object.entries(g.dying || {})) if (x) t.submit('g/revive', { key: k }); }, 500));

for (const size of [[390, 700], [320, 640]]) test(`${size.join('x')}: the guest is warned, the table plays the turn, a tap restarts the wait, two in a row give the hero back and the guest may take it again`, async ({ app, page, context }) => {
  test.setTimeout(180000); await ownTable(app, page, { bots: 2 });
  const [cid] = await heroes(page);
  const b = await guest(page, context, { size }); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  await limit(page, 8000); await startFight(page); await harmless(page);
  await myTurn(page, cid); const from = Date.now();
  await expect(warnOn(b)).toContainText(/The table plays for you in \d s/, { timeout: 15000 });
  expect(await fits(b, '#tabledrawer .guestwarn')).toBe(true); await b.screenshot({ path: `test-results/shots/md129-warn-${size[0]}.png` });
  await warnOn(b).getByRole('button', { name: 'I am here' }).click(); await expect(warnOn(b)).toHaveCount(0);
  await page.waitForTimeout(3000); expect(await page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.order[e.turn]; })).toBe('c:' + cid);   // the wait began again
  await turnOver(page, cid); expect(Date.now() - from).toBeGreaterThanOrEqual(10000);
  expect(await held(page, cid)).toBe('guest');
  await myTurn(page, cid);
  await expect.poll(() => held(page, cid), { timeout: 30000 }).toBe('bot');
  await expect(gcard(b)).toContainText('The bots took over while you were away.');
  await expect(warnOn(b)).toHaveCount(0); await expect.poll(() => fits(b, '#tabledrawer [data-guest]'), { timeout: 3000 }).toBe(true); await b.screenshot({ path: `test-results/shots/md129-took-${size[0]}.png` });
  await limit(page, 60000); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
});

test('a pause stops the clock; the person at the table gives the hero back from its card', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const [cid] = await heroes(page);
  const b = await guest(page, context); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  await limit(page, 6000); await startFight(page); await harmless(page); await myTurn(page, cid);
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));
  await until(page, () => !!window.__pdTable.view().game.halt);
  await page.waitForTimeout(9000); expect((await gameOf(page)).enc.order[(await gameOf(page)).enc.turn]).toBe('c:' + cid); expect(await held(page, cid)).toBe('guest');
  await page.evaluate(async cid => { const { openSheet } = await import('/src/table/sheets.js'); openSheet('member', 'c:' + cid); }, cid); const back = page.locator('#tabledrawer [data-giveback]');
  await expect(back).toHaveText('Give back to the bots'); expect((await back.boundingBox()).height).toBeGreaterThanOrEqual(44); await back.click();
  await expect.poll(() => held(page, cid)).toBe('bot');
  await expect(gcard(b)).toContainText('gave');
  await expect.poll(() => visitsOn(b)).toEqual([]);
});

test('a brought character is waited for twice, then not until its guest acts; the hero of one who only asks gets the DM\'s answer at once', async ({ app, page, context }) => {
  test.setTimeout(180000); await ownTable(app, page, { bots: 1 });
  const b = await guest(page, context, { mine: 'Thorn' });
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(c => c.card.name === 'Thorn' && /-at-/.test(c.card.cid)));   // MD-258: a copy of Thorn
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => c.card.name === 'Thorn').card.cid);
  await limit(page, 5000); await startFight(page); await harmless(page);
  await myTurn(page, cid); await turnOver(page, cid); await myTurn(page, cid); await turnOver(page, cid);
  await expect(warnOn(b)).toContainText('The table stopped waiting for you.');
  await myTurn(page, cid); const from = Date.now(); await turnOver(page, cid); expect(Date.now() - from).toBeLessThan(4500);
  await warnOn(b).getByRole('button', { name: 'I am here' }).click();
  await limit(page, 60000); await expect(warnOn(b)).toHaveCount(0);
  await myTurn(page, cid);
  await b.evaluate(cid => window.__pdTable.submit('g/try', { key: 'c:' + cid, text: 'I try stealth past the ogre' }), cid);
  await expect.poll(async () => ((await gameOf(page)).tries || []).map(x => [x.st, x.skill, x.dc])).toEqual([['roll', 'stealth', 15]]);
  await limit(page, 4000);
  await expect.poll(async () => ((await gameOf(page)).tries || []).map(x => x.st), { timeout: 30000 }).toEqual(['told']);
});

test('the table is away: a guest is told so and is not offered to run it', async ({ app, page, context }) => {
  test.setTimeout(120000); await ownTable(app, page);
  const b = await guest(page, context);
  await b.evaluate(() => { window.__pdAwayMs = 1000; }); await until(b, () => !!window.__pdTable.view().game.own);
  await vanish(page);
  await expect(b.locator('#tabledrawer [data-standin="table"]')).toContainText('The table is away. The game goes on when it is back.', { timeout: 20000 });
  await expect(b.locator('#tabledrawer [data-standin="table"] button')).toHaveCount(0);
});

/* ---- step 4: the door ---- */
const doorSwitch = page => page.locator('#tabledrawer input[aria-label="Let guests in"]');
/** The code a camera would read off a QR on screen. */
const scan = (page, sel) => page.evaluate(async sel => {
  const c = document.querySelector(sel); if (!c) return '';
  const { decodeBlob } = await import('/lib/game_table/src/qr.js'), text = await decodeBlob(await new Promise(r => c.toBlob(r))); return text || '';
}, sel);
const secretOf = text => JSON.parse(atob(text.slice(text.indexOf('TBL1.') + 5).replace(/-/g, '+').replace(/_/g, '/'))).l;
const PEOPLE = '#tabledrawer [data-door] canvas', SIDE = '#tabledrawer [data-doorside] canvas';
async function knocker(page, context, name) {
  const b = await context.newPage(); await ownStorage(b, 'guest-' + name); await b.setViewportSize({ width: 390, height: 700 });
  await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag); await openTable(b); return b;
}
const knock = (b, code, name, ms = 15000) => b.evaluate(([code, name, ms]) => window.__pdTable.join(code, name, { timeoutMs: ms }).then(() => 'in', e => String(e.message)), [code, name, ms]);
/** Only one of the two places holds a code at 390 px: the People sheet. */
const code = async (page, sel = PEOPLE) => { let text = ''; await expect.poll(async () => (text = await scan(page, sel))).toContain('TBL1.'); return text; };

test('the door: off at the start; on, whoever has the code is in without a question; off, the code is dead; a new code each time', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  await openSheet(page, 'people'); const box = doorSwitch(page);
  await expect(box).not.toBeChecked(); await expect(page.locator(PEOPLE)).toHaveCount(0);
  await box.check(); await expect(page.locator('#tabledrawer [data-doorwarn]')).toHaveText('Anyone with this code can walk in.');
  await expect(page.locator('#tabledrawer [data-doorlan]')).toContainText('localhost'); await expect(page.locator('#tabledrawer .lanbox input')).toBeVisible();
  const first = await code(page);
  expect((await box.evaluate(n => n.closest('label').getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#tabledrawer [data-door]').evaluate(n => n.scrollIntoView()); await page.screenshot({ path: 'test-results/shots/md129-door-390.png' });
  await expect(page.locator('#tabledrawer [data-doorside]')).toBeHidden();   // on a phone it is only in People
  await page.evaluate(() => { navigator.clipboard.writeText = async s => { window.__copied = s; }; }); await page.locator('#tabledrawer [data-doorcopy]').click(); await expect.poll(() => page.evaluate(() => (window.__copied || '').split('#')[1])).toBe(String(first).split('#').pop());   // the link carries the same code
  const b = await knocker(page, context, 'Ben');
  expect(await knock(b, first, 'Ben')).toBe('in');
  await until(page, () => window.__pdTable.view().members.some(m => m.name === 'Ben'));
  await expect(page.locator('.modal', { hasText: 'Join request' })).toHaveCount(0);
  await expect(gcard(b)).toContainText('You are watching. Join in?');
  // nothing of the door is in the shared log
  expect(await page.evaluate(s => JSON.stringify([...window.__pdTable.ops.values()]).includes(s), secretOf(first))).toBe(false);
  await box.uncheck(); await expect(page.locator(PEOPLE)).toHaveCount(0);
  const c = await knocker(page, context, 'Cy');
  expect(await knock(c, first, 'Cy', 6000)).toMatch(/declined|Nobody confirmed/);   // the closing lobby may still be there to say no
  await box.check(); const second = await code(page); expect(secretOf(second)).not.toBe(secretOf(first));
});

test('the door stays open: a new code when the old one runs out, after the network was away, and after a reload', async ({ app, page }) => {
  test.setTimeout(120000); await ownTable(app, page);
  await openSheet(page, 'people'); await doorSwitch(page).check();
  const a = secretOf(await code(page)), next = was => expect.poll(async () => { const t = await scan(page, PEOPLE); return !!t && secretOf(t) !== was; }, { timeout: 20000 }).toBe(true);
  await page.evaluate(() => { window.__pdTable.lobbyTtlMs = 5000; }); await next(a);
  await page.evaluate(() => { window.__pdTable.lobbyTtlMs = 900000; }); const c = secretOf(await code(page));
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); await next(c);
  const d = secretOf(await code(page));
  await page.reload(); await page.waitForFunction(() => window.__pd && window.__pd.bag); await openTable(page);
  await until(page, () => window.__pdTable.view().ready);
  await openSheet(page, 'people'); await expect(doorSwitch(page)).toBeChecked(); await next(d);
});

test('1280x800: the code stands beside the map while the door is open, over neither the map nor a button', async ({ app, page }) => {
  test.setTimeout(120000); await ownTable(app, page); await hall(page); await page.setViewportSize({ width: 1280, height: 800 });
  await openSheet(page, 'people'); await doorSwitch(page).check(); await code(page); await closeSheet(page);
  const side = page.locator('#tabledrawer [data-doorside]');
  await expect(side).toBeVisible(); await expect(side).toContainText('Scan to join'); await expect(side).toContainText('Anyone with this code can walk in.');
  await code(page, SIDE);
  const [mapBox, sideBox] = [await page.locator('#tabledrawer .hmap').boundingBox(), await side.boundingBox()];
  expect(sideBox.x).toBeGreaterThanOrEqual(mapBox.x + mapBox.width - 1); expect(sideBox.y).toBeLessThan(mapBox.y + mapBox.height / 2);   // beside it
  const over = await page.evaluate(() => {
    const d = document.querySelector('#tabledrawer [data-doorside]').getBoundingClientRect(), hit = r => r.width && r.height && r.left < d.right - 1 && r.right > d.left + 1 && r.top < d.bottom - 1 && r.bottom > d.top + 1;
    return [...document.querySelectorAll('#tabledrawer .hmap, #tabledrawer [data-home] button, #tabledrawer [data-home] select')].filter(n => !n.closest('[data-doorside]') && n.offsetParent && hit(n.getBoundingClientRect())).map(n => n.className + ' ' + n.textContent.slice(0, 20));
  });
  expect(over).toEqual([]);
  await page.screenshot({ path: 'test-results/shots/md129-door-1280.png' });
  await openSheet(page, 'people'); await doorSwitch(page).uncheck(); await closeSheet(page); await expect(side).toHaveCount(0);
});

/* ---- step 5: orders by guests ---- */
import { guestMay } from '../src/table/orders.js';
import { makeMap } from '../src/map/grid.js';

test('@quick a guest holding a hero may call an order, not the way out: one for each in a round, the last counts, the log says who', () => {
  const sat = red(table(), 'g/sit', { cid: 'vex' }, 'ben'), map = makeMap(24, 6, 'o');
  const g = { ...sat, map, pos: { 'c:vex': { x: 1, y: 1, sz: 1 }, 'c:rook': { x: 1, y: 2, sz: 1 }, 'm:Orc 1': { x: 9, y: 1, sz: 1 }, 'm:Orc 2': { x: 9, y: 3, sz: 1 } }, enc: { phase: 'combat', n: 1, round: 1, turn: 0, order: ['c:vex', 'c:rook', 'm:Orc 1'], down: {}, acts: {}, queue: [] } };
  expect([guestMay(g, 'ben'), guestMay(g, 'cy'), guestMay(g, 'dm'), guestMay({ ...g, own: false }, 'ben')]).toEqual([true, false, false, false]);
  const call = (g, d, a = 'ben') => red(g, 'g/order', { who: 'Ben', ...d }, a);
  const one = call(g, { k: 'foe', key: 'm:Orc 1' }); expect(one.orders).toMatchObject({ foe: 'm:Orc 1', weigh: ['foe'] }); expect(one.elog.at(-1)).toBe('Ben calls: all on Orc 1.');
  const two = call(one, { k: 'stand' }); expect(two.orders).toMatchObject({ will: 'stand', weigh: ['will'] }); expect(two.orders.foe).toBeUndefined();   // the last one counts
  expect(call(g, { k: 'foe', key: 'm:Orc 1' }, 'cy')).toBe(g); expect(call(g, { k: 'way', dir: 'e' })).toBe(g); expect(call(g, { k: 'off' })).toBe(g); expect(call({ ...g, halt: true }, { k: 'stand' }).orders).toBeFalsy();
  const mine = red(g, 'g/order', { k: 'stand' }); expect(call(mine, { k: 'foe', key: 'm:Orc 2' }).orders).toMatchObject({ will: 'stand', foe: 'm:Orc 2' });   // the table's person's stays
  const weighed = red(one, 'g/order', { k: 'heard', what: 'foe', deaf: ['c:rook', 'm:Orc 1'] }); expect(weighed.orders.weigh).toEqual([]);
  expect(red(one, 'g/order', { k: 'heard', what: 'foe', deaf: [] }, 'ben')).toBe(one);
  const flee = call(g, { k: 'flee' }); expect(flee.orders.will).toBe('flee'); expect(flee.flight).toBeFalsy();
  expect(red(flee, 'g/order', { k: 'heard', what: 'will', x: 23, y: 2, dir: 'e' }).flight).toMatchObject({ st: 'flee', at: { x: 23, y: 2 } });
  const stuck = red(flee, 'g/order', { k: 'heard', what: 'will' }); expect(stuck.orders).toBeFalsy(); expect(stuck.elog.at(-1)).toBe('There is no way out they know of.');
  const free = { ...g, enc: { ...g.enc, phase: 'free', round: 0 } }; expect(call(free, { k: 'pin', x: 20, y: 2 }).orders.go).toEqual({ k: 'pin', x: 20, y: 2 }); expect(call(free, { k: 'stand' })).toBe(free);
});

for (const size of [[390, 700], [320, 640]]) test(`${size.join('x')}: a guest's ⚑ calls a target and a stand; the log says who`, async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const [cid] = await heroes(page);
  const b = await guest(page, context, { size }); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  await limit(page, 600000); await startFight(page); await harmless(page);
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await page.evaluate(() => window.__pdTable.submit('g/pause', { on: false }));
  const chip = b.locator('#tabledrawer [data-orderchip] select');
  await expect(chip).toBeVisible(); await expect(b.locator('#tabledrawer [data-viewchip]')).toBeHidden();
  expect((await b.locator('#tabledrawer [data-orderchip]').boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await chip.locator('option').allTextContents()).not.toContain('Take the order back');
  await chip.selectOption('m:Ogre 1');
  await until(page, () => (window.__pdTable.view().game.orders || {}).foe === 'm:Ogre 1' && !(window.__pdTable.view().game.orders.weigh || []).length);
  await chip.selectOption('stand');
  await until(page, () => (window.__pdTable.view().game.orders || {}).will === 'stand');
  expect(await page.evaluate(() => [window.__pdTable.view().game.orders.foe, window.__pdTable.view().game.elog.filter(l => l.startsWith('Ben calls'))])).toEqual([undefined, ['Ben calls: all on Ogre 1.', 'Ben calls: stand and fight.']]);
  expect(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('between fights a guest taps a square and calls "Explore here"; the ways out are not offered', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page);
  const [cid] = await heroes(page);
  const b = await guest(page, context); await gcard(b).locator(`[data-sit="${cid}"]`).click();
  await expect.poll(() => held(page, cid)).toBe('guest');
  await page.evaluate(() => window.__pdTable.submit('g/allowset', { heed: 'all' }));
  await setOut(page); await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'free');
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true }));   // the bots stand still while the guest looks
  await page.evaluate(() => window.__pdTable.submit('g/pause', { on: false }));
  await expect(b.locator('#tabledrawer [data-orderchip] option', { hasText: /Leave|Take the way|Go / })).toHaveCount(0);
  await expect(b.locator('#tabledrawer canvas[data-map]')).not.toHaveAttribute('data-fitting', '');
  const box = await b.locator('#tabledrawer canvas[data-map]').boundingBox(), w = 24, h = 6;
  await b.mouse.click(box.x + 5.5 * box.width / w, box.y + 3.5 * box.height / h);
  await b.locator('#tabledrawer .abtns').getByRole('button', { name: 'Explore here' }).click();
  await until(page, () => window.__pdTable.view().game.elog.some(l => l === 'Ben calls: explore over there.'));
});

test('@quick at a table that runs itself nobody can aim at their own side; in a game with friends the DM is asked as before', async () => {
  const { ruleOf, denyWhy, cleanAllow } = await import('../src/table/allow.js'), g = { allow: cleanAllow({}), enc: { phase: 'combat' } };
  expect(ruleOf(g, 'friend')).toBe('wait'); expect(ruleOf({ ...g, own: true }, 'friend')).toBe('deny'); expect(denyWhy({ ...g, own: true }, 'friend')).toContain('your own side'); expect(ruleOf({ ...g, own: true }, 'attack')).toBe(ruleOf(g, 'attack'));
});
test('damage to a guest\'s hero counts without a tap, and "Give back" in the top line gives the hero to the bots', async ({ app, page, context }) => {
  test.setTimeout(150000); await ownTable(app, page); await setOut(page); const [cid] = await heroes(page);
  const b = await guest(page, context); await gcard(b).locator(`[data-sit="${cid}"]`).click(); await until(page, c => Object.values(window.__pdTable.view().game.cards).some(x => x.guest && x.card.cid === c), cid);
  const hp = p => p.evaluate(c => Object.values(window.__pdTable.view().game.cards).find(x => x.card.cid === c).card.hp.cur, cid), was = await hp(page);
  await page.evaluate(c => window.__pdTable.submit('g/fx', { key: 'c:' + c, dmg: 3, label: 'A falling brick' }), cid);
  await expect.poll(() => hp(page)).toBe(was - 3); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.fx.length)).toBe(0); await expect(b.locator('[data-key="fx"]')).toHaveCount(0);
  await b.locator('#tabledrawer [data-take]').click(); await until(page, c => Object.values(window.__pdTable.view().game.cards).some(x => x.seat && x.bot && x.card.cid === c), cid); expect(await hp(page)).toBe(was - 3); await expect(gcard(b)).toContainText('Join in?');
});
test('@quick a table with its door open keeps the screen on, asks again when the browser let go, and lets it sleep when the door is shut', async () => {
  const { tickAwake } = await import('../src/table/awake.js'); let asked = 0, last = null; const nav = { wakeLock: { request: async () => { asked++; return last = { released: false, release: async () => { last.released = true; } }; } } }, rest = () => new Promise(r => setTimeout(r));
  tickAwake(false, nav, 1000); expect(asked).toBe(0); tickAwake(true, nav, 1000); tickAwake(true, nav, 1100); await rest(); tickAwake(true, nav, 1200); expect(asked).toBe(1);
  last.released = true; tickAwake(true, nav, 2000); expect(asked).toBe(1); tickAwake(true, nav, 12000); await rest(); expect(asked).toBe(2); tickAwake(false, nav, 12100); expect(last.released).toBe(true); tickAwake(true, {}, 13000);
});
