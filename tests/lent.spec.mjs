// MD-258 (docs/design/lent-characters.md): a guest's own hero plays as a copy; what comes home, and the dream.
import { test, expect } from './helpers/app.mjs';
import { until, justMe, randomIntoParty, openTable, ownStorage } from './helpers/table.mjs';
import { makeStays, settingOut, copyId, STAYS_KEY } from '../src/staying.js';
import { fromFile } from '../src/game/backup.js';
import { stayTags } from '../src/game/homecoming.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const HERO = { id: 'mira', name: 'Mira', system: '5e', class: 'Fighter', level: 5, xp: 7000, hp: { max: 40, cur: 3 }, stats: {}, items: [{ id: 'w', name: 'Wand', type: 'generic', uses: 1, usesMax: 7, recharge: 'long', equipped: false }], purse: { gp: 100 }, notes: 'secret', conditions: ['Poisoned'], slots: { used: { 1: 2 } }, log: [] };
function world() { const bag = { characters: [JSON.parse(JSON.stringify(HERO))] }, storage = store(), log = [], S = makeStays({ getBag: () => bag, save() {}, storage, ops: () => ({ event: (id, type, text) => { log.push(text); } }) }), at = r => storage.setItem('md.game_table/v1', JSON.stringify({ meta: { roomId: r } })), of = id => bag.characters.find(c => c.id === id); return { bag, storage, S, at, of, log }; }

test('@quick a copy sets out rested and without the margin notes; its id is its own, short, and the same each time', () => {
  const c = settingOut(HERO); expect(c).toMatchObject({ hp: { max: 40, cur: 40 }, slots: {}, log: [] }); expect(c.items[0].uses).toBe(7); for (const k of ['notes', 'conditions']) expect(k in c).toBe(false);
  expect(copyId('mira', 'r1')).toBe(copyId('mira', 'r1')); expect(copyId('mira', 'r1')).not.toBe(copyId('mira', 'r2')); const long = copyId('x'.repeat(60), 'r'); expect(long.length).toBeLessThanOrEqual(30); expect(long).toMatch(/^[\w-]+$/); expect(copyId('x'.repeat(60), 'r')).not.toBe(copyId('x'.repeat(61), 'r'));
});
test('@quick two stays one after the other: home is untouched meanwhile, both come home, nothing twice, and Undo', () => {
  const { bag, S, at, of, log, storage } = world(); at('A'); const a = S.begin('mira', 'A', { table: 'Ben', won: 4 }); expect(S.begin('mira', 'A')).toBe(a); expect(bag.characters).toHaveLength(2); expect(of(a).temporary).toMatchObject({ visit: true, home: 'mira' });
  Object.assign(of(a), { xp: 7500, purse: { gp: 150 }, hp: { max: 40, cur: 1 } }); S.tell('A', { won: 6 }); expect(S.sweep('A')).toBe(false); expect(of('mira')).toEqual(HERO);
  at('B'); expect(S.sweep()).toBe(true); expect(bag.characters).toHaveLength(1); const b = S.begin('mira', 'B', { table: 'Ann' }); of(b).xp = 7100; storage.removeItem('md.game_table/v1'); S.sweep();
  const l = S.back(); expect(l.map(s => [s.table, s.fights, s.lines.map(x => x.text)])).toEqual([['Ben', 2, ['500 XP', '50 gp earned']], ['Ann', 0, ['100 XP']]]);
  S.settle(l[1].id); S.settle(l[0].id, ['xp']); expect(of('mira')).toEqual({ ...HERO, xp: 7600 }); expect(log).toEqual(['Back from Ann\'s table: 100 XP', 'Back from Ben\'s table: 500 XP']); expect(S.back()).toEqual([]); expect(storage.getItem(STAYS_KEY)).toBeNull(); expect(S.settle(l[0].id)).toBeNull();
  expect(S.mayUndo()).toBe(true); S.undo(); expect(of('mira').xp).toBe(7100); expect(S.back()).toHaveLength(1); S.settle(l[0].id); of('mira').xp++; expect(S.mayUndo()).toBe(false);
});
test('@quick death there is a dream: no gain and no loss; dead at home stays dead; the dead do not set out; a deleted hero can be kept', () => {
  const w = world(), { S, at, of, bag } = w; at('A'); const a = S.begin('mira', 'A', { table: 'Ben' }); Object.assign(of(a), { xp: 9999, purse: {}, items: [] }); S.tell('A', { dead: x => x === a }); expect(S.begin('mira', 'A')).toBe(''); at('B'); S.sweep();
  const [s] = S.back(); expect(s).toMatchObject({ dream: true, lines: [] }); S.settle(s.id); expect(of('mira')).toEqual(HERO); expect(w.log).toEqual(['Dreamt of dying at Ben\'s table']);
  const b = S.begin('mira', 'B'); of(b).xp = 7200; of('mira').death = { s: 0, f: 3 }; at('C'); S.sweep(); const [d] = S.back(); expect(d.dead).toBe(true); S.settle(d.id); expect(of('mira')).toMatchObject({ xp: 7200, death: { f: 3 } }); expect(S.begin('mira', 'C')).toBe('');
  delete of('mira').death; const c = S.begin('mira', 'C'); of(c).xp = 8000; at('D'); S.sweep(); bag.characters = []; const [n] = S.back(); expect(n.home).toBeNull(); expect(S.settle(n.id)).toBeNull(); const id = S.adopt(n.id); expect(of(id)).toMatchObject({ id: 'mira', xp: 8000, name: 'Mira' }); expect(of(id).temporary).toBeUndefined(); expect(S.back()).toEqual([]);
});

