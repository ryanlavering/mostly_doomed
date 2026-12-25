// Signed actions and signed cuts, with real WebCrypto keys over the in-memory net: node test/signed.test.mjs
import assert from 'node:assert'
import {Table, PROTOCOL} from '../src/table.js'
import {newIdentity, keyOfJwk, signWith, verify, userIdOf} from '../src/identity.js'
import {game} from '../src/game-highest-die.js'
import {makeHub} from './hub.mjs'

const mem = () => { const m = new Map(); return {m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)} }
const hub = makeHub({sign: true}), tables = []
const mk = async (name, opts = {}) => { const net = opts.net || await hub.device(name); const t = new Table({appId: 'signed-test', game, net, storage: mem(), cutAt: 30, cutKeep: 8, cutDelayMs: 1, ...opts}); t.net = net; tables.push(t); return t }
const sit = async (host, name, opts) => { const t = await mk(name, opts); t.meta = {...host.meta, inviter: host.uid}; await t.enter(); await hub.idle(); t.submit('join', {name}); await hub.idle(); return t }
const open = async (names, opts) => { const host = await mk(names[0], opts); await host.start(names[0]); await hub.idle(); const out = [host]; for (const n of names.slice(1)) out.push(await sit(host, n, opts)); return out }
const play = async (ts, n) => { for (let i = 0; i < n; i++) { const t = ts[i % ts.length]; if (i % 7 === 0) t.submit('g/start', {players: ts.map(x => x.uid)}); t.submit('g/roll', {v: 1 + (i * 5) % 6}); await hub.idle() } }
const same = (ts, why) => { for (const t of ts.slice(1)) assert.deepEqual(t.st, ts[0].st, why) }
const close = () => { for (const t of tables.splice(0)) { clearInterval(t.syncTimer); clearTimeout(t.persistTimer); clearTimeout(t.cutTimer); t.room?.leave() } }
// what a changed page can do: send anything, signed with its own key only
const opText = (tableId, o) => JSON.stringify(['game_table/op/1', tableId, o.a, o.s, o.l, o.k, o.d])
const signed = async (t, op, tableId = t.meta.tableId) => ({...op, g: await t.room.sign(opText(tableId, op))})
const sendOps = async (t, to, ops, keys = t.keysFor([t.uid, ...ops.map(o => o.a)])) => { await t.room.send({t: 'ops', pv: PROTOCOL, ops, keys}, to); await hub.idle() }
const sendCut = async (t, to, c) => {
  const cut = {hosts: [], ...c}; cut.g = await t.room.sign(JSON.stringify(['game_table/cut/1', t.meta.tableId, cut.n, cut.l, cut.by, cut.vv, cut.hosts, cut.st]))
  await t.room.send({t: 'cut', pv: PROTOCOL, n: cut.n, i: 0, of: 1, s: JSON.stringify(cut), keys: t.keysFor([t.uid, cut.by, ...cut.hosts.map(o => o.a)])}, to); await hub.idle()
}
const fake = (t, extra = {}) => { const st = structuredClone(t.st); st.title = 'mine now'; return {n: (t.cut?.n || 0) + 5, l: t.lamport + 5, by: t.uid, vv: t.vv(), st, ...extra} }

// ---- the id is the hash of the key; a signature is for that id and that text ----
{
  const me = await newIdentity(), other = await newIdentity(), key = keyOfJwk(me.signPubJwk), g = await signWith(me.privateKey, 'x')
  assert.equal(me.userId, await userIdOf(key)); assert.match(me.userId, /^[0-9A-Za-z]{22}$/)
  assert.equal(await verify(me.userId, key), true); assert.equal(await verify(me.userId, key, 'x', g), true)
  assert.equal(await verify(me.userId, key, 'y', g), false)
  assert.equal(await verify(other.userId, key), false, 'not their key'); assert.equal(await verify(me.userId, 'junk'), false); assert.equal(await verify(me.userId, key, 'x', '!!'), false)
}

