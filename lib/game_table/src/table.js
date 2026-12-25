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

export const PROTOCOL = 2   // bump when message shapes change incompatibly; peers of another version are told so (view().versionNote)
export const SAVE_V = 2   // the shape of the saved table; a newer one is left as it is
export const CUT_AT = 24, CUT_KEEP = 8   // at CUT_AT ops the host folds all but the newest CUT_KEEP into a cut
const PART = 48000   // characters of a cut in one message
const OLDER = 'Somebody at this table has an older version of the game. Ask them to reload the page.', NEWER = 'Somebody at this table has a newer version of the game. Reload the page to get it.'
const NEWER_SAVE = 'A newer version of the game is needed: the table saved on this device was made by one. Reload the page.'
const plain = v => JSON.parse(JSON.stringify(v))
// A cut is {n, l, by, vv, st}: the state `st` after every op up to lamport `l`, how far each author's ops reach into it, who made it, and a number that only grows.
// An op it covers is either in it or came too late: every device leaves it out.
const covered = (op, cut) => !!cut && (op.l <= cut.l || op.s <= (cut.vv[op.a] || 0))
const soundCut = c => !!c && Number.isInteger(c.n) && Number.isInteger(c.l) && typeof c.by === 'string' && !!c.vv && typeof c.vv === 'object' && !!c.st && !!c.st.members && Array.isArray(c.st.order)
const SYNC_MS = 20000   // anti-entropy: re-announce the version vector so a dropped forward is re-sent

export class Table {
  // makeRoom: asked when the device's storage is full; frees something and says true, or false when there is nothing left to give up.
  constructor({appId, base = '', game, net = defaultOpenRoom, storage = globalThis.localStorage, key = 'game_table/v1', lobbyTtlMs = 15 * 60e3, cutAt = CUT_AT, cutKeep = CUT_KEEP, cutDelayMs = 50, makeRoom = null}) {
    Object.assign(this, {appId, base, game, openRoom: net, storage, key, lobbyTtlMs, cutAt, cutKeep, cutDelayMs, makeRoom})
    this.h = {}
    this.meta = null; this.room = null; this.uid = null
    this.peers = new Set(); this.online = new Set(); this.userPeer = {}
    this.status = ''; this.versionNote = null; this.newerSave = false
    this.clearLog()
  }