/* ---- in the page ---- */
async function visit(app, page, context) {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); for (let i = 0; i < 2; i++) { await randomIntoParty(page); await until(page, k => Object.keys(window.__pdTable.view().game.cards).length === k, i + 1); }
  const meta = await page.evaluate(() => window.__pdTable.meta), b = await context.newPage(); await ownStorage(b, 'guest-lent'); await b.setViewportSize({ width: 390, height: 800 }); await b.goto(page.url()); await b.waitForFunction(() => window.__pd && window.__pd.bag);
  const home = await b.evaluate(async () => { const pd = window.__pd; for (const c of [...pd.charOps.list()]) pd.charOps.remove(c.id); const id = await pd.randomCharacter({ class: 'Fighter', level: 3 }), c = pd.bag.characters.find(x => x.id === id); Object.assign(c, { name: 'Mira', xp: 1000, purse: { gp: 20 }, notes: 'my own notes' }); c.hp.cur = 5; pd.save(); localStorage.removeItem('md.table.cid'); return id; });
  await openTable(b); await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta); await until(b, () => window.__pdTable.view().ready); await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' })); await until(b, () => !!window.__pdTable.view().game.own);
  const d = b.locator('#tabledrawer'); await d.getByRole('button', { name: 'Bring my own' }).click(); await expect(d.locator('[data-guest="bring"]')).toContainText('A copy plays here. Afterwards you choose what comes home.'); await b.locator(`[data-bring="${home}"]`).click();
  await expect.poll(() => b.evaluate(() => localStorage.getItem('md.table.cid'))).toMatch(/-at-/); const cid = await b.evaluate(() => localStorage.getItem('md.table.cid')); await until(page, c => Object.values(window.__pdTable.view().game.cards).some(x => x.card.cid === c && !x.away), cid); return { b, home, cid };
}
const sheetAt = (b, id) => b.evaluate(id => { const c = window.__pd.bag.characters.find(x => x.id === id); return c && { xp: c.xp, gp: (c.purse || {}).gp || 0, hp: c.hp, notes: c.notes, n: c.items.length }; }, id);
const leave = async b => { await b.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('menu')); await b.locator('[data-leavetable]').click(); await until(b, () => !window.__pdTable.active); };
test('a guest brings their own hero: the copy plays, over a reload too, and at the end the ticked things come home; Undo takes them back', async ({ app, page, context }) => {
  test.setTimeout(90000); const { b, home, cid } = await visit(app, page, context), was = await sheetAt(b, home); expect(was.hp.cur).toBe(5); expect((await sheetAt(b, cid)).hp.cur).toBe(was.hp.max);
  await b.evaluate(cid => { const pd = window.__pd, c = pd.bag.characters.find(x => x.id === cid); c.xp += 700; c.purse = { gp: 320 }; c.items.push({ id: 'bow9', name: 'Longbow +1', type: 'ranged', uses: null, equipped: false }); c.hp.cur = 1; pd.save(); }, cid);
  await b.reload(); await b.waitForFunction(() => window.__pd && window.__pd.bag && window.__pdTable && window.__pdTable.active); await b.waitForTimeout(1500); expect((await sheetAt(b, cid)).xp).toBe(1700); expect(await sheetAt(b, home)).toEqual(was); expect(await b.evaluate(() => window.__pd.stays.back().length)).toBe(0);
  await openTable(b); await leave(b); const card = b.locator('.homebox [data-stay]'); await expect(card).toBeVisible(); await expect(card).toContainText('Mira is back from the other table'); await expect(card.locator('.homeline')).toHaveCount(3); await expect(card).toContainText('1,000 → 1,700'); await expect(card).toContainText('20 gp → 320 gp'); expect(await sheetAt(b, cid)).toBeFalsy();
  for (const width of [320, 390, 1200]) { await b.setViewportSize({ width, height: 800 }); const bad = await card.evaluate(c => [document.documentElement.scrollWidth > innerWidth, ...[...c.querySelectorAll('button,.homeline')].filter(x => { const r = x.getBoundingClientRect(); return r.height < 44 || r.right > innerWidth; }).map(x => x.textContent)].filter(Boolean)); expect(bad, `${width}`).toEqual([]); await card.scrollIntoViewIfNeeded(); await b.screenshot({ path: `test-results/shots/md258-home-${width}.png` }); }
  await b.setViewportSize({ width: 390, height: 800 }); await card.getByRole('button', { name: 'Later' }).click(); await b.getByRole('button', { name: 'Mira is back. See what comes home' }).click(); await card.getByLabel(/300 gp earned/).uncheck(); await card.getByRole('button', { name: 'Bring these home' }).click();
  await expect(b.locator('[data-homedone]')).toContainText('Mira is home.'); expect(await sheetAt(b, home)).toEqual({ ...was, xp: 1700, n: was.n + 1 });
  await b.getByRole('button', { name: 'Undo' }).click(); await expect(card).toBeVisible(); expect(await sheetAt(b, home)).toEqual(was); await card.getByRole('button', { name: 'Bring nothing' }).click(); await b.locator('[data-homedone]').getByRole('button', { name: 'OK' }).click(); await expect(b.locator('.homebox')).toBeHidden(); expect(await sheetAt(b, home)).toEqual(was);
});
test('a hero who died at the other table wakes up at home as they were', async ({ app, page, context }) => {
  test.setTimeout(90000); const { b, home, cid } = await visit(app, page, context), was = await sheetAt(b, home);
  await b.evaluate(cid => { const pd = window.__pd, c = pd.bag.characters.find(x => x.id === cid); c.xp = 5000; c.purse = {}; c.death = { s: 0, f: 3 }; c.hp.cur = 0; pd.save(); }, cid); await leave(b);
  const card = b.locator('.homebox .dream'); await expect(card).toContainText('Mira wakes up at home'); await expect(card).toContainText('It was only a dream, and so was the gold.'); await b.screenshot({ path: 'test-results/shots/md258-dream.png' }); await card.getByRole('button', { name: 'OK' }).click(); await expect(b.locator('.homebox')).toBeHidden(); expect(await sheetAt(b, home)).toEqual(was);
});
test('@quick where a hero stands: out at a table or two, back with something, back from a dream, back with nothing', () => {
  const { S, at, of } = world(); expect(S.of('mira')).toEqual({ at: [], left: [], news: false, dream: false }); expect(stayTags(S.of('mira'))).toEqual([]);
  at('A'); const a = S.begin('mira', 'A', { table: 'Ben' }); expect(stayTags(S.of('mira')).map(t => t.text)).toEqual(['At Ben’s table']);
  S.begin('mira', 'B', { table: 'me' }); expect(stayTags(S.of('mira')).map(t => t.text)).toEqual(['At 2 other tables']);
  of(a).xp = 7100; at('B'); S.sweep(); expect(stayTags(S.of('mira'))).toEqual([{ text: 'Something to bring home', due: true }, { text: 'At another table' }]); expect(S.of('somebody')).toEqual({ at: [], left: [], news: false, dream: false });
  S.settle(S.back()[0].id); S.tell('B', { dead: () => true }); at('C'); S.sweep(); expect(stayTags(S.of('mira')).map(t => t.text)).toEqual(['Woke from a dream']);
  S.settle(S.back()[0].id); S.begin('mira', 'D'); at('E'); S.sweep(); expect(S.back()).toHaveLength(1); expect(stayTags(S.of('mira'))).toEqual([]);   // nothing new: no mark
});
test('@quick both tables made the same level: the first one home gives the choices, the second its XP', () => {
  const { S, at, of } = world(); of('mira').xp = 13000; at('A'); const a = S.begin('mira', 'A'), b = S.begin('mira', 'B');
  Object.assign(of(a), { xp: 14100, level: 6, hp: { max: 49, cur: 9 } }); Object.assign(of(b), { xp: 14500, level: 6, hp: { max: 46, cur: 9 } }); at('C'); S.sweep();
  const [x, y] = S.back(); expect(S.settle(x.id)).toEqual([]); expect(of('mira')).toMatchObject({ level: 6, xp: 14100, hp: { max: 49 } });
  expect(S.settle(y.id)).toEqual(['Level 6: already chosen at home.']); expect(of('mira')).toMatchObject({ level: 6, xp: 15600, hp: { max: 49 } });
});
test('Characters: a mark on who is out or has something to bring home, and the card to settle it, with Undo', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(async () => {
    const pd = window.__pd; for (const c of [...pd.charOps.list()]) pd.charOps.remove(c.id); const S = pd.stays, ids = [];
    for (const n of ['Mira', 'Tam', 'Odo']) { const id = await pd.randomCharacter({ class: 'Fighter', level: 3 }); pd.charOps.edit(id, { name: n }); ids.push(id); }
    const a = S.begin(ids[0], 'A', { table: 'Ben' }); pd.bag.characters.find(c => c.id === a).xp += 500; S.begin(ids[1], 'B', { table: 'Ann' }); S.tell('B', { dead: () => true }); S.sweep('C'); S.sweep = () => false; S.begin(ids[2], 'C', { table: 'Kim' });
  });
  await page.getByRole('button', { name: 'Characters' }).first().click(); const box = page.locator('#charlist'), card = n => box.locator(`.ch-card[data-card="${n}"]`);
  await expect(card('Mira')).toContainText('Something to bring home'); await expect(card('Tam')).toContainText('Woke from a dream'); await expect(card('Odo')).toContainText('At Kim’s table'); await expect(box.locator('.ch-card')).toHaveCount(3);
  for (const width of [320, 390, 1200]) { await page.setViewportSize({ width, height: 800 }); expect(await page.evaluate(() => [document.getElementById('charlist').scrollWidth <= document.getElementById('charlist').clientWidth, [...document.querySelectorAll('#charlist .homecard button')].every(b => b.getBoundingClientRect().height >= 44)])).toEqual([true, true]); await page.screenshot({ path: `test-results/shots/md258-list-${width}.png` }); }
  await page.setViewportSize({ width: 390, height: 800 }); const xp = () => page.evaluate(() => window.__pd.bag.characters.find(c => c.name === 'Mira').xp), was = await xp();
  await box.getByRole('button', { name: 'Bring these home' }).click(); await expect(card('Mira')).not.toContainText('Something to bring home'); expect(await xp()).toBe(was + 500);
  await box.getByRole('button', { name: 'Undo' }).click(); await expect(card('Mira')).toContainText('Something to bring home'); expect(await xp()).toBe(was);
  await box.locator('.homecard:not(.dream)').getByRole('button', { name: 'Later' }).click(); await expect(box.getByRole('button', { name: 'Mira is back. See what comes home' })).toBeVisible(); await page.screenshot({ path: 'test-results/shots/md258-list-later.png' });
});

