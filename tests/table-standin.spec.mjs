// MD-18: when the DM drops out: who may stand in, coming back, and what stays hidden from the stand-in.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, placeAt, closeSheet } from './helpers/table.mjs';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { openedSince, trackerSince, standInOf, fillRows, startWatch, noteWatch, reportOf, homeRows, UNKNOWN } from '../src/table/standin.js';
import { rebuildTracker, projectTracker } from '../src/table/project.js';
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
  const t = trackerSince({ round: 1, turn: 0, rows: [{ name: 'Ogre', hp: { cur: 59, max: 59 }, vis: 'hidden' }, { name: 'Orc', hp: { cur: 15, max: 15 } }] }, { round: 3, rows: [{ name: 'Orc', band: 'defeated' }, { name: 'Rat', band: 'healthy', active: true }] }, [{ name: 'Rat', hp: 1, ac: 10 }]);
  expect(t.rows.map(x => [x.name, x.hp && x.hp.cur, !!x.dead])).toEqual([['Ogre', 59, false], ['Orc', 0, true], ['Rat', 1, false]]); expect([t.round, t.turn]).toEqual([3, 2]);
});

test('@quick the DM who was away keeps their own sheets: HP from the table, and only what was gained is added', () => {
  const sheet = over => ({ id: 'rook', name: 'Rook', system: '5e', level: 2, xp: 0, hp: { cur: 20, max: 20 }, items: [{ id: 'kit1', name: 'Mace', type: 'melee', equipped: true }], ...over });
  const pd = { bag: { characters: [sheet({ xp: 500, notes: 'mine', purse: { gp: 10 } })] }, save() {} };
  takeGains({}, { cards: { s: { seat: true, card: { cid: 'rook', hp: { cur: 7, max: 20 } } } } }, [{ was: sheet({}), now: sheet({ xp: 120, purse: { gp: 3 }, items: [{ id: 'kit1', name: 'Gem', type: 'generic' }, { id: 'x1', name: 'Potion', type: 'potion' }] }) }], pd);
  const c = pd.bag.characters[0]; expect([c.xp, c.purse.gp, c.hp.cur, c.notes]).toEqual([620, 13, 7, 'mine']); expect(c.items.map(i => i.name)).toEqual(['Mace', 'Potion']);
});

const POOL = [{ name: 'Orc', hp: 15, ac: 13 }, { name: 'Ogre', hp: 59, ac: 11 }, { name: 'Rat', hp: 1, ac: 10 }];
const shown = (...rows) => ({ round: 2, rows: rows.map(([name, band]) => ({ name, band, kind: 'monster', total: 1 })) });

test('@quick a stand-in fills monsters from the book and the health everybody sees; an unknown one still gets numbers', () => {
  const proj = shown(['Orc', 'bloodied'], ['Ogre 2', 'critical'], ['Zzyzx', 'healthy'], ['Orc 2', 'defeated'], ['Rat', 'bloodied']);
  const rows = fillRows(rebuildTracker(proj).rows, proj, POOL);
  expect(rows.map(r => [r.name, r.ac, r.hp.cur, r.hp.max])).toEqual([['Orc', 13, 7, 15], ['Ogre 2', 11, 14, 59], ['Zzyzx', UNKNOWN.ac, UNKNOWN.hp, UNKNOWN.hp], ['Orc 2', 13, 0, 15], ['Rat', 10, 1, 1]]);
  expect(rows.some(r => (r.conds || []).some(c => c[0] === '≈'))).toBe(false);
  expect(projectTracker({ rows }).rows.slice(0, 4).map(r => [r.band, r.hp])).toEqual([['bloodied', undefined], ['critical', undefined], ['healthy', undefined], ['defeated', undefined]]);   // the table sees the same health, and still no numbers
  expect(fillRows([{ name: 'Pip', kind: 'pc', cid: 'pip' }], proj, POOL)).toEqual([{ name: 'Pip', kind: 'pc', cid: 'pip' }]);
});