// ---- a table plays signed: everybody agrees, what is sent carries signatures, nothing held is checked again ----
{
  const [a, b, c] = await open(['a1', 'b1', 'c1'], {cutAt: 1e9})
  await play([a, b, c], 12); same([a, b, c], 'signed play')
  assert.equal(a.meta.founder, a.uid); assert.ok([...b.ops.values()].every(o => o.g)); assert.equal(a.dropped + b.dropped + c.dropped, 0)
  const n = hub.checks; await sendOps(a, b.uid, [...a.ops.values()]); assert.equal(hub.checks, n, 'held: not verified again')
  close()
}

// ---- forged (another's name), changed, of another table, a key that is not theirs: dropped, counted and not passed on ----
{
  const [a, b, c] = await open(['a2', 'b2', 'c2'], {cutAt: 1e9})
  await play([a, b, c], 6)
  const before = JSON.stringify(a.st), size = c.ops.size
  const next = (t, k = 'close', d = {}) => ({a: t.uid, s: (a.top.get(t.uid) || 0) + 1, l: a.lamport + 1, k, d})
  await sendOps(b, a.uid, [await signed(b, next(a))])   // b in the host's name, signed by b
  await sendOps(b, a.uid, [next(a)])   // no signature at all
  const real = await signed(b, next(b, 'g/roll', {v: 1}))
  await sendOps(b, a.uid, [{...real, d: {v: 6}}])   // changed on the way
  await sendOps(b, a.uid, [{...real, a: c.uid}])
  await sendOps(b, a.uid, [await signed(b, next(b, 'g/roll', {v: 6}), 'another-table')])
  assert.equal(a.dropped, 5); assert.equal(JSON.stringify(a.st), before); assert.equal(c.ops.size, size, 'not forwarded'); assert.equal(JSON.stringify(c.st), before)
  // a key that does not hash to the id is not taken, so a forger cannot bring their own for somebody else
  const d = await mk('d2'); d.meta = {...a.meta}; await d.enter(); await hub.idle(); assert.ok(d.keys.has(a.uid))
  const fresh = await mk('e2'); fresh.meta = {...a.meta, roomId: 'elsewhere'}; await fresh.enter()
  const forged = await signed(b, {a: a.uid, s: 1, l: 1, k: 'create', d: {name: 'not A'}})
  await fresh.receive([forged], {[a.uid]: b.keys.get(b.uid)}, 'x')
  assert.equal(fresh.keys.has(a.uid), false); assert.equal(fresh.ops.size, 0); assert.equal(fresh.waiting.size, 1, 'it waits for the real key')
  await fresh.receive([], {[a.uid]: a.keys.get(a.uid)}, 'x'); assert.equal(fresh.ops.size, 0, 'and with the real key it fails'); assert.equal(fresh.dropped, 1)
  close()
}

// ---- an action whose key is not there yet waits, and is not lost; the queue is bounded ----
{
  const [a, b] = await open(['a3', 'b3'], {cutAt: 1e9})
  const x = await mk('x3'); x.meta = {...a.meta, roomId: 'alone3'}; await x.enter(); await hub.idle()
  await x.receive([...a.ops.values()], {}, 'p'); assert.equal(x.ops.size, 0); assert.equal(x.waiting.size, a.ops.size); assert.equal(x.st.created, false)
  await x.receive([], a.keysFor([a.uid, b.uid]), 'p'); assert.equal(x.waiting.size, 0); assert.deepEqual(x.st, a.st)
  await x.receive(Array.from({length: 1200}, (_, i) => ({a: 'nobody', s: i + 1, l: i + 1, k: 'g/roll', d: {}, g: 'z'})), {}, 'p'); assert.equal(x.waiting.size, 1000)
  close()
}

// ---- only the founder starts the table: a member's own action dated before it does not make them the host ----
{
  const [a, b] = await open(['a4', 'b4'], {cutAt: 1e9})
  await sendOps(b, a.uid, [await signed(b, {a: b.uid, s: 9, l: 0, k: 'create', d: {name: 'B'}})])
  assert.equal(a.st.host, a.uid); assert.equal(a.dropped, 1)
  close()
}

// ---- what we say after an action arrives after it, though the signature takes time ----
{
  const [a, b] = await open(['a5', 'b5'], {cutAt: 1e9})
  const seen = []; b.on('whisper', () => seen.push(b.ops.size))
  const n = b.ops.size; for (let i = 0; i < 5; i++) a.submit('g/roll', {v: 1}); a.whisper(b.uid, 'now'); await hub.idle()
  assert.deepEqual(seen, [n + 5])
  close()
}