/* ---- step 4: left with the party ---- */
import { game } from '../src/table/pd-game.js';
import { lentPart } from '../src/game/saves.js';
const pcard = cid => ({ cid, name: 'Mira', cls: 'Fighter', level: 3, hp: { cur: 20, max: 20 } });
test('@quick g/lodge: only the table makes a guest\'s own hero one of the party, and only at a table that runs itself', () => {
  let seq = 1; const red = (g, k, d, a = 'dm') => game.reduce(g, { a, s: seq++, k, d }, { host: 'dm', order: ['dm', 'ben'], isActive: () => true, members: ['dm', 'ben'] });
  let g = red({ ...game.init(), dm: 'dm' }, 'g/own', { on: true }); g = red(g, 'g/card', { card: pcard('mira-at-x') }, 'ben');
  expect(red(g, 'g/lodge', { cid: 'mira-at-x' }, 'ben')).toBe(g); expect(red(g, 'g/lodge', { cid: 'nobody' })).toBe(g); const friends = red(g, 'g/own', { on: false }); expect(red(friends, 'g/lodge', { cid: 'mira-at-x' })).toBe(friends);
  const l = red(g, 'g/lodge', { cid: 'mira-at-x' }); expect(l.cards.ben).toBeUndefined(); expect(l.cards['bot:mira-at-x']).toMatchObject({ seat: true, bot: true, away: false }); expect(l.elog.at(-1)).toBe('Mira stays with the party.');
  const sat = red(l, 'g/sit', { cid: 'mira-at-x' }, 'ben'); expect(sat.cards.ben).toMatchObject({ guest: true }); expect(red(sat, 'g/lodge', { cid: 'mira-at-x' })).toBe(sat);   // borrowed like any other now
});
test('@quick the stay of a hero left with a party: the key and what was brought, no copy here, home with what is new, or called off', () => {
  const { bag, S, at, of } = world(); at('A'); const a = S.begin('mira', 'A', { table: 'Ben', won: 1 }), d = S.lodging('A', a); expect(d).toMatchObject({ items: ['w'], cp: 10000 }); expect(d.key).toMatch(/^[0-9a-f]{24}$/);
  expect(S.lodged('B', a)).toBe(false); const sheet = JSON.parse(JSON.stringify(of(a))); expect(S.lodged('A', a)).toBe(true); expect(of(a)).toBeUndefined(); expect(bag.characters).toHaveLength(1); expect(S.lodging('A', a)).toBeNull();
  at('C'); S.sweep(); expect(S.back()).toEqual([]); expect(S.left('B')).toEqual([]); expect(S.left('A')).toMatchObject([{ cid: a, name: 'Mira', table: 'Ben', key: d.key }]); expect(stayTags(S.of('mira')).map(t => t.text)).toEqual(['With Ben’s party']);
  expect(S.fetched('A', a, { sheet: { ...sheet, id: 'other' } })).toBe(false); expect(S.fetched('A', a, { sheet: { ...sheet, xp: 7900, purse: { gp: 130 } }, won: 4 })).toBe(true); expect(S.fetched('A', a, { sheet })).toBe(false);   // once
  const [b] = S.back(); expect([b.fights, b.lines.map(l => l.text)]).toEqual([3, ['900 XP', '30 gp earned']]); S.settle(b.id); expect(of('mira').xp).toBe(7900);
  const c = S.begin('mira', 'D'); S.lodged('D', c); S.fetched('D', c, { sheet: { ...sheet, id: c, xp: 20000 }, dead: true }); expect(S.back()[0].dream).toBe(true);
  expect(lentPart({ key: 'k', items: ['w', 3], cp: 100, more: 1 })).toEqual({ lent: { key: 'k', items: ['w', expect.any(String)], cp: 100 } }); expect(lentPart(undefined)).toEqual({});
});
const back = async b => { const meta = await b.evaluate(() => window.__meta); await openTable(b); await b.evaluate(async m => { const t = window.__pdTable; t.meta = m; await t.enter(); }, meta); await until(b, () => window.__pdTable.view().ready); await b.evaluate(() => window.__pdTable.submit('join', { name: 'Ben' })); };
const atTable = (page, cid) => page.evaluate(cid => { const e = Object.entries(window.__pdTable.view().game.cards).find(([, c]) => !c.away && c.card.cid === cid), c = window.__pd.bag.characters.find(x => x.id === cid); return { seat: e ? [e[0], !!e[1].bot] : null, lent: c ? (c.temporary || {}).lent || null : null, sheet: !!c }; }, cid);
async function leftThere(b, page, cid) {
  await b.evaluate(() => { window.__meta = window.__pdTable.meta; }); await b.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('menu'));
  const row = b.locator('[data-lodge]'); await expect(row).toContainText('Leave Mira with the party'); await expect(b.locator('[data-leavetable]')).toContainText('comes home with you');
  for (const width of [320, 390]) { await b.setViewportSize({ width, height: 800 }); expect(await row.evaluate(r => r.getBoundingClientRect().height >= 44 && document.documentElement.scrollWidth <= innerWidth)).toBe(true); await b.screenshot({ path: `test-results/shots/md258-lodge-${width}.png` }); }
  await row.click(); await until(b, () => !window.__pdTable.active); await expect.poll(async () => (await atTable(page, cid)).seat).toEqual(['bot:' + cid, true]);
}
test('a hero left with the party: the bots play on and part with nothing they brought; fetched again, the gains come home', async ({ app, page, context }) => {
  test.setTimeout(120000); const { b, home, cid } = await visit(app, page, context), was = await sheetAt(b, home); await leftThere(b, page, cid);
  const t = await atTable(page, cid); expect(t.lent.key).toMatch(/^[0-9a-f]{24}$/); expect(await page.evaluate(k => JSON.stringify(window.__pdTable.view().game).includes(k), t.lent.key)).toBe(false);
  expect(await sheetAt(b, cid)).toBeFalsy(); expect(await sheetAt(b, home)).toEqual(was); expect(await page.evaluate(cid => window.__pd.bag.characters.find(c => c.id === cid).notes, cid)).toBeUndefined();
  const pay = await page.evaluate(cid => { const pd = window.__pd, c = () => pd.bag.characters.find(x => x.id === cid), own = new Set(c().temporary.lent.items); c().items.forEach(i => { i.equipped = false; }); const first = [pd.sellable(cid).filter(x => own.has(x.id)).length, pd.purseOf(cid).cp, pd.payCoins(cid, 1)];
    pd.charOps.coin(cid, 'gp', 7); c().items.push({ id: 'gem1', name: 'Jeweled cup worth 100 gp', type: 'generic', equipped: false }); c().xp += 350; pd.save(); return [...first, pd.purseOf(cid).cp, pd.sellable(cid).map(x => x.id), pd.payCoins(cid, 200), pd.payCoins(cid, 600)]; }, cid);
  expect(pay).toEqual([0, 0, false, 700, ['gem1'], true, false]);
  await b.evaluate(() => { document.getElementById('charpanel').hidden = true; }); await b.getByRole('button', { name: 'Characters' }).first().click(); await expect(b.locator('#charlist [data-left]')).toContainText('Mira is with another party since'); await expect(b.locator('#charlist .ch-card')).toContainText('With another party'); await b.screenshot({ path: 'test-results/shots/md258-left.png' });
  await b.getByRole('button', { name: 'Stop waiting' }).click(); await expect(b.locator('[data-left]')).toContainText('Nothing Mira gains there will come home then.'); await b.getByRole('button', { name: 'Keep waiting' }).click(); await b.locator('#charback').click();
  await back(b); const card = b.locator('#tabledrawer [data-guest]'); await expect(card).toContainText('Mira is here, with the party.'); await b.screenshot({ path: 'test-results/shots/md258-here.png' });
  await card.getByRole('button', { name: 'Play Mira' }).click(); await until(b, c => Object.values(window.__pdTable.view().game.cards).some(x => x.guest && x.card.cid === c), cid);   // they play them, then take them home from the menu
  await b.evaluate(async () => (await import('/src/table/sheets.js')).openSheet('menu')); await b.locator('#tabledrawer [data-takehome]').click(); await expect.poll(() => atTable(page, cid)).toEqual({ seat: null, lent: null, sheet: false });
  await expect(b.locator('#tabledrawer [data-leavenote]')).toContainText('Mira goes home.'); await leave(b); const c = b.locator('.homebox [data-stay]'); await expect(c).toContainText('350 XP'); await expect(c).toContainText('Jeweled cup'); await expect(c).toContainText('5 gp earned');
  await c.getByRole('button', { name: 'Bring these home' }).click(); expect(await sheetAt(b, home)).toEqual({ ...was, xp: was.xp + 350, gp: was.gp + 5, n: was.n + 1 });
});
test('a hero left with the party is not fetched out of a fight, nor by anybody without the key; fallen there, it was a dream', async ({ app, page, context }) => {
  test.setTimeout(120000); const { b, home, cid } = await visit(app, page, context), was = await sheetAt(b, home); await leftThere(b, page, cid); await page.evaluate(() => window.__pdTable.submit('g/pause', { on: true })); await back(b);
  const wrong = await b.evaluate(async cid => { const t = window.__pdTable, v = t.view(); t.whisper(v.game.dm || v.host, { t: 'home?', cid, key: '0'.repeat(24) }); t.whisper(v.game.dm || v.host, { t: 'homeok', cid, key: '' }); await new Promise(r => setTimeout(r, 800)); return true; }, cid); expect(wrong).toBe(true); expect((await atTable(page, cid)).seat).not.toBeNull();
  const card = b.locator('#tabledrawer [data-guest]'); await expect(card).toContainText('Mira is here, with the party.');
  await page.evaluate(async () => {
    const { loadMapRecord } = await import('/src/map/mappane.js'), { encode } = await import('/src/map/grid.js'), t = window.__pdTable;
    loadMapRecord(t, { enc: encode({ w: 24, h: 6, cells: Array(24 * 6).fill('o') }), unrevealed: [], secret: [], name: 'Old hall' }); t.emit('state');
  });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, l = Object.values(t.view().game.cards).map(c => c.card); l.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.cid, x: 2, y: 1 + i })); t.submit('g/place', { key: 'm:Orc 1', x: 20, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rows: [...l.map((c, i) => ({ name: c.name, key: 'c:' + c.cid, total: 15 - i, kind: 'pc' })), { name: 'Orc 1', key: 'm:Orc 1', total: 3, kind: 'npc' }], turn: 0, round: 1 }); });
  expect(['rolling', 'combat']).toContain(await page.evaluate(() => (window.__pdTable.view().game.enc || {}).phase));
  await card.getByRole('button', { name: 'Take Mira home' }).click(); await expect(card).toContainText('Mira is in a fight. Ask again after it.'); expect((await atTable(page, cid)).seat).not.toBeNull();
  // fallen there: home as from a dream, and the body stays the table's
  await page.evaluate(cid => { const t = window.__pdTable; t.submit('g/down', { key: 'm:Orc 1' }); t.submit('g/down', { key: 'c:' + cid, dead: true }); }, cid); await until(page, cid => (window.__pdTable.view().game.dying['c:' + cid] || {}).st === 'dead', cid);
  await expect(card).toContainText('Mira lies dead here.'); await card.getByRole('button', { name: 'Take Mira home' }).click(); await expect.poll(async () => (await atTable(page, cid)).lent).toBeNull(); expect((await atTable(page, cid)).sheet).toBe(true);
  await leave(b); await expect(b.locator('.homebox .dream')).toContainText('Mira wakes up at home'); await b.locator('.homebox .dream').getByRole('button', { name: 'OK' }).click(); expect(await sheetAt(b, home)).toEqual(was);
});

