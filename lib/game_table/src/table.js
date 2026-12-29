// Table core: no DOM. Invites + admission over a throwaway lobby room, then a full mesh table room where every device holds the whole op log.
import {openRoom as defaultOpenRoom} from './net.js'
import {reduce, opKey, opOrder} from './reducer.js'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const b64u = {
  enc: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))
}
export function randomId(n = 16) {
  const b = crypto.getRandomValues(new Uint8Array(n))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// An invite code is the lobby secret + the inviter's peer id + the app id. It carries no table credentials: those are only sent after "Confirm".
export function parseInvite(text) {
  const m = /TBL1\.([A-Za-z0-9_-]+)/.exec(text || '')
  if (!m) return null
  try {
    const o = JSON.parse(b64u.dec(m[1]))
    return o && o.l && o.p ? o : null
  } catch { return null }
}

export const PROTOCOL = 3   // bump when message shapes change incompatibly; peers of another version are told so (view().versionNote)
export const SAVE_V = 3   // the shape of the saved table; a newer one is left as it is
export const CUT_AT = 1200, CUT_KEEP = 400   // at CUT_AT ops the host folds all but the newest CUT_KEEP into a cut
const PART = 48000   // characters of a cut in one message
const OLDER = 'Somebody at this table has an older version of the game. Ask them to reload the page.', NEWER = 'Somebody at this table has a newer version of the game. Reload the page to get it.'
const NEWER_SAVE = 'A newer version of the game is needed: the table saved on this device was made by one. Reload the page.'
const plain = v => JSON.parse(JSON.stringify(v))
// What a signature covers. The table's id stops a thing of one table being played into another.
const opText = (tableId, o) => JSON.stringify(['game_table/op/1', tableId, o.a, o.s, o.l, o.k, o.d])
const cutText = (tableId, c) => JSON.stringify(['game_table/cut/1', tableId, c.n, c.l, c.by, c.vv, c.hosts, c.st])
const soundOp = o => !!o && typeof o.a === 'string' && Number.isSafeInteger(o.s) && Number.isSafeInteger(o.l) && typeof o.k === 'string'
const NOGAME = {init: () => null, reduce: g => g}
// The actions that moved the host, or can change who is next: what somebody who was away follows from the host they knew to the maker of a cut (few).
function hostMoves(from, ops) {
  let st = from ? {...from, game: null} : reduce([], NOGAME)
  return ops.filter(o => { const next = reduce([o], NOGAME, st), moved = (o.k === 'handoff' && next.host !== st.host) || (o.k === 'leave' && !!st.members[o.a]?.active); st = next; return moved })
}
const WAIT = 1000, BACKLOG = 2000, PARTS = 8   // bounds: actions waiting for a key, messages of one sender not yet checked, cuts half arrived
// A cut is {n, l, by, vv, hosts, st, g}: the state `st` after every op up to lamport `l`, how far each author's ops reach into it, who made it, a number that only grows, the actions that moved the host (`hosts`) and its maker's signature.
// An op it covers is either in it or came too late: every device leaves it out.
const covered = (op, cut) => !!cut && (op.l <= cut.l || op.s <= (cut.vv[op.a] || 0))
const soundCut = c => !!c && Number.isInteger(c.n) && Number.isInteger(c.l) && typeof c.by === 'string' && !!c.vv && typeof c.vv === 'object' && !!c.st && !!c.st.members && Array.isArray(c.st.order)
const SYNC_MS = 20000   // anti-entropy: re-announce the version vector so a dropped forward is re-sent

export class Table {
  // makeRoom: asked when the device's storage is full; frees something and says true, or false when there is nothing left to give up.
  constructor({appId, base = '', game, net = defaultOpenRoom, storage = globalThis.localStorage, key = 'game_table/v1', lobbyTtlMs = 15 * 60e3, cutAt = CUT_AT, cutKeep = CUT_KEEP, cutDelayMs = 500, makeRoom = null}) {
    Object.assign(this, {appId, base, game, openRoom: net, storage, key, lobbyTtlMs, cutAt, cutKeep, cutDelayMs, makeRoom})
    this.h = {}
    this.meta = null; this.room = null; this.uid = null
    this.peers = new Set(); this.online = new Set(); this.userPeer = {}
    this.status = ''; this.versionNote = null; this.newerSave = false
    this.signed = false; this.dropped = 0; this.gen = 0
    this.clearLog()
  }

  clearLog() {
    clearTimeout(this.cutTimer); this.cutTimer = null
    this.ops = new Map(); this.lamport = 0; this.cut = null; this.last = null; this.seenCut = 0; this.parts = new Map()
    this.top = new Map(); this.run = new Map()   // per author: the highest seq held or cut, and how far they are held without a gap
    this.st = reduce([], this.game)
    // Signed actions: the keys we know, what waits for one, what is being checked, what is ours and not signed yet. `gen` ends the work of an earlier table.
    this.gen++; this.keys = new Map(); this.waiting = new Map(); this.checking = new Map(); this.toSign = []; this.inbox = new Map(); this.out = Promise.resolve(); this.recut = false
  }

  index(op) {
    const a = op.a; let n = this.run.get(a) ?? this.cut?.vv[a] ?? 0
    while (this.ops.has(a + ':' + (n + 1))) n++
    this.run.set(a, n); this.top.set(a, Math.max(op.s, this.top.get(a) || 0, n))
  }

  on(ev, fn) { (this.h[ev] ||= new Set()).add(fn); return () => this.h[ev].delete(fn) }
  emit(ev, ...a) { (this.h[ev] || []).forEach(fn => { try { fn(...a) } catch (e) { console.error(e) } }) }
  setStatus(s) { this.status = s; this.emit('state') }

  get active() { return !!this.meta }
  get iAmHost() { return this.st.host === this.uid }

  // ---- lifecycle ----
  async start(name) {
    if (this.newerSave) throw new Error(NEWER_SAVE)
    if (this.meta || this.ops.size) await this.forget()   // a table resumed in the background must not sit under the new one (its ops would merge into it)
    this.meta = {tableId: randomId(8), roomId: 'T' + randomId(), password: randomId(), alone: true}   // `alone`: nobody was ever invited, so nobody can come, and the network is left in peace
    await this.enter()
    this.meta.founder = this.uid   // only they can have started this table: an action signed by another and dated before the start does not take it over
    this.submit('create', {title: `${name}'s table`, name})
  }

  async resume() {
    let saved
    try { saved = JSON.parse(this.storage.getItem(this.key) || 'null') } catch { saved = null }
    if (!saved) return false
    if (saved.v > SAVE_V) { this.newerSave = true; this.emit('state'); return false }
    if (!saved.meta) return false
    this.clearLog()
    this.meta = saved.meta; this.lamport = saved.lamport || 0
    if (soundCut(saved.cut)) { this.cut = saved.cut; for (const [a, s] of Object.entries(this.cut.vv)) { this.run.set(a, s); this.top.set(a, s) } }
    this.keys = new Map(Object.entries(saved.keys || {}))   // our own storage is believed: nothing read from it is checked again
    for (const op of saved.ops || []) this.ops.set(opKey(op), op)
    for (const op of this.ops.values()) this.index(op)
    this.recompute()
    // Going over from version 2: the host cuts at once, over everything, so that everybody starts from one signed cut.
    this.recut = !((saved.v | 0) >= 3) || !!saved.recut
    this.meta.founder ||= [...this.ops.values()].find(o => o.k === 'create')?.a
    await this.enter()
    return true
  }

  async join(code, name, {timeoutMs = 3 * 60e3} = {}) {
    if (this.newerSave) throw new Error(NEWER_SAVE)
    const inv = parseInvite(code)
    if (!inv) throw new Error('That does not look like a table invite.')
    this.setStatus('Contacting the table…')
    const lobby = this.openRoom({appId: inv.a || this.appId, roomId: 'L' + inv.l.slice(0, 12), password: inv.l})
    let timer, poll
    try {
      const admit = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Nobody confirmed in time. Ask for a fresh invite.')), timeoutMs)
        lobby.onMessage((m, ctx) => {
          if (ctx.peerId !== inv.p) return // only the inviter named in the code may admit us
          if (m.t === 'admit' && (m.pv || 1) !== PROTOCOL) reject(new Error((m.pv || 1) < PROTOCOL ? 'That table runs an older version of the game. Ask them to reload the page.' : 'That table runs a newer version of the game. Reload the page to get it.'))
          else if (m.t === 'admit') resolve({m, inviter: ctx.userId})
          else if (m.t === 'deny') reject(new Error('The table declined your request.'))
        })
        let sent = false
        poll = setInterval(async () => {
          try {
            if (!(await lobbyPeers(lobby)).includes(inv.p)) return
            await lobby.send({t: 'hello', pv: PROTOCOL, name: String(name).slice(0, 24)}, inv.p)
            if (!sent) { sent = true; this.setStatus('Waiting for them to confirm…') }
          } catch (e) { console.warn(e) }
        }, 1500)
      })
      const {m, inviter} = await admit
      this.meta = {tableId: m.tableId, roomId: m.roomId, password: m.password, founder: m.founder, inviter}
      this.lamport = Math.max(this.lamport, m.lamport || 0) // our join must sort after everything the inviter had seen
      await this.enter()
      for (let i = 0; i < 80 && !this.st.created; i++) await sleep(250) // let the first sync land before announcing ourselves
      this.submit('join', {name, by: inviter})
    } catch (e) {
      this.meta = null
      throw e
    } finally {
      clearTimeout(timer); clearInterval(poll)
      lobby.leave().catch(() => {})
      this.setStatus('')
    }
  }

  // Open an invite lobby. Anyone at the table can do this; whoever's invite is scanned gets the "Confirm?" prompt.
  // With `onRequest`, this invite's requests ({name, approve, deny}) go to it alone, and no 'join-request' goes out.
  async createInvite({onRequest = null} = {}) {
    if (!this.meta) throw new Error('No table')
    if (this.meta.alone) { delete this.meta.alone; this.persistNow(); this.room?.connect?.() }   // kept at once: whoever is let in must find us after a reload too
    const secret = randomId()
    const lobby = this.openRoom({appId: this.appId, roomId: 'L' + secret.slice(0, 12), password: secret})
    const self = await lobby.self()
    const code = 'TBL1.' + b64u.enc(JSON.stringify({l: secret, p: self.peerId, a: this.appId}))
    const seen = new Set()
    let approved = false
    lobby.onMessage((m, ctx) => {
      if (m.t !== 'hello' || seen.has(ctx.peerId)) return
      seen.add(ctx.peerId)
      const reply = d => lobby.send(d, ctx.peerId).catch(() => {})
      if ((m.pv || 1) !== PROTOCOL) { this.otherVersion(m.pv || 1); reply({t: 'deny'}); return }
      const request = {
        name: String(m.name || 'Someone').slice(0, 24),
        approve: () => { const {tableId, roomId, password, founder} = this.meta; approved = true; reply({t: 'admit', pv: PROTOCOL, tableId, roomId, password, founder, lamport: this.lamport}) },
        deny: () => reply({t: 'deny'})
      }
      if (onRequest) onRequest(request); else this.emit('join-request', request)
    })
    const ttl = setTimeout(() => close(), this.lobbyTtlMs)
    // After an approval, keep the lobby up a few seconds so the admit message is delivered even if the dialog is closed at once.
    const close = () => { clearTimeout(ttl); setTimeout(() => lobby.leave().catch(() => {}), approved ? 8000 : 0) }
    return {code, url: this.base ? `${this.base}#${code}` : code, close}
  }

  async leave() {
    if (this.room) { this.submit('leave'); await sleep(500) }
    await this.forget()
  }

  // Private message to one member (not logged, not replicated). The receiver gets a 'whisper' event (uid, data). Returns false if that member is not connected.
  whisper(uid, data) {
    const peer = this.userPeer[uid]
    if (!peer || !this.peers.has(peer)) return false
    this.post(room => { room.send({t: 'w', pv: PROTOCOL, d: data}, peer).catch(() => {}) }); return true   // behind our actions that are still being signed: it may speak of them
  }

  async forget() {
    clearInterval(this.syncTimer)
    try { await this.room?.leave() } catch {}
    this.room = null; this.meta = null; this.uid = null
    this.peers = new Set(); this.online = new Set(); this.versionNote = null
    this.clearLog()
    try { this.storage.removeItem(this.key) } catch {}
    this.emit('state')
  }

  // ---- table room ----
  async enter() {
    const room = this.room = this.openRoom({appId: this.appId, roomId: this.meta.roomId, password: this.meta.password, quiet: !!this.meta.alone})
    this.uid = (await room.self()).userId
    this.signed = !!(room.sign && room.verify && room.key)   // a transport without them (loopback) has no signatures, and nothing is asked for
    if (this.signed) this.keys.set(this.uid, await room.key()); else this.recut = false
    const refreshPresence = () => { this.online = new Set([...room.users(), this.uid]); this.emit('state') }
    room.onMessage((m, ctx) => {
      if (!m) return
      if ((m.pv || 1) !== PROTOCOL) return this.otherVersion(m.pv || 1)
      this.inOrder(ctx.peerId, () => {
        if (m.t === 'vv') { this.seenCut = Math.max(this.seenCut, m.cn | 0); if (this.cut && (m.cn | 0) < this.cut.n) this.sendCut(ctx.peerId); this.sendMissing(ctx.peerId, m.vv) }
        else if (m.t === 'cut') return this.takePart(m, ctx.peerId, ctx.userId)
        else if (m.t === 'ops' && Array.isArray(m.ops)) return this.signed ? this.receive(m.ops, m.keys, ctx.peerId) : this.add(m.ops, ctx.peerId)
        else if (m.t === 'w') this.emit('whisper', ctx.userId || ctx.peerId, m.d)   // private, unlogged
      })
    })
    room.onPeerJoin(c => { this.peers.add(c.peerId); this.userPeer[c.userId || c.peerId] = c.peerId; room.send(this.vvMsg(), c.peerId).catch(() => {}) })
    room.onPeerLeave(c => { this.peers.delete(c.peerId) })
    clearInterval(this.syncTimer)
    this.syncTimer = setInterval(() => { if (this.peers.size) room.send(this.vvMsg()).catch(() => {}) }, SYNC_MS)
    room.onUserJoin(refreshPresence); room.onUserLeave(refreshPresence)
    refreshPresence()
    // Ours and not signed yet: saved by version 2, or the page closed before it was done.
    if (this.signed) for (const op of [...this.ops.values()].sort(opOrder)) if (op.a === this.uid && !op.g) this.signSoon(op)
    if (this.signed && this.cut && !this.cut.g && this.cut.by === this.uid && Array.isArray(this.cut.hosts)) this.signCut(this.cut)   // the page closed before our cut was signed
    this.persist(); this.cutSoon()
  }

  // What one peer sends is dealt with in the order they sent it. Checking takes time, so each has a queue; with no signatures there is nothing to wait for.
  inOrder(peer, fn) {
    if (!this.signed) return fn()
    const q = this.inbox.get(peer) || {p: Promise.resolve(), n: 0}, gen = this.gen
    if (q.n >= BACKLOG) return   // dropped: the next version vector brings it again
    this.inbox.set(peer, q); q.n++
    q.p = q.p.then(() => gen === this.gen ? fn() : null).catch(e => console.error(e)).then(() => { q.n-- })
  }

  // What we send leaves in the order we did it, though a signature is made in the background.
  post(fn) {
    const room = this.room, gen = this.gen, run = () => gen === this.gen && room ? fn(room) : null
    if (!this.signed) return void run()
    this.out = this.out.then(run).catch(e => console.error('send failed', e))
  }

  keysFor(uids) { return Object.fromEntries([...new Set(uids)].filter(u => this.keys.has(u)).map(u => [u, this.keys.get(u)])) }
  opsMsg(ops) { return this.signed ? {t: 'ops', pv: PROTOCOL, ops, keys: this.keysFor(ops.map(o => o.a))} : {t: 'ops', pv: PROTOCOL, ops} }
  sendOps(ops, from) { this.post(room => this.sendOpsNow(room, ops, from)) }
  sendOpsNow(room, ops, from) {   // forward what is new to everyone but the sender (originals go to all peers)
    const targets = [...this.peers].filter(p => p !== from)
    if (targets.length) room.send(this.opsMsg(ops), from ? targets : undefined).catch(() => {})
  }

  async signOp(op) { const g = await this.room.sign(opText(this.meta.tableId, op)); op.g = g }

  signSoon(op) {
    this.toSign.push(op)
    if (this.toSign.length > 1) return   // the signing already on its way takes this one too
    this.post(async room => {   // sent from inside this turn of the queue: whatever was said after the action stays behind it
      const gen = this.gen, ops = this.toSign; this.toSign = []
      await Promise.all(ops.map(o => this.signOp(o)))
      if (gen !== this.gen) return
      this.persist()
      for (let i = 0; i < ops.length; i += 200) this.sendOpsNow(room, ops.slice(i, i + 200), null)
    })
  }

  // Keys come along with what is sent; one is taken only if it hashes to the id.
  async learn(keys) {
    const gen = this.gen, got = []
    for (const [u, k] of Object.entries(keys && typeof keys === 'object' ? keys : {})) if (!this.keys.has(u) && await this.room?.verify(u, k) && gen === this.gen) { this.keys.set(u, k); got.push(u) }
    return got
  }

  // One check for each action, however many peers send it at once.
  checkOp(op) {
    const id = op.a + ':' + op.s + ':' + op.g
    const text = opText(this.meta.tableId, op), key = this.keys.get(op.a), had = this.checking.get(id)
    if (had && had.text === text) return had.p
    const p = Promise.resolve(this.room.verify(op.a, key, text, op.g)).catch(() => false), entry = {text, p}
    this.checking.set(id, entry); p.then(() => { if (this.checking.get(id) === entry) this.checking.delete(id) })
    return p
  }

  // Actions from another device are checked once, before they are held, saved, folded or passed on. One that fails is dropped and counted; one whose key is not
  // here yet waits. What is already held is not checked again.
  async receive(ops, keys, from) {
    const gen = this.gen, fresh = await this.learn(keys)
    if (gen !== this.gen) return
    const batch = []
    if (fresh.length) for (const [id, w] of this.waiting) if (this.keys.has(w.op.a)) { batch.push(w.op); this.waiting.delete(id) }
    for (const o of ops) {
      if (!soundOp(o)) continue
      if (typeof o.g !== 'string' || (o.k === 'create' && this.meta.founder && o.a !== this.meta.founder)) { this.dropped++; continue }
      batch.push({a: o.a, s: o.s, l: o.l, k: o.k, d: o.d ?? {}, g: o.g})
    }
    const want = batch.filter(o => !this.ops.has(opKey(o)) && !covered(o, this.cut))
    const known = want.filter(o => this.keys.has(o.a))
    for (const op of want) if (!this.keys.has(op.a)) {
      this.waiting.set(op.a + ':' + op.s + ':' + op.g, {op})
      if (this.waiting.size > WAIT) this.waiting.delete(this.waiting.keys().next().value)
    }
    const ok = await Promise.all(known.map(o => this.checkOp(o)))
    if (gen !== this.gen) return
    this.dropped += ok.filter(x => !x).length
    this.add(known.filter((_, i) => ok[i]), from)
  }

  otherVersion(pv) {
    const note = pv < PROTOCOL ? OLDER : NEWER
    if (this.versionNote !== note) { this.versionNote = note; this.emit('state') }
  }

  vv() { return Object.fromEntries(this.run) }
  vvMsg() { return {t: 'vv', pv: PROTOCOL, vv: this.vv(), cn: this.cut?.n || 0} }

  sendMissing(peerId, theirs) {
    const missing = [...this.ops.values()].filter(o => o.s > ((theirs || {})[o.a] || 0)).sort(opOrder)   // oldest first: a cut made half way through a long catch-up leaves nothing behind it
    const out = this.signed ? missing.filter(o => o.g) : missing   // what cannot be checked (saved by version 2) stays here
    for (let i = 0; i < out.length; i += 200) this.post(room => { room.send(this.opsMsg(out.slice(i, i + 200)), peerId).catch(() => {}) })   // not waited for: a send to a phone that has gone may never end, and would hold up everybody
  }

  submit(k, d = {}) {
    const op = plain({a: this.uid, s: (this.top.get(this.uid) || 0) + 1, l: ++this.lamport, k, d})   // through JSON: we hold and sign exactly what the others get
    // A game may opt in (game.dropRefused): an op its own reducer would refuse (returns the state unchanged) is never published. The log is public, so a refused op would still show its names and cells to every member (pretty_dice playtest runs 10-12).
    if (this.game.dropRefused && k.startsWith('g/') && this.refusedLocally(op)) { this.emit('refused', {k, d}); return false }
    this.add([op], null)
    return true
  }

  refusedLocally(op) {
    const st = this.st
    if (!st.created || st.closed || !st.members[op.a]?.active) return false   // not a game-level refusal: let the library rules decide
    const ctx = {isActive: u => !!st.members[u]?.active, host: st.host, order: st.order, l: op.l}
    try { return this.game.reduce(st.game, op, ctx) === st.game } catch { return false }
  }

  // Takes actions in as they are: our own, or from a transport without signatures, or already checked by receive().
  add(ops, from) {
    const fresh = []
    for (const op of ops) {
      if (!soundOp(op)) continue
      const key = opKey(op)
      if (this.ops.has(key) || covered(op, this.cut)) continue
      this.ops.set(key, op); this.index(op); this.lamport = Math.max(this.lamport, op.l); fresh.push(op)
    }
    if (!fresh.length) return
    this.persist(); this.recompute(fresh); this.cutSoon()
    if (!this.signed) return this.sendOps(fresh, from)
    for (const op of fresh) if (op.a === this.uid && !op.g) this.signSoon(op)
    const ready = fresh.filter(o => o.g)
    if (ready.length) this.sendOps(ready, from)
  }

  // Given only new ops that all sort after the last one folded, fold those on top; otherwise fold again from the cut. Either way the result is the same.
  recompute(fresh) {
    let ops = fresh && [...fresh].sort(opOrder), from = this.st
    if (!ops || (this.last && opOrder(this.last, ops[0]) > 0)) { ops = [...this.ops.values()].sort(opOrder); from = this.cut ? structuredClone(this.cut.st) : undefined }
    this.st = reduce(ops, this.game, from)
    this.last = ops[ops.length - 1] || null
    this.emit('state', {ops: true})   // the panel may draw this one a moment later (ui.js)
  }

  // ---- the cut ----
  get cutDue() { return !!this.meta && this.iAmHost && this.st.created && !this.st.closed && (this.recut || this.ops.size >= this.cutAt) && this.seenCut <= (this.cut?.n || 0) }   // not while somebody has a newer cut than ours: we are behind
  cutSoon() {
    if (this.cutTimer || !this.cutDue) return
    this.cutTimer = setTimeout(() => { this.cutTimer = null; try { this.makeCut() } catch (e) { console.error('cut failed', e) } }, this.cutDelayMs)
  }

  makeCut() {
    if (!this.cutDue) return false
    const all = [...this.ops.values()].sort(opOrder), edge = all[all.length - (this.recut ? 0 : this.cutKeep) - 1]
    if (!edge && !this.recut) return false
    const l = edge ? edge.l : this.cut?.l || 0, old = all.filter(o => o.l <= l), vv = {...this.cut?.vv}
    // All the host moves held, the ones newer than the cut's edge too: one who was away cannot reach us without them.
    const hosts = [...new Map([...(this.cut?.hosts || []), ...hostMoves(this.cut?.st, all)].map(o => [opKey(o), o])).values()]
    for (const o of old) vv[o.a] = Math.max(o.s, vv[o.a] || 0)
    const st = reduce(old, this.game, this.cut ? structuredClone(this.cut.st) : undefined)
    // Going over from version 2 the number jumps, so that no unsigned cut anybody still holds counts as newer.
    const cut = plain({n: (this.cut?.n || 0) + (this.recut ? 1000 : 1), l, by: this.uid, vv, hosts, st})   // through JSON: we go on from exactly what the others get
    this.useCut(cut)
    if (this.signed) this.signCut(cut); else this.sendCut()
    return true
  }

  // Sent once it is signed (behind the actions of ours it speaks of). Ours among the host moves may not be signed yet; others' unsigned ones cannot go along.
  signCut(cut) {
    this.post(async room => {
      const gen = this.gen
      for (const o of cut.hosts) if (!o.g && o.a === this.uid) await this.signOp(o)
      cut.hosts = cut.hosts.filter(o => o.g)
      cut.g = await this.room.sign(cutText(this.meta.tableId, cut))
      if (gen !== this.gen || this.cut !== cut) return
      this.persist(); this.sendCutNow(room)
    })
  }

  sendCut(peerId) { this.post(room => this.sendCutNow(room, peerId)) }
  sendCutNow(room, peerId) {
    const c = this.cut
    if (this.signed && !c.g) return   // not signed yet, or saved by version 2: not passed on
    const text = JSON.stringify(c), of = Math.ceil(text.length / PART), keys = this.signed ? this.keysFor([c.by, ...c.hosts.map(o => o.a)]) : undefined
    for (let i = 0; i < of; i++) room.send({t: 'cut', pv: PROTOCOL, n: c.n, i, of, s: text.slice(i * PART, (i + 1) * PART), keys}, peerId).catch(() => {})
  }

  takePart(m, from, fromUid) {
    if (!(m.n > (this.cut?.n || 0)) || !Number.isInteger(m.i) || !Number.isInteger(m.of) || m.i < 0 || m.i >= m.of || m.of > 400 || typeof m.s !== 'string') return
    const key = from + ':' + m.n, got = this.parts.get(key) || []
    got[m.i] = m.s; this.parts.set(key, got)
    if (this.parts.size > PARTS) this.parts.delete(this.parts.keys().next().value)
    if (Object.keys(got).length < m.of) return
    this.parts.delete(key)
    let cut; try { cut = JSON.parse(got.join('')) } catch { return }
    return this.takeCut(cut, fromUid, m.keys)
  }

  // A cut counts when its maker is the host as this device knows it (others may pass the host's on). Somebody who was away follows the signed host moves that
  // come with it from the host they knew to the maker. Somebody not yet seated has no state: they take it from whoever let them in, whose id the invite gave.
  takeCut(cut, fromUid, keys) {
    if (!soundCut(cut) || cut.n <= (this.cut?.n || 0)) return false
    if (this.signed) return this.checkCut(cut, fromUid, keys)
    if (!this.mayCut(cut, fromUid, Array.isArray(cut.hosts) ? cut.hosts.filter(soundOp) : [])) return false
    this.useCut(cut)
    return true
  }

  async checkCut(cut, fromUid, keys) {
    const gen = this.gen
    await this.learn(keys)
    if (gen !== this.gen) return false
    const {n, l, by, vv, hosts, st, g} = cut
    if (!Array.isArray(hosts) || typeof g !== 'string' || !this.keys.has(by) || !await this.room.verify(by, this.keys.get(by), cutText(this.meta.tableId, cut), g)) { this.dropped++; return false }
    const moves = hosts.filter(o => soundOp(o) && typeof o.g === 'string' && this.keys.has(o.a))
    const ok = await Promise.all(moves.map(o => this.checkOp(o)))
    if (gen !== this.gen || n <= (this.cut?.n || 0) || !this.mayCut(cut, fromUid, moves.filter((_, i) => ok[i]))) return false
    this.useCut({n, l, by, vv, hosts, st, g})
    return true
  }

  mayCut(cut, fromUid, moves) {
    if (this.meta?.inviter && fromUid === this.meta.inviter && !this.st.members[this.uid]) return true
    if (!this.st.created) return false
    let host = this.st.host, order = [...this.st.order]
    if (cut.by === host) return true
    for (const op of moves.filter(o => !this.ops.has(opKey(o)) && !covered(o, this.cut)).sort(opOrder)) {   // only those we do not know of
      if (op.k === 'leave') { order = order.filter(u => u !== op.a); if (host === op.a) host = order[0] }
      else if (op.k === 'handoff' && op.a === host && typeof op.d?.to === 'string') host = op.d.to
      if (cut.by === host) return true
    }
    return false
  }

  useCut(cut) {
    this.cut = cut; this.recut = false; this.seenCut = Math.max(this.seenCut, cut.n); this.parts.clear()
    this.lamport = Math.max(this.lamport, cut.l)
    const late = []
    for (const [key, op] of this.ops) if (covered(op, cut)) { this.ops.delete(key); if (op.a === this.uid && op.s > (cut.vv[op.a] || 0)) late.push(op) }
    this.run = new Map(Object.entries(cut.vv))
    for (const [a, s] of this.run) this.top.set(a, Math.max(s, this.top.get(a) || 0))   // never back: a seq of ours is not used twice
    for (const op of this.ops.values()) this.index(op)
    for (const [id, w] of this.waiting) if (covered(w.op, cut)) this.waiting.delete(id)
    this.persist(); this.recompute()
    for (const op of late) this.emit('refused', {k: op.k, d: op.d, late: true})
  }

  persist() {
    if (!this.meta) return
    clearTimeout(this.persistTimer)   // debounced: a burst of ops writes once
    this.persistTimer = setTimeout(() => this.persistNow(), 300); this.unsaved = true
    if (!this.flushOn && globalThis.addEventListener) {   // a page that is closed or put away within those 300 ms (a phone does that) saves first, or the last ops were lost
      this.flushOn = () => { if (this.unsaved) this.persistNow() }
      globalThis.addEventListener('pagehide', this.flushOn); globalThis.document?.addEventListener('visibilitychange', this.flushOn)
    }
  }

  persistNow() {
    clearTimeout(this.persistTimer); this.unsaved = false
    if (!this.meta) return
    const text = JSON.stringify({v: SAVE_V, meta: this.meta, lamport: this.lamport, cut: this.cut, ops: [...this.ops.values()],
      ...(this.signed ? {keys: this.keysFor([this.uid, ...this.run.keys(), ...(this.cut?.hosts || []).map(o => o.a), this.cut?.by]), recut: this.recut || undefined} : {})})
    for (let tries = 0; ; tries++) {
      try { this.storage.setItem(this.key, text); if (this.persistError) { this.persistError = null; this.emit('state') } return }
      catch (e) {
        let freed = false; try { freed = tries < 100 && !!this.makeRoom?.() } catch (x) { console.error(x) }
        if (!freed) { this.persistError = String(e && e.name || e); this.emit('state'); return }   // surfaced in view().persistError (the table still works, but will not survive a reload)
      }
    }
  }

  // What the UI renders.
  view() {
    const st = this.st
    return {
      persistError: this.persistError || null, versionNote: this.newerSave ? NEWER_SAVE : this.versionNote, ready: st.created, title: st.title, closed: st.closed, status: this.status,
      me: this.uid, host: st.host, iAmHost: this.iAmHost,
      members: st.order.map(u => ({uid: u, name: st.members[u].name, host: u === st.host, me: u === this.uid, online: this.online.has(u)})),
      game: st.game
    }
  }
}

async function lobbyPeers(lobby) { return lobby.peerIds() }
