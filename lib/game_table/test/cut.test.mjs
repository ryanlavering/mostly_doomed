// The cut and folding only what is new: node test/cut.test.mjs
import assert from 'node:assert'
import {Table, PROTOCOL} from '../src/table.js'
import {reduce, opOrder} from '../src/reducer.js'
import {game} from '../src/game-highest-die.js'
import {makeHub} from './hub.mjs'

const mem = (limit = Infinity) => { const m = new Map(); return {m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (v.length > limit) throw new DOMException('full', 'QuotaExceededError'); m.set(k, v) }, removeItem: k => m.delete(k)} }
const hub = makeHub(), tables = []
const mk = (id, opts = {}) => { const net = opts.net || hub.device(id); const t = new Table({appId: 'cut-test', game, net, storage: mem(), cutAt: 30, cutKeep: 8, cutDelayMs: 1, ...opts}); t.net = net; tables.push(t); return t }
const sit = async (host, id, opts) => { const t = mk(id, opts); t.meta = {...host.meta, inviter: host.uid}; await t.enter(); await hub.idle(); t.submit('join', {name: id}); await hub.idle(); return t }
const open = async (names, opts) => { const host = mk(names[0], opts); host.meta = {tableId: 'x' + tables.length, roomId: 'r' + tables.length, password: 'p'}; await host.enter(); host.submit('create', {name: names[0]}); const out = [host]; for (const n of names.slice(1)) out.push(await sit(host, n, opts)); return out }
const play = async (ts, n) => { for (let i = 0; i < n; i++) { const t = ts[i % ts.length]; if (i % 7 === 0) t.submit('g/start', {players: ts.map(x => x.uid)}); t.submit('g/roll', {v: 1 + (i * 5) % 6}); await hub.idle() } }
const same = (ts, why) => { for (const t of ts.slice(1)) assert.deepEqual(t.st, ts[0].st, why) }

// ---- folding only what is new gives what folding everything gives, whatever order the ops arrive in ----
{
  let seq = {}, l = 0
  const op = (a, k, d = {}) => ({a, s: (seq[a] = (seq[a] || 0) + 1), l: ++l, k, d})
  const ops = [op('A', 'create', {name: 'A'}), op('B', 'join', {name: 'B'}), op('C', 'join', {name: 'C'}), op('A', 'g/start', {players: ['A', 'B', 'C']})]
  for (let i = 0; i < 60; i++) ops.push(i % 13 === 12 ? op('A', 'g/start', {players: ['A', 'B', 'C']}) : op('ABC'[i % 3], 'g/roll', {v: 1 + i % 6}))
  ops.push(op('C', 'leave'), op('A', 'handoff', {to: 'B'}), op('B', 'g/roll', {v: 2}), op('B', 'close'))
  const whole = reduce(ops, game)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 40; n++) {
    const t = new Table({appId: 'x', game, net: () => {}, storage: mem()}), mixed = n ? [...ops].sort(() => rnd() - 0.5) : ops
    for (let i = 0; i < mixed.length;) { const k = 1 + Math.floor(rnd() * 6); t.add(mixed.slice(i, i += k), null); assert.deepEqual(t.st, reduce([...t.ops.values()].sort(opOrder), game), 'order ' + n) }
    assert.deepEqual(t.st, whole)
  }
  // going on from a state leaves that state as it was
  const before = reduce(ops.slice(0, 40), game), copy = structuredClone(before)
  assert.deepEqual(reduce(ops.slice(40), game, before), whole); assert.deepEqual(before, copy)
}

// ---- the cut: the host makes it, everybody drops the same ops and agrees; one who joins afterwards does too ----
{
  const [a, b] = await open(['a', 'b'])
  await play([a, b], 50)
  assert.ok(a.cut && a.cut.n >= 1, 'the host cut'); assert.equal(b.cut.n, a.cut.n); assert.ok(a.ops.size < 30 && b.ops.size < 30)
  same([a, b], 'after a cut')
  const c = await sit(a, 'c')
  await hub.idle(); same([a, b, c], 'late joiner'); assert.equal(c.cut.n, a.cut.n); assert.ok(c.st.members.c.active)
  // a reload brings the same game back, and goes on
  a.persistNow(); const saved = JSON.parse(a.storage.getItem(a.key)); assert.equal(saved.v, 3); assert.ok(saved.cut)
  const a2 = mk('a', {net: a.net, storage: a.storage}); await a.room.leave(); clearInterval(a.syncTimer); await a2.resume(); await hub.idle()
  assert.deepEqual(a2.st, b.st, 'reload'); await play([a2, b, c], 40); same([a2, b, c], 'after a reload')
}

