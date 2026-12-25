// v5.1: two Table instances over the library's loopback net: join, op sync, late join, whisper, dropped-forward repair. Node only.
import { test, expect } from '@playwright/test';
import { Table, PROTOCOL } from '../lib/game_table/src/table.js';
import { openLoopbackRoom } from '../lib/game_table/src/net-loopback.js';
import { game } from '../src/table/pd-game.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const mk = () => new Table({ appId: 'pd-test', game, net: openLoopbackRoom, storage: mem(), base: 'http://x/' });
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return; await new Promise(r => setTimeout(r, 20)); } throw new Error('timeout: ' + fn); };
async function pair() {
  const a = mk(); await a.start('DM');
  const b = mk(); b.meta = { ...a.meta }; await b.enter(); await until(() => b.view().ready); b.submit('join', { name: 'Thorn' });
  await until(() => a.view().members.length === 2 && b.view().members.length === 2);
  return { a, b };
}
const close = (...ts) => ts.forEach(t => { clearInterval(t.syncTimer); t.room?.leave(); });

test('@quick a roll and the DM projection reach the other table; the DM is the creator', async () => {
  const { a, b } = await pair();
  b.submit('g/roll', { roll: { label: 'Athletics', notation: '1d20+3', faces: [14], total: 17 } });
  a.submit('g/proj', { proj: { round: 1, rows: [{ name: 'Goblin', band: 'healthy' }] } });
  await until(() => a.view().game.feed.length === 1 && b.view().game.proj);
  expect(b.view().game.proj.rows[0].name).toBe('Goblin');
  expect(a.view().game.feed[0].label).toBe('Athletics');
  expect(JSON.stringify(a.view().game)).toBe(JSON.stringify(b.view().game));
  close(a, b);
});

test('@quick a late joiner catches up from the log, and a whisper is private and unlogged', async () => {
  const { a, b } = await pair();
  for (let i = 0; i < 5; i++) a.submit('g/roll', { roll: { label: 'r' + i, notation: '1d6', faces: [i + 1], total: i + 1 } });
  const c = mk(); c.meta = { ...a.meta }; await c.enter(); await until(() => c.view().ready); c.submit('join', { name: 'Wren' });
  await until(() => c.view().game.feed.length === 5);
  let got = null; const other = []; b.on('whisper', (u, d) => other.push(d)); c.on('whisper', (u, d) => { got = [u, d]; });
  expect(a.whisper(c.uid, { secret: 'tracker' })).toBe(true);
  await until(() => got);
  expect(got).toEqual([a.uid, { secret: 'tracker' }]); expect(other).toEqual([]);
  expect(JSON.stringify([...a.ops.values()])).not.toContain('tracker');
  close(a, b, c);
});

test('@quick anti-entropy re-sends an op whose forward was lost', async () => {
  const { a, b } = await pair();
  const send = a.room.send; a.room.send = async () => {};   // drop everything a sends
  a.submit('g/roll', { roll: { label: 'lost', notation: '1d4', faces: [2], total: 2 } });
  a.room.send = send; await new Promise(r => setTimeout(r, 150));
  expect(b.view().game.feed.length).toBe(0);
  b.room.send({ t: 'vv', pv: PROTOCOL, vv: b.vv() });   // what the 20 s gossip does
  await until(() => b.view().game.feed.length === 1);
  close(a, b);
});

test('@quick a reduce that throws is skipped, not fatal', async () => {
  const { reduce } = await import('../lib/game_table/src/reducer.js');
  const bad = { init: () => ({ n: 0 }), reduce: (g, op) => { if (op.d.boom) throw new Error('x'); return { n: g.n + 1 }; } };
  const ops = [{ a: 'u', s: 1, l: 1, k: 'create', d: {} }, { a: 'u', s: 2, l: 2, k: 'g/x', d: { boom: 1 } }, { a: 'u', s: 3, l: 3, k: 'g/x', d: {} }];
  expect(reduce(ops, bad).game.n).toBe(1);
});

test('@quick two loopback rooms in one process see each other even when sessionStorage is process-wide (Node 26 on CI)', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { value: mem(), configurable: true, writable: true });
  try { const { a, b } = await pair(); expect(b.view().members.length).toBe(2); close(a, b); }
  finally { if (had) Object.defineProperty(globalThis, 'sessionStorage', had); else delete globalThis.sessionStorage; }
});