  clearLog() {
    clearTimeout(this.cutTimer); this.cutTimer = null
    this.ops = new Map(); this.lamport = 0; this.cut = null; this.last = null; this.seenCut = 0; this.parts = new Map()
    this.top = new Map(); this.run = new Map()   // per author: the highest seq held or cut, and how far they are held without a gap
    this.st = reduce([], this.game)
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
    this.meta = {tableId: randomId(8), roomId: 'T' + randomId(), password: randomId()}
    await this.enter()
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
    for (const op of saved.ops || []) this.ops.set(opKey(op), op)
    for (const op of this.ops.values()) this.index(op)
    this.recompute()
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
      this.meta = {tableId: m.tableId, roomId: m.roomId, password: m.password}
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
  async createInvite() {
    if (!this.meta) throw new Error('No table')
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
      this.emit('join-request', {
        name: String(m.name || 'Someone').slice(0, 24),
        approve: () => { approved = true; reply({t: 'admit', pv: PROTOCOL, ...this.meta, lamport: this.lamport}) },
        deny: () => reply({t: 'deny'})
      })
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
    this.room?.send({t: 'w', pv: PROTOCOL, d: data}, peer).catch(() => {}); return true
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
    const room = this.room = this.openRoom({appId: this.appId, roomId: this.meta.roomId, password: this.meta.password})
    this.uid = (await room.self()).userId
    const refreshPresence = () => { this.online = new Set([...room.users(), this.uid]); this.emit('state') }
    room.onMessage((m, ctx) => {
      if (!m) return
      if ((m.pv || 1) !== PROTOCOL) return this.otherVersion(m.pv || 1)
      if (m.t === 'vv') { this.seenCut = Math.max(this.seenCut, m.cn | 0); if (this.cut && (m.cn | 0) < this.cut.n) this.sendCut(ctx.peerId); this.sendMissing(ctx.peerId, m.vv) }
      else if (m.t === 'cut') this.takePart(m, ctx.peerId)
      else if (m.t === 'ops' && Array.isArray(m.ops)) this.add(m.ops, ctx.peerId)
      else if (m.t === 'w') this.emit('whisper', ctx.userId || ctx.peerId, m.d)   // private, unlogged
    })
    room.onPeerJoin(c => { this.peers.add(c.peerId); this.userPeer[c.userId || c.peerId] = c.peerId; room.send(this.vvMsg(), c.peerId).catch(() => {}) })
    room.onPeerLeave(c => { this.peers.delete(c.peerId) })
    clearInterval(this.syncTimer)
    this.syncTimer = setInterval(() => { if (this.peers.size) room.send(this.vvMsg()).catch(() => {}) }, SYNC_MS)
    room.onUserJoin(refreshPresence); room.onUserLeave(refreshPresence)
    refreshPresence()
    this.persist(); this.cutSoon()
  }

  otherVersion(pv) {
    const note = pv < PROTOCOL ? OLDER : NEWER
    if (this.versionNote !== note) { this.versionNote = note; this.emit('state') }
  }

  vv() { return Object.fromEntries(this.run) }
  vvMsg() { return {t: 'vv', pv: PROTOCOL, vv: this.vv(), cn: this.cut?.n || 0} }

  sendMissing(peerId, theirs) {
    const missing = [...this.ops.values()].filter(o => o.s > ((theirs || {})[o.a] || 0)).sort(opOrder)   // oldest first: a cut made half way through a long catch-up leaves nothing behind it
    for (let i = 0; i < missing.length; i += 200) this.room?.send({t: 'ops', pv: PROTOCOL, ops: missing.slice(i, i + 200)}, peerId).catch(() => {})
  }

  submit(k, d = {}) {
    const op = {a: this.uid, s: (this.top.get(this.uid) || 0) + 1, l: ++this.lamport, k, d}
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

  add(ops, from) {
    const fresh = []
    for (const op of ops) {
      if (!op || typeof op.a !== 'string' || !Number.isInteger(op.s) || !Number.isInteger(op.l) || typeof op.k !== 'string') continue
      const key = opKey(op)
      if (this.ops.has(key) || covered(op, this.cut)) continue
      this.ops.set(key, op); this.index(op); this.lamport = Math.max(this.lamport, op.l); fresh.push(op)
    }
    if (!fresh.length) return
    this.persist(); this.recompute(fresh); this.cutSoon()
    // Forward what was new to everyone but the sender (originals go to all peers).
    const targets = [...this.peers].filter(p => p !== from)
    if (targets.length) this.room?.send({t: 'ops', pv: PROTOCOL, ops: fresh}, from ? targets : undefined).catch(() => {})
  }

  // Given only new ops that all sort after the last one folded, fold those on top; otherwise fold again from the cut. Either way the result is the same.
  recompute(fresh) {
    let ops = fresh && [...fresh].sort(opOrder), from = this.st
    if (!ops || (this.last && opOrder(this.last, ops[0]) > 0)) { ops = [...this.ops.values()].sort(opOrder); from = this.cut ? structuredClone(this.cut.st) : undefined }
    this.st = deepFreeze(reduce(ops, this.game, from))
    this.last = ops[ops.length - 1] || null
    this.emit('state')
  }

  // ---- the cut ----
  get cutDue() { return !!this.meta && this.iAmHost && this.st.created && !this.st.closed && this.ops.size >= this.cutAt && this.seenCut <= (this.cut?.n || 0) }   // not while somebody has a newer cut than ours: we are behind
  cutSoon() {
    if (this.cutTimer || !this.cutDue) return
    this.cutTimer = setTimeout(() => { this.cutTimer = null; try { this.makeCut() } catch (e) { console.error('cut failed', e) } }, this.cutDelayMs)
  }

  makeCut() {
    if (!this.cutDue) return false
    const all = [...this.ops.values()].sort(opOrder), edge = all[all.length - this.cutKeep - 1]
    if (!edge) return false
    const old = all.filter(o => o.l <= edge.l), vv = {...this.cut?.vv}
    for (const o of old) vv[o.a] = Math.max(o.s, vv[o.a] || 0)
    const st = reduce(old, this.game, this.cut ? structuredClone(this.cut.st) : undefined)
    this.useCut(plain({n: (this.cut?.n || 0) + 1, l: edge.l, by: this.uid, vv, st}))   // through JSON: we go on from exactly what the others get
    this.sendCut()
    return true
  }

  sendCut(peerId) {
    const c = this.cut, text = JSON.stringify(c), of = Math.ceil(text.length / PART)
    for (let i = 0; i < of; i++) this.room?.send({t: 'cut', pv: PROTOCOL, n: c.n, i, of, s: text.slice(i * PART, (i + 1) * PART)}, peerId).catch(() => {})
  }

  takePart(m, from) {
    if (!(m.n > (this.cut?.n || 0)) || !Number.isInteger(m.i) || !Number.isInteger(m.of) || m.i < 0 || m.i >= m.of || m.of > 400 || typeof m.s !== 'string') return
    const key = from + ':' + m.n, got = this.parts.get(key) || []
    got[m.i] = m.s; this.parts.set(key, got)
    if (Object.keys(got).length < m.of) return
    this.parts.delete(key)
    let cut; try { cut = JSON.parse(got.join('')) } catch { return }
    this.takeCut(cut)
  }

  // A cut counts from the host only (others may pass the host's on). Somebody with no state yet takes it from whoever lets them in, and somebody who was away
  // (the cut holds ops they never had) cannot know who the host is by now.
  takeCut(cut) {
    if (!soundCut(cut) || cut.n <= (this.cut?.n || 0)) return false
    const behind = Object.entries(cut.vv).some(([a, s]) => s > (this.run.get(a) || 0))
    const hosted = () => cut.by === this.st.host || [...this.ops.values()].some(o => o.a === cut.by && (o.k === 'handoff' || o.k === 'leave'))
    if (this.st.created && !behind && !hosted()) return false
    this.useCut(cut)
    return true
  }

  useCut(cut) {
    this.cut = cut; this.seenCut = Math.max(this.seenCut, cut.n); this.parts.clear()
    this.lamport = Math.max(this.lamport, cut.l)
    const late = []
    for (const [key, op] of this.ops) if (covered(op, cut)) { this.ops.delete(key); if (op.a === this.uid && op.s > (cut.vv[op.a] || 0)) late.push(op) }
    this.run = new Map(Object.entries(cut.vv))
    for (const [a, s] of this.run) this.top.set(a, Math.max(s, this.top.get(a) || 0))   // never back: a seq of ours is not used twice
    for (const op of this.ops.values()) this.index(op)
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
    const text = JSON.stringify({v: SAVE_V, meta: this.meta, lamport: this.lamport, cut: this.cut, ops: [...this.ops.values()]})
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
function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze) } return o }
