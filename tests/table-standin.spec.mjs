// MD-18: when the DM drops out: who may stand in, coming back, and what stays hidden from the stand-in.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, placeAt, closeSheet } from './helpers/table.mjs';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { openedSince, trackerSince, standInOf } from '../src/table/standin.js';
import { takeGains } from '../src/table/handover.js';
import { encode, decode } from '../src/map/grid.js';

let l = 0;
const op = (a, k, d = {}) => ({ a, s: ++l, l, k, d });
const join = (...who) => [op(who[0], 'create', { name: who[0] }), ...who.slice(1).map(u => op(u, 'join', { name: u }))];
const run = ops => reduce(ops, game).game;
const stand = (u, to = u) => op(u, 'g/dm', { to, standin: true, who: u });

test('@quick who may stand in for the DM: the host, or the longest here when the DM is the host; back only for the one who was away', () => {
  expect(standInOf('a', 'a', ['a', 'b', 'c'])).toBe('b'); expect(standInOf('c', 'a', ['a', 'b', 'c'])).toBe('a');
  const base = join('a', 'b', 'c'), dmA = op('a', 'g/dm', { to: 'a' }), at = (...more) => run([...base, dmA, ...more]);
  expect(at(stand('c')).dm).toBe('a'); expect(at(stand('b', 'c')).dm).toBe('a'); expect(at(stand('a')).standin).toBeNull();   // not the one next in line, not for somebody else, not the DM
  const s = at(stand('b')); expect(s).toMatchObject({ dm: 'b', standin: { for: 'a' } }); expect(s.elog.at(-1)).toBe('b runs the table while the DM is away.');
  for (const u of ['b', 'c']) expect(at(stand('b'), op(u, 'g/dm', { to: u, back: true })).dm).toBe('b');
  expect(at(stand('b'), op('c', 'g/dm', { leave: true })).standin).toBeTruthy();
  expect(at(stand('b'), op('a', 'g/dm', { to: 'a', back: true }))).toMatchObject({ dm: 'a', standin: null });
  expect(at(stand('b'), op('a', 'g/dm', { leave: true }))).toMatchObject({ dm: 'b', standin: null });
  expect(at(stand('b'), op('a', 'g/dm', { to: 'a', back: true }), op('a', 'g/dm', { to: 'a', back: true })).dm).toBe('a');
  expect(at(op('a', 'g/dm', { to: 'a', back: true })).standin).toBeNull();   // nobody was away
  expect(at(stand('b'), op('b', 'g/dm', { to: 'c' })).standin.for).toBe('a'); expect(at(stand('b'), op('b', 'g/dm', { to: 'a' })).standin).toBeNull();
  expect(at(stand('b'), op('a', 'leave')).standin).toBeNull();
  // DM is not the host: only the host
  const dmC = op('a', 'g/dm', { to: 'c' }); expect(run([...base, dmC, stand('b')]).dm).toBe('c'); expect(run([...base, dmC, stand('a')])).toMatchObject({ dm: 'a', standin: { for: 'c' } });
});

