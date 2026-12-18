// Same-browser transport for tests and demos: rooms are BroadcastChannels, every openRoom() call is a separate "peer" (two pages of one browser context are two players).
// Same shape as openRoom() in net.js. Pass it as the `net` option of Table / mountTable.
const rid = () => Math.random().toString(36).slice(2, 10)
// A tab keeps its identity across a reload (like a real device's key), so reconnect behaves as it does on the real net; two tabs stay two players.
// Node 26 ships a process-wide sessionStorage: two rooms in one process would share one id and ignore each other, so only a real page (document) keeps the identity.
const tabId = () => { if (typeof document === 'undefined') return rid(); try { return sessionStorage.getItem('gt.loopback.id') || (sessionStorage.setItem('gt.loopback.id', rid()), sessionStorage.getItem('gt.loopback.id')) } catch { return rid() } }

export function openLoopbackRoom({appId, roomId}) {
  const me = tabId(), bc = new BroadcastChannel(`gt:${appId}:${roomId}`)
  const peers = new Set()
  const sets = {msg: new Set(), join: new Set(), leave: new Set(), ujoin: new Set(), uleave: new Set()}
  const fire = (n, ...a) => sets[n].forEach(fn => { try { fn(...a) } catch (e) { console.error(e) } })
  const add = id => { if (peers.has(id)) return; peers.add(id); fire('join', {peerId: id, userId: id}); fire('ujoin', {peerId: id, userId: id}) }
  const drop = id => { if (!peers.delete(id)) return; fire('leave', {peerId: id, userId: id}); fire('uleave', {peerId: id, userId: id}) }
  bc.onmessage = ({data: m}) => {
    if (!m || m.from === me) return
    if (m.t === 'hi') { add(m.from); if (!m.re) bc.postMessage({t: 'hi', from: me, re: 1}) }
    else if (m.t === 'bye') drop(m.from)
    else if (m.t === 'm' && (!m.to || m.to === me)) { add(m.from); fire('msg', JSON.parse(JSON.stringify(m.d)), {peerId: m.from, userId: m.from}) }
  }
  bc.postMessage({t: 'hi', from: me})
  const sub = n => fn => { sets[n].add(fn); return () => sets[n].delete(fn) }
  return {
    ready: Promise.resolve(),
    self: () => ({peerId: me, userId: me}),
    send: async (data, target) => { bc.postMessage({t: 'm', from: me, to: target || null, d: data}) },
    onMessage: sub('msg'), onPeerJoin: sub('join'), onPeerLeave: sub('leave'), onUserJoin: sub('ujoin'), onUserLeave: sub('uleave'),
    users: () => [...peers], peerIds: () => [...peers],
    leave: async () => { bc.postMessage({t: 'bye', from: me}); bc.close() }
  }
}
