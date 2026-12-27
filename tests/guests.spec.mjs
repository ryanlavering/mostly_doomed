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