const cells = Array.from({ length: 16 }, () => 'o');
test('@quick another map while the DM was away is noticed; the same map comes back with what was opened as open and the rest as it was', () => {
  const enc = encode({ w: 4, h: 4, cells }), base = [...join('a', 'b'), op('a', 'g/dm', { to: 'a' }), op('a', 'g/map', { enc, label: 'One' }), stand('b')];
  expect(run([...base, op('b', 'g/map', { enc, label: 'One' })]).standin.moved).toBeUndefined();
  expect(run([...base, op('b', 'g/leave', {})]).standin.moved).toBe(true);
  expect(run([...base, op('b', 'g/map', { enc, label: 'Two' })]).standin.moved).toBe(true);
  const mine = { enc: encode({ w: 4, h: 4, cells: cells.map((c, i) => i === 1 ? 'D' : c) }), unrevealed: ['2,0', '3,0'], secret: ['0,1'], staged: { 'm:Ogre': { x: 3, y: 0 } } };
  const pub = { w: 4, h: 4, cells: cells.map((c, i) => i === 3 ? 'u' : i === 4 ? 's' : i === 1 ? 'O' : c) };
  const r = openedSince(mine, pub); expect(r.unrevealed).toEqual(['3,0']); expect(r.staged).toEqual(mine.staged); expect(r.secret).toEqual(['0,1']);
  expect([decode(r.enc).cells[1], decode(r.enc).cells[4]]).toEqual(['O', 'o']);
  expect(openedSince(mine, { w: 5, h: 4, cells })).toBeNull();
  const t = trackerSince({ round: 1, turn: 0, rows: [{ name: 'Ogre', hp: { cur: 59, max: 59 }, vis: 'hidden' }, { name: 'Orc', hp: { cur: 15, max: 15 } }] }, { round: 3, rows: [{ name: 'Orc', band: 'defeated' }, { name: 'Rat', band: 'healthy', active: true }] });
  expect(t.rows.map(x => [x.name, x.hp && x.hp.cur, !!x.dead])).toEqual([['Ogre', 59, false], ['Orc', 15, true], ['Rat', undefined, false]]); expect([t.round, t.turn]).toEqual([3, 2]);
});

test('@quick the DM who was away keeps their own sheets: HP from the table, and only what was gained is added', () => {
  const sheet = over => ({ id: 'rook', name: 'Rook', system: '5e', level: 2, xp: 0, hp: { cur: 20, max: 20 }, items: [{ id: 'kit1', name: 'Mace', type: 'melee', equipped: true }], ...over });
  const pd = { bag: { characters: [sheet({ xp: 500, notes: 'mine', purse: { gp: 10 } })] }, save() {} };
  takeGains({}, { cards: { s: { seat: true, card: { cid: 'rook', hp: { cur: 7, max: 20 } } } } }, [{ was: sheet({}), now: sheet({ xp: 120, purse: { gp: 3 }, items: [{ id: 'kit1', name: 'Gem', type: 'generic' }, { id: 'x1', name: 'Potion', type: 'potion' }] }) }], pd);
  const c = pd.bag.characters[0]; expect([c.xp, c.purse.gp, c.hp.cur, c.notes]).toEqual([620, 13, 7, 'mine']); expect(c.items.map(i => i.name)).toEqual(['Mace', 'Potion']);
});

const shot = (p, n) => p.screenshot({ path: `test-results/shots/standin-${n}.png` });
const mine = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('#dev2')).map(k => localStorage[k]).join(' '));
const view = p => p.evaluate(() => { const v = window.__pdTable.view(); return { me: v.me, dm: v.game.dm, standin: v.game.standin }; });