// Step 5: the file.
test('@quick a file brings a hero home once, only with the right key, only to the bag that waits', () => {
  const { bag, S, at, of } = world(); at('A'); const a = S.begin('mira', 'A', { table: 'Ben', won: 1 }), key = S.lodging('A', a).key, sheet = JSON.parse(JSON.stringify(of(a))), file = (o = {}) => fromFile(JSON.stringify({ format: 'mostly-doomed-home', version: 1, cid: a, key, won: 3, dead: false, sheet: { ...sheet, xp: 7400, notes: 'theirs' }, ...o })).home;
  expect(S.opened(file()).error).toContain('still at that table'); S.lodged('A', a); at('C');
  for (const [o, w] of [[{ key: '0'.repeat(24) }, 'Nobody in this bag'], [{ key: undefined }, 'Nobody in this bag'], [{ cid: 'other' }, 'Nobody in this bag'], [{ version: 2 }, 'newer version'], [{ sheet: 7 }, 'could not be read'], [{ sheet: { ...sheet, id: 'x' } }, 'could not be read']]) expect(S.opened(file(o)).error, JSON.stringify(o).slice(0, 40)).toContain(w);
  expect(S.left()).toHaveLength(1); expect(S.opened(file())).toEqual({ name: 'Mira' }); expect(S.opened(file()).error).toContain('back already'); const [b] = S.back(); expect([b.fights, b.lines.map(l => l.text)]).toEqual([2, ['400 XP']]); S.settle(b.id); expect(of('mira')).toMatchObject({ xp: 7400, notes: 'secret' });
  expect(S.opened(file()).error).toContain('Nobody in this bag'); expect(of('mira').xp).toBe(7400); expect(bag.characters).toHaveLength(1); expect(fromFile('{"format":"mostly-doomed-characters"}').error).toBeTruthy();
});
test('never online together: the table saves a file from the hero\'s card, and it brings them home', async ({ app, page, context }) => {
  test.setTimeout(120000); const { b, home, cid } = await visit(app, page, context), was = await sheetAt(b, home); await leftThere(b, page, cid);
  await page.evaluate(cid => { const c = window.__pd.bag.characters.find(x => x.id === cid); c.xp += 250; window.__pd.save(); }, cid); const key = (await atTable(page, cid)).lent.key;
  await page.evaluate(async k => (await import('/src/table/sheets.js')).openSheet('member', k), 'c:' + cid); const row = page.locator('#tabledrawer [data-homefile]'), go = row.getByRole('button'); await expect(go).toHaveText('Send Mira home as a file');
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 800 }); await go.scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/shots/md258-file-${width}.png` }); const r = await go.evaluate(r => [r.getBoundingClientRect().height, document.documentElement.scrollWidth - innerWidth]); expect(r[0]).toBeGreaterThanOrEqual(44); expect(r[1]).toBeLessThanOrEqual(0); }
  const [dl] = await Promise.all([page.waitForEvent('download'), go.click()]); expect(dl.suggestedFilename()).toBe('mostly-doomed-Mira-goes-home.json'); await expect(row).toContainText('Saved. Send the file to Mira\'s player.'); const path = 'test-results/md258-home.json'; await dl.saveAs(path);
  expect(await page.evaluate(k => JSON.stringify(window.__pdTable.view().game).includes(k), key)).toBe(false); expect((await atTable(page, cid)).sheet).toBe(true);
  const other = await page.evaluate(async cid => { const m = await import('/src/table/guestpane.js'), g = window.__pdTable.view().game; return Object.values(g.cards).filter(c => c.card.cid !== cid).map(c => m.homeFile(g, c.card.cid)); }, cid); expect(other.every(x => x === null)).toBe(true);
  await b.evaluate(() => { document.getElementById('charpanel').hidden = true; }); await b.getByRole('button', { name: 'Characters' }).first().click(); await expect(b.locator('#charlist [data-left]')).toContainText('ask for their file');
  const pick = b.locator('#charlist input[aria-label="File with characters"]'); await pick.setInputFiles(path); const card = b.locator('#charlist .homebox [data-stay]'); await expect(card).toContainText('250 XP'); await b.screenshot({ path: 'test-results/shots/md258-opened.png' });
  await card.getByRole('button', { name: 'Bring these home' }).click(); expect(await sheetAt(b, home)).toEqual({ ...was, xp: was.xp + 250 });
  await pick.setInputFiles(path); await expect(b.locator('.lbackup [role=status]')).toContainText('Nobody in this bag is waiting for that file.'); expect((await sheetAt(b, home)).xp).toBe(was.xp + 250);
});