// ---- away over two cuts, with ops of its own: they came too late, everybody leaves them out and their author hears it ----
{
  const [a, b, c] = await open(['a2', 'b2', 'c2'])
  await play([a, b, c], 10)
  const refused = []; c.on('refused', e => refused.push(e))
  c.net.away(); c.submit('g/roll', {v: 6, late: true}); c.submit('g/roll', {v: 6, late: true})
  const first = a.cut?.n || 0
  await play([a, b], 80); assert.ok(a.cut.n >= first + 2, 'two cuts went by')
  c.net.back(); await hub.idle()
  same([a, b, c], 'away over two cuts'); assert.equal(c.cut.n, a.cut.n)
  assert.equal(refused.length, 2); assert.ok(refused.every(e => e.late && e.d.late))
  assert.ok(!JSON.stringify([...a.ops.values()]).includes('late'))
  await play([a, b, c], 90); same([a, b, c], 'and on'); assert.ok([...a.ops.values()].length < 30, 'the gap the refused ops left does not stop later cuts')
}

// ---- a cut arriving when newer ops are already here; an op the cut covers arriving afterwards ----
{
  const [a, b] = await open(['a3', 'b3'])
  await play([a, b], 12)
  const held = []; const take = b.takePart.bind(b); b.takePart = (...x) => held.push(x)
  await play([a, b], 40); assert.ok(a.cut && !b.cut)
  b.takePart = take; for (const x of held) b.takePart(...x)
  same([a, b], 'late cut'); assert.equal(b.cut.n, a.cut.n)
  const size = b.ops.size; b.add([{a: 'zz', s: 1, l: 2, k: 'g/roll', d: {v: 6}}], null); assert.equal(b.ops.size, size, 'too late')
}

// ---- only the host's cut counts ----
{
  const [a, b, c] = await open(['a4', 'b4', 'c4'])
  await play([a, b, c], 10)
  const st = structuredClone(b.st); st.title = 'mine now'
  const forged = {n: 9, l: c.lamport, by: c.uid, vv: c.vv(), st}
  c.room.send({t: 'cut', pv: PROTOCOL, n: 9, i: 0, of: 1, s: JSON.stringify(forged)}); await hub.idle()
  assert.equal(a.cut, null); assert.equal(b.cut, null); assert.notEqual(b.st.title, 'mine now')
}

// ---- the host hands over before and after a cut: the new one goes on from the cut they have ----
{
  const [a, b, c] = await open(['a5', 'b5', 'c5'])
  await play([a, b, c], 40); assert.ok(a.cut)
  c.net.away()
  const n = a.cut.n; a.submit('handoff', {to: b.uid}); await hub.idle(); await play([a, b], 60)
  assert.ok(b.cut.n > n, 'the new host cuts'); assert.equal(b.cut.by, b.uid); same([a, b], 'new host')
  c.net.back(); await hub.idle(); same([a, b, c], 'away over a change of host'); assert.equal(c.st.host, b.uid)
}

// ---- a save from before (no v) is read; one from a newer version is left alone and said so ----
{
  const [a] = await open(['a6'], {cutAt: 1e9})
  await play([a], 20); a.persistNow()
  const s = JSON.parse(a.storage.getItem(a.key)), old = mem(); old.setItem(a.key, JSON.stringify({meta: {...s.meta, roomId: 'old'}, lamport: s.lamport, ops: s.ops}))
  const t = mk('a6', {storage: old, cutAt: 1e9}); assert.equal(await t.resume(), true); assert.deepEqual(t.st, a.st)
  const newer = mem(), text = JSON.stringify({v: 4, something: 'else'}); newer.setItem(a.key, text)
  const u = mk('n6', {storage: newer}); assert.equal(await u.resume(), false); assert.match(u.view().versionNote, /newer version/); await assert.rejects(u.start('me'), /newer version/); assert.equal(newer.getItem(a.key), text)
}

// ---- another protocol is said in words, not left out in silence ----
{
  const [a, b] = await open(['a7', 'b7'])
  const size = a.ops.size; b.room.send({t: 'ops', ops: [{a: b.uid, s: 9, l: 99, k: 'g/roll', d: {}}]}); await hub.idle()
  assert.equal(a.ops.size, size); assert.match(a.view().versionNote, /older version/)
  b.room.send({t: 'vv', pv: PROTOCOL + 1, vv: {}}); await hub.idle(); assert.match(a.view().versionNote, /newer version/)
}

// ---- full storage: room is made and the write tried again, and only then is it said ----
{
  let spare = 3
  const [a] = await open(['a8'], {storage: mem(900), cutAt: 1e9, makeRoom: () => spare-- > 0})
  await play([a], 30); a.persistNow()
  assert.ok(spare < 0); assert.match(a.view().persistError, /Quota/)
  assert.ok(a.st.created, 'the game goes on')
}

for (const t of tables) { clearInterval(t.syncTimer); clearTimeout(t.persistTimer); clearTimeout(t.cutTimer) }
console.log('cut ok')