test('two phones: the DM drops out, the other runs the table without seeing anything hidden, and the DM takes it back', async ({ app, page, context }) => {
  test.setTimeout(90000);
  for (const p of [page]) await p.setViewportSize({ width: 390, height: 800 });
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 800 });
  const rook = await page.evaluate(() => {
    const o = window.__pd.charOps, id = o.create('Rook'); o.edit(id, { hp: { max: 20, cur: 20 }, class: 'Fighter', level: 2, notes: 'her own words' });
    window.__pdTable.submit('g/seat', { bot: false, card: { cid: id, name: 'Rook', cls: 'Fighter', level: 2, hp: { cur: 20, max: 20 }, ac: 14, speed: 30 }, token: { kind: 'disc', color: '#888888', initial: 'R' } });
    window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc', total: 3, kind: 'npc', hp: { cur: 15, max: 15 } }, { name: 'Zzyzx', total: 2, kind: 'npc', hp: { cur: 59, max: 59 } }] }; window.__pd.save(); return id;
  });
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  await placeAt(page, 'Zzyzx', 8, 8, { hidden: true }); await placeAt(page, 'Orc', 5, 5);
  await page.evaluate(id => window.__pdTable.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }), rook); await until(b, id => !!window.__pdTable.view().game.pos['c:' + id], rook);
  await until(b, () => ((window.__pdTable.view().game.proj || {}).rows || []).some(r => r.name === 'Orc'));   // the DM's tracker has reached the table before they go
  const dana = (await view(page)).me, ben = (await view(b)).me;
  expect(await mine(b)).not.toContain('Zzyzx');
  await b.evaluate(() => { window.__pdAwayMs = 1500; });
  await expect(b.locator('#tabledrawer')).not.toContainText('The DM is away');
  await page.evaluate(() => window.__pdTable.room.leave()); const url = page.url(); await page.goto('about:blank');
  await expect(b.locator('#tabledrawer')).toContainText('The DM is away', { timeout: 8000 });
  const run = b.getByRole('button', { name: 'Run the table until they are back' }); await expect(run).toBeVisible(); await shot(b, 'offer-390');
  await b.setViewportSize({ width: 320, height: 640 }); await shot(b, 'offer-320'); expect(await b.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect((await run.boundingBox()).height).toBeGreaterThanOrEqual(44); await b.setViewportSize({ width: 390, height: 800 });
  await run.click(); await until(b, () => { const v = window.__pdTable.view(); return v.game.dm === v.me; });
  await until(b, id => window.__pd.bag.characters.some(c => c.id === id), rook);   // a playable sheet for the held seat
  expect(await b.evaluate(id => window.__pd.attacksOf(id).length, rook)).toBeGreaterThan(0);
  expect(await b.evaluate(() => window.__pd.bag.init.rows.map(r => [r.name, !!r.hp]))).toEqual([['Orc', false]]);
  await b.waitForTimeout(1200);
  const seen = await mine(b); for (const word of ['Zzyzx', 'her own words']) expect(seen).not.toContain(word);
  await b.evaluate(id => window.__pdTable.submit('g/move', { key: 'c:' + id, from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }], forced: true }), rook);
  await b.evaluate(() => window.__pdTable.submit('g/enc', {})); await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  const turn = () => b.evaluate(() => { const e = window.__pdTable.view().game.enc; return [e.round, e.turn]; }), was = await turn();
  await b.evaluate(() => window.__pdTable.submit('g/endturn', {})); await expect.poll(turn).not.toEqual(was);
  await b.evaluate(id => { window.__pd.charOps.edit(id, { xp: window.__pd.charOps.find(id).xp + 50 }); }, rook);
  await shot(b, 'running-390');

  await page.goto(url); await page.waitForFunction(() => window.__pd && window.__pd.bag);
  await page.locator('#tabledrawer [data-start="Continue"]').click({ timeout: 4000 }).catch(() => {});
  const card = page.locator('#tabledrawer'); await expect(card).toContainText('Ben runs the table while you were away', { timeout: 15000 });
  expect((await view(page)).dm).toBe(ben); await shot(page, 'back-390');
  await page.setViewportSize({ width: 320, height: 640 }); await shot(page, 'back-320'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Take it back' }).click();
  await until(b, id => window.__pdTable.view().game.dm === id, dana);
  await expect.poll(() => page.evaluate(id => window.__pd.charOps.find(id).xp, rook)).toBe(50);
  expect(await page.evaluate(id => window.__pd.charOps.find(id).notes, rook)).toBe('her own words');
  await expect.poll(() => b.evaluate(() => window.__pd.charOps.list().map(c => c.name))).toEqual(['Thorn']);
  await page.waitForTimeout(1200);
  const after = await page.evaluate(async () => { const m = await import('/src/map/mappane.js'); return { staged: Object.keys(m.loadLocal(window.__pdTable).staged), pos: Object.keys(window.__pdTable.view().game.pos), rows: window.__pd.bag.init.rows.map(r => [r.name, r.hp && r.hp.max]) }; });
  expect(after.staged).toEqual(['m:Zzyzx']); expect(after.pos).not.toContain('m:Zzyzx'); expect(after.rows).toEqual([['Orc', 15], ['Zzyzx', 59]]);
  expect(await mine(b)).not.toContain('Zzyzx');
});