// ---- the cut: the host's is taken, another's is not, though signed by its maker ----
{
  const [a, b, c] = await open(['a6', 'b6', 'c6'], {cutAt: 1e9})
  await play([a, b, c], 6)
  await sendCut(c, b.uid, fake(c)); assert.equal(b.cut, null); assert.notEqual(b.st.title, 'mine now')
  await sendCut(c, b.uid, fake(c, {by: a.uid})); assert.equal(b.cut, null, 'in the host\'s name')
  const move = await signed(c, {a: c.uid, s: 90, l: c.lamport + 1, k: 'handoff', d: {to: c.uid}})
  await sendCut(c, b.uid, fake(c, {hosts: [move]})); assert.equal(b.cut, null, 'a handoff by one who was not the host moves nothing')
  for (const t of [a, b, c]) t.cutAt = 10
  await play([a, b, c], 20); assert.ok(a.cut?.g && b.cut && c.cut); assert.equal(b.cut.by, a.uid); same([a, b, c], 'after a cut')
  close()
}

// ---- away over a change of host: the signed handoff comes with the cut and is followed; a cut without it is refused ----
{
  const [a, b, c] = await open(['a7', 'b7', 'c7'])
  await play([a, b, c], 6)
  c.net.away()
  a.submit('handoff', {to: b.uid}); await hub.idle(); await play([a, b], 80)
  assert.equal(b.cut.by, b.uid); assert.equal(b.cut.hosts.length, 1); assert.ok(![...b.ops.values()].some(o => o.k === 'handoff'), 'folded away')
  const without = {...b.cut, n: b.cut.n + 1, hosts: []}
  c.net.back(); c.takePart = () => {}; await hub.idle(); delete c.takePart   // back, the real cut not yet through
  await sendCut(b, c.uid, without); assert.equal(c.cut, null, 'no chain, no cut'); assert.equal(c.st.host, a.uid)
  b.sendCut(c.uid); await hub.idle()
  assert.equal(c.st.host, b.uid); same([a, b, c], 'followed'); await play([a, b, c], 60); same([a, b, c], 'and on')
  // two moves and a host that leaves: followed too
  c.net.away(); b.submit('handoff', {to: a.uid}); await hub.idle(); a.submit('leave'); await hub.idle(); await play([b], 80)
  assert.equal(b.cut.by, b.uid); c.net.back(); await hub.idle(); same([b, c], 'handoff, then leave')
  close()
}

// ---- somebody not yet seated takes a cut from whoever let them in, and from nobody else ----
{
  const [a, b, c] = await open(['a8', 'b8', 'c8'])
  await play([a, b, c], 60); assert.ok(b.cut)
  const d = await mk('d8'); d.meta = {...a.meta, inviter: b.uid}; a.net.away(); c.takePart = () => {}
  const b2 = b.takePart; b.takePart = () => {}; b.sendCut = () => {}
  await d.enter(); await hub.idle(); assert.equal(d.cut, null)
  await sendCut(c, d.uid, fake(c)); assert.equal(d.cut, null, 'a member who did not let them in'); assert.notEqual(d.st.title, 'mine now')
  delete b.sendCut; b.takePart = b2; b.sendCut(d.uid); await hub.idle(); assert.equal(d.cut.by, a.uid, 'the host\'s cut, passed on by the inviter')
  d.submit('join', {name: 'd'}); a.net.back(); delete c.takePart; await hub.idle(); same([a, b, c, d], 'newcomer')
  // the whole way in, with a real invite from a member who is not the host
  let code; const inv = await b.createInvite(); code = inv.code; b.on('join-request', r => r.approve())
  const e = await mk('e8'); await e.join(code, 'e'); await hub.idle(); inv.close()
  assert.equal(e.meta.inviter, b.uid); assert.equal(e.meta.founder, a.uid); same([a, b, c, d, e], 'by invite')
  close()
}

