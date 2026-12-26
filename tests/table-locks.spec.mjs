// PD-374: "Try the lock" rolled d20+3 against 13 for everybody. It uses the sheet's Dexterity and thieves' tools, and the DM's DC; in a fight it is the action.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';
import { lockBonus, cleanDc } from '../src/table/locks.js';
import { legalActions } from '../src/table/palette.js';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const map = () => { const m = makeMap(8, 4); setKind(m, 2, 1, 'L'); return m; };
function table() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(map()), label: 'T' });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); return red(g, 'g/place', { key: 'm:Orc 1', x: 7, y: 3 });
}
const ask = (g, mod) => red(g, 'g/dreq', { key: 'c:a', act: 'unlock', x: 2, y: 1, ...(mod === undefined ? {} : { mod }) }, 'p1');

test('@quick the bonus: Dexterity, plus proficiency for a rogue or a criminal', () => {
  const b = c => lockBonus({ characters: [{ id: 'a', stats: { dex: { base: 16 } }, level: 1, ...c }] }, 'c:a');
  expect([b({ class: 'Wizard' }), b({ class: 'Rogue' }), b({ class: 'Rogue', level: 5 }), b({ class: 'Bard', background: 'Criminal' }), b({ class: 'Fighter', stats: { dex: { base: 8 } } }), lockBonus({ characters: [] }, 'c:a')]).toEqual([3, 5, 6, 5, -1, undefined]);
  expect([cleanDc(18), cleanDc(0), cleanDc('x'), cleanDc(99)]).toEqual([18, 13, 13, 13]);
});
test('@quick MD-88: a d20 thrown by hand comes with the request for a lock, a sound one only, never with a search', () => {
  const at = d => red(table(), 'g/dreq', { key: 'c:a', act: 'unlock', x: 2, y: 1, ...d }, 'p1').dreq[0]; expect(at({ n: 17 }).n).toBe(17); for (const n of [0, 21, 1.5, '9', null]) expect(at({ n })).not.toHaveProperty('n'); expect(at({ act: 'search', n: 17 })).not.toHaveProperty('n');
});
test('@quick the DM\'s device rolls with the sent bonus against the DM\'s DC; the roll is in the feed, the DC is not told', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const { resolveDoors, putRawLocal, loadLocal, exportLocal, importLocal } = await import('../src/map/mappane.js');
  const go = (room, mod, lockDc, die) => { let g = ask(table(), mod); const t = { meta: { roomId: room }, view: () => ({ me: 'dm', game: g }), submit: (k, d) => { g = red(g, k, d); }, emit() {} };
    putRawLocal(t, JSON.stringify({ enc: encode(map()), unrevealed: [], secret: [], label: 'T', ...(lockDc ? { lockDc } : {}) })); resolveDoors(t, g, () => (die - 1) / 20); return { t, g, open: loadLocal(t).cells[1 * 8 + 2] === 'D', dc: loadLocal(t).lockDc }; };
  const a = go('l1', 5, 18, 13); expect(a.open).toBe(true); expect(a.g.dlog.at(-1).msg).toBe('Vex picks the lock (18).'); expect(a.g.feed.at(-1)).toMatchObject({ label: 'Vex tries the lock', notation: 'd20+5', total: 18, faces: [13] });
  const b = go('l2', 4, 18, 13); expect(b.open).toBe(false); expect(b.dc).toBe(18); expect(loadLocal(b.t).lockDcs).toEqual({ '2,1': 20 }); expect(loadLocal(a.t).lockDcs).toBeUndefined();   // PD-431: that lock is harder after a failure; the others are not
  expect([b.g.dlog.at(-1).msg, b.g.feed.at(-1).detail].join()).toBe('Vex fails to pick the lock (17).,d20: 13, +4. It stays locked.');
  const rec = exportLocal(b.t); expect(rec.lockDc).toBe(18); importLocal(a.t, rec); expect(loadLocal(a.t).lockDc).toBe(18);
  expect(go('l3', -1, 0, 14).open).toBe(true); expect(go('l4', undefined, 0, 12).open).toBe(false); expect(a.g.feed.at(-1).detail).toBe('d20: 13, +5. The lock opens; the door is still shut.');
});
test('@quick in a fight picking a lock is the action: once, on your turn; outside a fight it is free', () => {
  const g = table(); expect(ask(g, 3).dreq[0]).toMatchObject({ act: 'unlock', mod: 3 }); expect(ask(g, 99).dreq[0].mod).toBeUndefined();
  let f = red(red(g, 'g/enc'), 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }] }); const pd = { bag: { characters: [] }, attacksOf: () => [] }, door = x => legalActions(x, 'c:a', pd).find(a => a.id === 'door:2,1');
  expect(door(f)).toMatchObject({ group: 'action', ok: true }); const tried = ask(f, 3); expect(tried.enc.acts['c:a'].action).toBe(true); expect(tried.dreq).toHaveLength(1);
  const again = red(tried, 'g/dres', { id: tried.dreq[0].id, msg: 'x' }); expect(ask(again, 3)).toBe(again); expect(door(again)).toMatchObject({ ok: false }); f = red(f, 'g/endturn'); expect(ask(f, 3)).toBe(f);
});
