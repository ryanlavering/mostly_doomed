// P29-1, P29-3: what goes along when the DM role changes hands: how the table is run, the DM's private map record, and the sheets of the bots.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore, createMap, closeSheet } from './helpers/table.mjs';
import { packSheets, takeSheets, sendHome } from '../src/table/handover.js';
import { exportLocal, importLocal, loadLocal, sightOn } from '../src/map/mappane.js';
import { encode, makeMap } from '../src/map/grid.js';

/** A storage of its own for each device. */
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const on = (s, fn) => { const was = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true }); try { return fn(); } finally { Object.defineProperty(globalThis, 'localStorage', { value: was, configurable: true, writable: true }); } };
const char = (id, name, cur, more = {}) => ({ id, name, system: '5e', level: 1, hp: { cur, max: 20 }, items: [], ...more });
const device = me => ({ store: store(), t: { meta: { roomId: 'r' }, view: () => ({ me }) }, pd: { bag: { characters: [] }, save() {} } });

test('@quick the bots\' sheets go with the DM role, come back with what play changed, and leave the other device; somebody else\'s Rook is not touched (P29-3)', () => {
  const A = device('dm'), B = device('ben'), g = cur => ({ cards: { s1: { seat: true, bot: true, card: { cid: 'rook', name: 'Rook', hp: { cur, max: 20 } } }, ben: { card: { cid: 'vex', name: 'Vex' } } } });
  A.pd.bag.characters = [char('rook', 'Rook', 20, { notes: 'mine' }), char('other', 'Other', 9)]; B.pd.bag.characters = [char('vex', 'Vex', 9)];
  const sent = on(A.store, () => packSheets(A.t, g(20), A.pd)); expect(sent.map(c => c.id)).toEqual(['rook']);
  on(B.store, () => { takeSheets(B.t, g(15), sent, B.pd); expect(sendHome(B.t, false, B.pd)).toBe(false); sendHome(B.t, true, B.pd); }); expect(B.pd.bag.characters.map(c => [c.id, c.hp.cur])).toEqual([['vex', 9], ['rook', 15]]);   // the table's HP, not the older one of the offer
  B.pd.bag.characters[1].hp.cur = 7; const back = on(B.store, () => packSheets(B.t, g(7), B.pd)); on(A.store, () => takeSheets(A.t, g(7), back, A.pd));
  expect(A.pd.bag.characters.map(c => [c.id, c.hp.cur, c.notes])).toEqual([['rook', 7, 'mine'], ['other', 9, undefined]]);
  expect(on(B.store, () => sendHome(B.t, false, B.pd))).toBe(true); expect(B.pd.bag.characters.map(c => c.id)).toEqual(['vex']); expect(on(A.store, () => sendHome(A.t, false, A.pd))).toBe(false); expect(A.pd.bag.characters).toHaveLength(2);
  const C = device('cy'); C.pd.bag.characters = [char('rook', 'Rook', 3)]; on(C.store, () => { takeSheets(C.t, g(15), sent, C.pd); sendHome(C.t, true, C.pd); sendHome(C.t, false, C.pd); }); expect(C.pd.bag.characters.map(c => c.hp.cur)).toEqual([3]);
});

test('@quick coins, a used-up item and a new note made while away come home; what the owner edited meanwhile stays', () => {
  const A = device('dm'), B = device('ben'), g = { cards: { s1: { seat: true, bot: true, card: { cid: 'rook', name: 'Rook', hp: { cur: 12, max: 20 } } } } };
  A.pd.bag.characters = [char('rook', 'Rook', 12, { items: [{ id: 'p1', name: 'Potion', type: 'potion', uses: 1 }] })];
  const sent = on(A.store, () => packSheets(A.t, g, A.pd)); on(B.store, () => takeSheets(B.t, g, sent, B.pd));
  Object.assign(B.pd.bag.characters[0], { purse: { gp: 7 }, items: [] }); A.pd.bag.characters[0].notes = 'edited at home';
  const back = on(B.store, () => packSheets(B.t, g, B.pd)); on(A.store, () => takeSheets(A.t, g, back, A.pd));
  expect(A.pd.bag.characters[0]).toMatchObject({ purse: { gp: 7 }, items: [], notes: 'edited at home', hp: { cur: 12 } });
});