// ---- a table saved by version 2 goes on: the same people, the same game, one signed cut ----
for (const [run, many] of [[1, 60], [2, 10]]) {   // with a cut already, and without
  const names = ['a', 'b', 'c'].map(n => n + '9' + run)
  const was = await open(names, {cutAt: run === 1 ? 30 : 1e9})
  await play(was, many)
  const keep = structuredClone(was[0].st), saves = was.map(t => {
    t.persistNow(); const s = JSON.parse(t.storage.getItem(t.key)), bare = o => { const {g, ...x} = o; return x }
    const cut = s.cut && (({g, hosts, ...x}) => x)(s.cut)
    return JSON.stringify({v: 2, meta: {tableId: s.meta.tableId, roomId: 'up' + run, password: s.meta.password}, lamport: s.lamport, cut, ops: s.ops.map(bare)})
  })
  close()
  const now = []
  const back = async i => { const storage = mem(); storage.setItem('game_table/v1', saves[i]); const t = await mk(names[i], {storage, cutAt: 1e9}); assert.equal(await t.resume(), true); await hub.idle(); now[i] = t; return t }
  await back(1); await back(2)
  assert.deepEqual(now[1].st, keep); assert.equal(now[1].dropped, 0, 'what cannot be checked is not passed on')
  await back(0); await new Promise(r => setTimeout(r, 20)); await hub.idle()
  assert.ok(now[0].cut.g, 'the host cut at once'); assert.equal(now[0].ops.size, 0)
  for (const t of now) { assert.equal(t.cut.g, now[0].cut.g); assert.deepEqual(t.st, keep, 'the same game') }
  assert.equal(now[0].recut, false)
  await play(now, 9); same(now, 'and on')
  now[0].persistNow(); const saved = JSON.parse(now[0].storage.getItem('game_table/v1'))
  assert.equal(saved.v, 3); assert.ok(saved.keys[now[1].uid]); assert.ok(!saved.recut)
  const newcomer = await sit(now[0], 'n9' + run, {cutAt: 1e9}); same([...now, newcomer], 'a newcomer after the upgrade')
  close()
}

// ---- the page closed before our cut was signed: it is signed on the way back, and passed on ----
{
  const [a] = await open(['a11'], {cutAt: 1e9})
  await play([a], 10); a.cutAt = 1; a.signCut = () => {}; assert.equal(a.makeCut(), true); a.persistNow()
  const {net, storage, cut} = a; assert.ok(!cut.g); close()
  const a2 = await mk('a11', {net, storage, cutAt: 1e9}); await a2.resume(); await hub.idle(); assert.ok(a2.cut.g)
  const b = await sit(a2, 'b11'); same([a2, b], 'passed on')
  close()
}

// ---- a long catch-up: 1200 actions checked ----
{
  const [a, b] = await open(['a10', 'b10'], {cutAt: 1e9})
  for (let i = 0; i < 1200; i++) (i % 2 ? b : a).submit('g/roll', {v: 1 + i % 6, label: 'Athletics check', faces: [14], total: 17})
  await hub.idle(); same([a, b])
  const c = await mk('c10', {cutAt: 1e9}); c.meta = {...a.meta}; const n = hub.checks, size = a.ops.size, t0 = performance.now()
  await c.enter(); while (c.ops.size < size) await new Promise(r => setTimeout(r, 5))
  const ms = performance.now() - t0; await hub.idle()
  console.log(`catch-up of ${size} ops: ${Math.round(ms)} ms, ${hub.checks - n} checks`)
  assert.ok(ms < 5000); same([a, b, c], 'caught up'); assert.ok(hub.checks - n <= size, 'once each, though two peers send everything')
  close()
}

// ---- a send that never ends (a phone that went away while it was brought up to date) holds up nobody else ----
{
  const [a, b, c] = await open(['a11', 'b11', 'c11'], {cutAt: 1e9})
  await play([a, b, c], 6)
  const send = a.room.send; a.room.send = (m, to) => to === c.uid ? new Promise(() => {}) : send(m, to)
  a.sendMissing(c.uid, {}); a.submit('g/roll', {v: 3}); await hub.idle()
  assert.equal(b.ops.size, a.ops.size, 'the others still get what is new')
  close()
}

console.log('signed ok')
