// Run 13, friction 035: a hidden 2x2 monster came into view with one cell still dark; the table refused the token and the monster was gone from everywhere.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';

const store = {};
async function scene({ dark = [], staged, pos = [] }) {
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const M = await import('../src/map/mappane.js'), m = makeMap(10, 8), sent = []; let n = 0, g = { ...game.init(), dm: 'dm' };
  const t = { meta: { roomId: 'reveal' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); } };
  expect(M.loadMapRecord(t, { enc: encode(m), unrevealed: dark, secret: [], name: 'R' })).toBe(true);
  M.hideInScene(t, { monsters: staged }); M.publishMap(t, g); for (const [key, x, y] of pos) t.submit('g/place', { key, x, y });
  t.submit('g/enc', {}); sent.length = 0;
  return { M, t, sent, g: () => g, hidden: () => Object.keys(M.loadLocal(t).staged || {}) };
}

test('@quick a big monster partly in the dark comes onto the board where it was, and stays there', async () => {
  const T = await scene({ dark: ['5,5'], staged: [{ key: 'm:Elk 1', x: 5, y: 4, sz: 2 }], pos: [['c:a', 1, 1]] });
  expect(T.M.revealDue(T.t, T.g())).toBe(1); expect(T.g().pos['m:Elk 1']).toMatchObject({ x: 5, y: 4, sz: 2 }); expect(T.hidden()).toEqual([]);
  T.t.submit('g/map', { enc: encode({ ...T.g().map }), label: 'R' }); expect(T.g().pos['m:Elk 1']).toBeTruthy();
});
test('@quick a hidden monster nobody can see any of stays hidden', async () => {
  const T = await scene({ dark: ['5,4', '6,4', '5,5', '6,5'], staged: [{ key: 'm:Elk 1', x: 5, y: 4, sz: 2 }] });
  expect(T.M.revealDue(T.t, T.g())).toBe(0); expect(T.sent).toEqual([]); expect(T.hidden()).toEqual(['m:Elk 1']);
});
test('@quick somebody already stands there: the monster appears on the nearest free spot, never on top of anyone', async () => {
  const T = await scene({ staged: [{ key: 'm:Orc 1', x: 4, y: 4 }, { key: 'm:Orc 2', x: 5, y: 4 }], pos: [['c:a', 4, 4]] });
  T.M.revealDue(T.t, T.g()); const p = T.g().pos; expect(p['m:Orc 1']).toBeTruthy(); expect(p['m:Orc 2']).toMatchObject({ x: 5, y: 4 });
  expect(Math.max(Math.abs(p['m:Orc 1'].x - 4), Math.abs(p['m:Orc 1'].y - 4))).toBe(1); expect(new Set(Object.values(p).map(o => o.x + ',' + o.y)).size).toBe(3); expect(T.hidden()).toEqual([]);
});
test('@quick no room at all: it waits in hiding and nothing is sent; the DM alone may place into the dark, never into rock', async () => {
  const T = await scene({ staged: [{ key: 'm:Orc 1', x: 4, y: 4 }], pos: Array.from({ length: 49 }, (_, i) => ['c:p' + i, 1 + i % 7, 1 + Math.floor(i / 7)]) });
  expect(T.M.revealDue(T.t, T.g())).toBe(0); expect(T.sent).toEqual([]); expect(T.hidden()).toEqual(['m:Orc 1']);
  const D = await scene({ dark: ['5,5', '8,6'], staged: [] }), put = d => { D.t.submit('g/place', { key: 'm:Elk 1', ...d }); return !!D.g().pos['m:Elk 1']; };
  expect(put({ x: 5, y: 4, sz: 2 })).toBe(false); expect(put({ x: 8, y: 6, sz: 1, fog: true })).toBe(false); expect(put({ x: 9, y: 4, sz: 2, fog: true })).toBe(false); expect(put({ x: 5, y: 4, sz: 2, fog: true })).toBe(true);
});