test('@quick the DM\'s record goes whole: hidden rewards, what sight showed, and reveal by sight (P29-1)', () => {
  const A = device('dm'), B = device('ben'), m = { enc: encode(makeMap(8, 6)), unrevealed: ['1,1'], secret: ['2,2'], label: 'Hall', staged: { 'm:Orc 1': { x: 3, y: 3, sz: 1 } }, loot: [{ id: 'gem', x: 4, y: 4, label: 'Gem' }], autoPlaced: ['m:Rat 1'], losSeen: ['0,0'] };
  const j = on(A.store, () => { importLocal(A.t, m); localStorage.setItem('pd.table.los', '1'); localStorage.setItem('pd.table.automon', '0'); return JSON.parse(JSON.stringify(exportLocal(A.t))); });
  on(B.store, () => { expect(sightOn()).toBe(false); importLocal(B.t, j); expect(sightOn()).toBe(true); expect(localStorage.getItem('pd.table.automon')).toBe('0'); expect(localStorage.getItem('pd.table.showmon')).toBe(null);
    expect(loadLocal(B.t)).toMatchObject({ loot: m.loot, autoPlaced: m.autoPlaced, losSeen: m.losSeen, staged: m.staged, secret: m.secret, unrevealed: m.unrevealed }); });
});

test('two phones: the DM hands the role over and gets it back; the bot has its sheet on both, and damage that waited for it lands', async ({ app, page, context }) => {
  test.setTimeout(90000); const b = await twoPlayers(app, page, context);
  const cid = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Rook'); o.edit(id, { hp: { max: 20, cur: 20 }, ac: 14, class: 'Fighter', level: 1, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Mace', type: 'melee', equipped: true }); window.__pdTable.submit('g/seat', { bot: true, card: { cid: id, name: 'Rook', hp: { cur: 20, max: 20 }, ac: 14, speed: 30 }, token: { kind: 'disc', color: '#888888', initial: 'R' } }); return id; });
  await until(b, id => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id && c.bot), cid);
  await createMap(page); await until(page, () => !!window.__pdTable.view().game.map); await page.evaluate(id => window.__pdTable.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }), cid); await until(b, id => !!window.__pdTable.view().game.pos['c:' + id], cid);   // damage lands only on somebody on the map
  const hand = async (from, to, name) => { await openMore(from, 'device'); await from.locator('#tabledrawer select[aria-label="Hand over DM role"]').selectOption({ label: name }); await from.getByRole('button', { name: 'Hand over' }).click(); await closeSheet(from); await closeSheet(to); await to.getByRole('button', { name: 'Accept' }).click(); await until(to, () => window.__pdTable.view().game.dm === window.__pdTable.view().me); };
  const sheet = p => p.evaluate(id => { const c = window.__pd.charOps.find(id); return c && { hp: c.hp.cur, mace: window.__pd.attacksOf(id).some(a => a.label.startsWith('Mace')) }; }, cid);
  await hand(page, b, 'Ben'); expect(await sheet(b)).toEqual({ hp: 20, mace: true }); expect(await sheet(page)).toEqual({ hp: 20, mace: true });
  await b.evaluate(id => { window.__pdTable.submit('g/fx', { key: 'c:' + id, dmg: 6, label: 'Rook takes 6 damage' }); }, cid); await expect.poll(async () => (await sheet(b)).hp).toBe(14); await until(b, () => !(window.__pdTable.view().game.fx || []).length);
  await until(b, id => Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id && c.card.hp.cur === 14), cid);
  await hand(b, page, 'Dana'); await expect.poll(() => sheet(page)).toEqual({ hp: 14, mace: true }); await expect.poll(() => sheet(b)).toBeNull();
  expect(await b.evaluate(() => window.__pd.charOps.list().map(c => c.name))).toEqual(['Thorn']);
});