test('@quick coming back, the DM keeps their own numbers less the damage done since: healing, the fallen, newcomers, and a report that is late', () => {
  const row = (name, cur, max = 30) => ({ name, total: 1, kind: 'npc', ac: 12, hp: { cur, max } });
  const before = [row('Orc', 13, 15), row('Ogre', 40, 59), row('Troll', 20), row('Imp', 5, 10), row('Ghoul', 22, 22), row('Bat', 1, 30)];
  const g = { pos: { 'm:Orc': {}, 'm:Ogre': {}, 'm:Troll': {}, 'm:Wolf': {} }, bodies: [] };
  // the stand-in's watch: Orc hurt 4, Ogre healed from half, Troll as it was, Imp fell and left the tracker, Ghoul fell in the fight, a Wolf is new
  const proj0 = shown(['Orc', 'healthy'], ['Ogre', 'healthy'], ['Troll', 'bloodied'], ['Imp', 'bloodied'], ['Ghoul', 'healthy'], ['Bat', 'critical']);
  const start = fillRows(rebuildTracker(proj0).rows, proj0, [...POOL, { name: 'Troll', hp: 84 }, { name: 'Ghoul', hp: 22 }]);
  let watch = startWatch(start);
  const now = start.filter(r => r.name !== 'Imp').map(r => r.name === 'Orc' ? { ...r, hp: { ...r.hp, cur: r.hp.cur - 4 } } : r.name === 'Ogre' ? { ...r, hp: { ...r.hp, cur: 50 } } : r.name === 'Ghoul' ? { ...r, dead: true, hp: { ...r.hp, cur: 0 } } : r);
  now.find(r => r.name === 'Ogre').hp.cur = 59; watch.Ogre.from = 49;   // healed by 10
  watch = noteWatch(watch, [...now, row('Wolf', 6, 11)], g);
  const report = reportOf(watch);
  expect(report).toEqual({ Orc: { d: 4, fell: false }, Ogre: { d: -10, fell: false }, Imp: { d: 0, fell: true }, Ghoul: { d: 22, fell: true }, Wolf: { new: true, hp: { cur: 6, max: 11 }, ac: 12, fell: false } });
  // at the DM's return the table shows: Orc bloodied (their 13/15 was healthy), Ghoul still there as fallen, Imp gone
  const proj = shown(['Orc', 'healthy'], ['Ogre', 'healthy'], ['Troll', 'bloodied'], ['Ghoul', 'defeated'], ['Bat', 'critical'], ['Wolf', 'bloodied']);
  const back = trackerSince({ rows: before }, proj, [...POOL, { name: 'Wolf', hp: 11, ac: 13 }]);
  const hp = rows => Object.fromEntries(rows.map(r => [r.name, r.hp.cur]));
  expect(hp(back.rows)).toEqual({ Orc: 13, Ogre: 40, Troll: 15, Imp: 5, Ghoul: 0, Bat: 1, Wolf: 5 });   // no report yet: the band is the best guess
  const h = homeRows(back.rows, report, back.at, g);
  expect(hp(h.rows)).toEqual({ Orc: 9, Ogre: 50, Troll: 15, Imp: 0, Ghoul: 0, Bat: 1, Wolf: 6 });   // Troll: an earlier watch's damage, only the band says so
  expect([h.gone, h.down]).toEqual([['Imp'], ['Ghoul']]); expect(h.rows.find(r => r.name === 'Wolf').hp.max).toBe(11);
  // the DM has hit the Orc for 3 before the report came; and damage past their own number fells
  const later = back.rows.map(r => r.name === 'Orc' ? { ...r, hp: { ...r.hp, cur: 10 } } : r);
  expect(hp(homeRows(later, report, back.at, g).rows).Orc).toBe(6);
  const dead = homeRows(back.rows, { Orc: { d: 20 }, Troll: { d: 0 } }, back.at, g); expect(hp(dead.rows).Orc).toBe(0); expect(dead.down).toEqual(['Orc']);
  expect(homeRows(back.rows, { Ogre: { new: true, hp: { cur: 1, max: 2 }, fell: false } }, back.at, g).rows).toEqual(back.rows);   // a stand-in's own monster of the same name does not replace the DM's
});

const shot = (p, n) => p.screenshot({ path: `test-results/shots/standin-${n}.png` });
const mine = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('#dev2')).map(k => localStorage[k]).join(' '));
const view = p => p.evaluate(() => { const v = window.__pdTable.view(); return { me: v.me, dm: v.game.dm, standin: v.game.standin }; });

/** Two phones: a held character for the DM, an Orc in sight, a hidden Zzyzx. The DM's page then goes and the other one takes over. */
async function dropOut(app, page, context, { bot = false, foes = [] } = {}) {
  await page.setViewportSize({ width: 390, height: 800 });
  const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: 390, height: 800 });
  const rook = await page.evaluate(([bot, foes]) => {
    const o = window.__pd.charOps, id = o.create('Rook'); o.edit(id, { hp: { max: 20, cur: 20 }, class: 'Fighter', level: 2, notes: 'her own words' });
    window.__pdTable.submit('g/seat', { bot, card: { cid: id, name: 'Rook', cls: 'Fighter', level: 2, hp: { cur: 20, max: 20 }, ac: 14, speed: 30 }, token: { kind: 'disc', color: '#888888', initial: 'R' } });
    window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc', total: 3, kind: 'npc', hp: { cur: 15, max: 15 } }, { name: 'Zzyzx', total: 2, kind: 'npc', hp: { cur: 59, max: 59 } }, ...foes.map(name => ({ name, total: 1, kind: 'npc', hp: { cur: 30, max: 30 } }))] }; window.__pd.save(); return id;
  }, [bot, foes]);
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  await placeAt(page, 'Zzyzx', 8, 8, { hidden: true }); await placeAt(page, 'Orc', 5, 5);
  for (const [i, f] of foes.entries()) await placeAt(page, f, 3 + i, 6);
  await page.evaluate(id => window.__pdTable.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }), rook); await until(b, id => !!window.__pdTable.view().game.pos['c:' + id], rook);
  await until(b, names => names.every(n => ((window.__pdTable.view().game.proj || {}).rows || []).some(r => r.name === n)), ['Orc', ...foes]);   // the DM's tracker has reached the table before they go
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
  return { b, rook, url, dana, ben };
}
/** The DM's page comes back and takes the table. */
async function takeBack(page, b, url, dana) {
  await page.goto(url); await page.waitForFunction(() => window.__pd && window.__pd.bag);
  await page.locator('#tabledrawer [data-start="Continue"]').click({ timeout: 4000 }).catch(() => {});
  await expect(page.locator('#tabledrawer')).toContainText('Ben runs the table while you were away', { timeout: 15000 });
}
const rows = p => p.evaluate(() => window.__pd.bag.init.rows.map(r => [r.name, r.hp && r.hp.cur, r.hp && r.hp.max, r.ac ?? null]));
/** Damage by hand, as the HP button on a row does it. */
const hit = (p, name, n) => p.evaluate(async ([name, n]) => { const { changeHp } = await import('/src/table/hppane.js'), t = window.__pdTable; changeHp(t, t.view().game, 'm:' + name, 'damage', n, window.__pd, true); }, [name, n]);

