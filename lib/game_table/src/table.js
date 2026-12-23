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

export const PROTOCOL = 1   // bump when message shapes change incompatibly; peers ignore newer protocols
const SYNC_MS = 20000   // anti-entropy: re-announce the version vector so a dropped forward is re-sent

export class Table {
  constructor({appId, base = '', game, net = defaultOpenRoom, storage = globalThis.localStorage, key = 'game_table/v1', lobbyTtlMs = 15 * 60e3}) {
    Object.assign(this, {appId, base, game, openRoom: net, storage, key, lobbyTtlMs})
    this.h = {}
    this.ops = new Map(); this.lamport = 0
    this.meta = null; this.room = null; this.uid = null
    this.peers = new Set(); this.online = new Set(); this.userPeer = {}
    this.status = ''
    this.st = reduce([], game)
  }

  on(ev, fn) { (this.h[ev] ||= new Set()).add(fn); return () => this.h[ev].delete(fn) }
  emit(ev, ...a) { (this.h[ev] || []).forEach(fn => { try { fn(...a) } catch (e) { console.error(e) } }) }
  setStatus(s) { this.status = s; this.emit('state') }

  get active() { return !!this.meta }
  get iAmHost() { return this.st.host === this.uid }

  // ---- lifecycle ----
  async start(name) {
    if (this.meta || this.ops.size) await this.forget()   // a table resumed in the background must not sit under the new one (its ops would merge into it)
    this.meta = {tableId: randomId(8), roomId: 'T' + randomId(), password: randomId()}
    await this.enter()
    this.submit('create', {title: `${name}'s table`, name})
  }

  async resume() {
    let saved
    try { saved = JSON.parse(this.storage.getItem(this.key) || 'null') } catch { saved = null }
    if (!saved || !saved.meta) return false
    this.meta = saved.meta; this.lamport = saved.lamport || 0
    for (const op of saved.ops || []) this.ops.set(opKey(op), op)
    this.recompute()
    await this.enter()
    return true
  }

  async join(code, name, {timeoutMs = 3 * 60e3} = {}) {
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
          if (m.t === 'admit') resolve({m, inviter: ctx.userId})
          else if (m.t === 'deny') reject(new Error('The table declined your request.'))
        })
        let sent = false
        poll = setInterval(async () => {
          try {
            if (!(await lobbyPeers(lobby)).includes(inv.p)) return
            await lobby.send({t: 'hello', name: String(name).slice(0, 24)}, inv.p)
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
      this.emit('join-request', {
        name: String(m.name || 'Someone').slice(0, 24),
        approve: () => { approved = true; reply({t: 'admit', ...this.meta, lamport: this.lamport}) },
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
    this.ops = new Map(); this.lamport = 0; this.peers = new Set(); this.online = new Set()
    this.st = reduce([], this.game)
    try { this.storage.removeItem(this.key) } catch {}
    this.emit('state')
  }

  // ---- table room ----
  async enter() {
    const room = this.room = this.openRoom({appId: this.appId, roomId: this.meta.roomId, password: this.meta.password})
    this.uid = (await room.self()).userId
    const refreshPresence = () => { this.online = new Set([...room.users(), this.uid]); this.emit('state') }
    room.onMessage((m, ctx) => {
      if (!m || (m.pv || 1) > PROTOCOL) return
      if (m.t === 'vv') this.sendMissing(ctx.peerId, m.vv)
      else if (m.t === 'ops' && Array.isArray(m.ops)) this.add(m.ops, ctx.peerId)
      else if (m.t === 'w') this.emit('whisper', ctx.userId || ctx.peerId, m.d)   // private, unlogged
    })
    room.onPeerJoin(c => { this.peers.add(c.peerId); this.userPeer[c.userId || c.peerId] = c.peerId; room.send({t: 'vv', pv: PROTOCOL, vv: this.vv()}, c.peerId).catch(() => {}) })
    room.onPeerLeave(c => { this.peers.delete(c.peerId) })
    clearInterval(this.syncTimer)
    this.syncTimer = setInterval(() => { if (this.peers.size) room.send({t: 'vv', pv: PROTOCOL, vv: this.vv()}).catch(() => {}) }, SYNC_MS)
    room.onUserJoin(refreshPresence); room.onUserLeave(refreshPresence)
    refreshPresence()
    this.persist()
  }

  vv() {
    const by = {}
    for (const op of this.ops.values()) (by[op.a] ||= new Set()).add(op.s)
    const vv = {}
    for (const [a, set] of Object.entries(by)) { let n = 0; while (set.has(n + 1)) n++; vv[a] = n }
    return vv
  }

  sendMissing(peerId, theirs) {
    const missing = [...this.ops.values()].filter(o => o.s > ((theirs || {})[o.a] || 0))
    for (let i = 0; i < missing.length; i += 200) this.room?.send({t: 'ops', pv: PROTOCOL, ops: missing.slice(i, i + 200)}, peerId).catch(() => {})
  }

  submit(k, d = {}) {
    let s = 0
    for (const op of this.ops.values()) if (op.a === this.uid && op.s > s) s = op.s
    const op = {a: this.uid, s: s + 1, l: ++this.lamport, k, d}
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
      if (this.ops.has(key)) continue
      this.ops.set(key, op); this.lamport = Math.max(this.lamport, op.l); fresh.push(op)
    }
    if (!fresh.length) return
    this.persist(); this.recompute()
    // Forward what was new to everyone but the sender (originals go to all peers).
    const targets = [...this.peers].filter(p => p !== from)
    if (targets.length) this.room?.send({t: 'ops', pv: PROTOCOL, ops: fresh}, from ? targets : undefined).catch(() => {})
  }

  recompute() {
    this.st = reduce([...this.ops.values()].sort(opOrder), this.game)
    this.emit('state')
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
    try { this.storage.setItem(this.key, JSON.stringify({meta: this.meta, lamport: this.lamport, ops: [...this.ops.values()]})); if (this.persistError) { this.persistError = null; this.emit('state') } }
    catch (e) { this.persistError = String(e && e.name || e); this.emit('state') }   // surfaced in view().persistError (quota full: the table still works, but will not survive a reload)
  }

  // What the UI renders.
  view() {
    const st = this.st
    return {
      persistError: this.persistError || null, ready: st.created, title: st.title, closed: st.closed, status: this.status,
      me: this.uid, host: st.host, iAmHost: this.iAmHost,
      members: st.order.map(u => ({uid: u, name: st.members[u].name, host: u === st.host, me: u === this.uid, online: this.online.has(u)})),
      game: st.game
    }
  }
}

async function lobbyPeers(lobby) { return lobby.peerIds() }