test('two phones: the DM drops out, the other runs the table without seeing anything hidden, and the DM takes it back', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const { b, rook, url, dana, ben } = await dropOut(app, page, context);
  expect(await rows(b)).toEqual([['Orc', 15, 15, 13]]);   // MD-66: from the rule book, on this device alone
  await b.waitForTimeout(1200);
  const seen = await mine(b); for (const word of ['Zzyzx', 'her own words']) expect(seen).not.toContain(word);
  await b.evaluate(id => window.__pdTable.submit('g/move', { key: 'c:' + id, from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }], forced: true }), rook);
  await b.evaluate(() => window.__pdTable.submit('g/enc', {})); await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  const turn = () => b.evaluate(() => { const e = window.__pdTable.view().game.enc; return [e.round, e.turn]; }), was = await turn();
  await b.evaluate(() => window.__pdTable.submit('g/endturn', {})); await expect.poll(turn).not.toEqual(was);
  await b.evaluate(id => { window.__pd.charOps.edit(id, { xp: window.__pd.charOps.find(id).xp + 50 }); }, rook);
  await hit(b, 'Orc', 6);
  await shot(b, 'running-390');

  await takeBack(page, b, url, dana);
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
  await expect.poll(async () => (await rows(page)).map(r => r.slice(0, 2))).toEqual([['Orc', 9], ['Zzyzx', 59]]);   // the damage of Ben's watch, taken from Dana's own number
  await page.waitForTimeout(1200); expect((await rows(page))[0][1]).toBe(9);   // once
  expect(await mine(b)).not.toContain('Zzyzx');
});


test('two phones: under a stand-in a bot and the autopilot finish the fight, and the DM finds the fallen gone', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const { b, url, dana } = await dropOut(app, page, context, { bot: true, foes: ['Grub'] });
  expect((await rows(b)).map(r => r.slice(0, 4))).toEqual([['Orc', 15, 15, 13], ['Grub', 20, 20, 12]]);   // a monster this device does not know can still be fought
  await b.evaluate(() => { localStorage.setItem('md.table.automon', '1'); localStorage.setItem('md.table.decide.' + window.__pdTable.meta.roomId, 'auto'); window.__pdTable.submit('g/mode', { pace: 'ludicrous' }); });
  await hit(b, 'Grub', 19); await hit(b, 'Orc', 14);
  await b.evaluate(() => window.__pdTable.submit('g/enc', {}));
  await until(b, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  await b.waitForFunction(() => (window.__pdTable.view().game.enc || {}).phase !== 'combat', null, { timeout: 60000 });
  expect(await b.evaluate(() => Object.keys(window.__pdTable.view().game.pos).filter(k => k[0] === 'm'))).toEqual([]);   // both monsters fell: the bot's attacks had AC to roll against
  await shot(b, 'won-390');
  await takeBack(page, b, url, dana); await page.getByRole('button', { name: 'Take it back' }).click();
  await until(b, id => window.__pdTable.view().game.dm === id, dana);
  await expect.poll(async () => (await rows(page)).map(r => r.slice(0, 2))).toEqual([['Zzyzx', 59]]);
});

test('two phones: the DM returns when the party is on another map', async ({ app, page, context }) => {
  test.setTimeout(90000);
  const { b, url, dana } = await dropOut(app, page, context);
  await hit(b, 'Orc', 6);
  await createMap(b, '20'); await until(b, () => (window.__pdTable.view().game.map || {}).w === 20 && window.__pdTable.view().game.standin.moved);
  await takeBack(page, b, url, dana); await shot(page, 'moved-390');
  await page.getByRole('button', { name: 'Take it back' }).click();
  await until(b, id => window.__pdTable.view().game.dm === id, dana);
  await expect.poll(() => page.evaluate(async () => { const m = await import('/src/map/mappane.js'); return (m.loadLocal(window.__pdTable) || {}).w; })).toBe(20);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__pdTable.view().game.map.w)).toBe(20);   // the old record was not published over the new place
  expect(await rows(page)).toEqual([['Orc', 9, 15, 13]]);
  expect(await mine(b)).not.toContain('Zzyzx');
});
