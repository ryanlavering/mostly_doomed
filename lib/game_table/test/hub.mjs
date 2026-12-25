// In-memory transport for tests, the shape of openRoom(): devices keep their id when they go and come back, and every message is a JSON copy delivered in order.
export function makeHub() {
  const rooms = new Map(), queue = []
  const pump = () => { const j = queue.shift(); if (j) j() }
  const later = fn => { queue.push(fn); setTimeout(pump, 0) }
  function device(id) {
    let here = true
    const open = new Set()
    const net = ({appId, roomId}) => {
      const name = appId + ':' + roomId, all = rooms.get(name) || new Set(); rooms.set(name, all)
      const h = {msg: [], join: [], leave: [], ujoin: [], uleave: []}
      const fire = (n, ...a) => h[n].forEach(fn => fn(...a))
      const me = {id, h, fire, live: false}
      const meet = () => { if (!here || me.live) return; me.live = true; for (const o of all) if (o !== me && o.live) later(() => { for (const [x, y] of [[me, o], [o, me]]) if (x.live && y.live) { x.fire('join', {peerId: y.id, userId: y.id}); x.fire('ujoin', {userId: y.id}) } }) }
      const part = () => { if (!me.live) return; me.live = false; for (const o of all) if (o !== me && o.live) { o.fire('leave', {peerId: me.id, userId: me.id}); o.fire('uleave', {userId: me.id}); me.fire('leave', {peerId: o.id, userId: o.id}) } }
      all.add(me); Object.assign(me, {meet, part}); open.add(me); later(meet)
      const sub = n => fn => { h[n].push(fn); return () => {} }
      return {
        self: async () => ({peerId: id, userId: id}),
        send: async (data, target) => {
          if (!me.live) return
          const text = JSON.stringify(data), to = target ? [target].flat() : null
          for (const o of all) if (o !== me && o.live && (!to || to.includes(o.id))) later(() => { if (o.live) o.fire('msg', JSON.parse(text), {peerId: id, userId: id}) })
        },
        onMessage: sub('msg'), onPeerJoin: sub('join'), onPeerLeave: sub('leave'), onUserJoin: sub('ujoin'), onUserLeave: sub('uleave'),
        users: () => [...all].filter(o => o !== me && o.live).map(o => o.id), peerIds: () => [...all].filter(o => o !== me && o.live).map(o => o.id),
        leave: async () => { part(); all.delete(me); open.delete(me) }
      }
    }
    net.away = () => { here = false; for (const r of open) r.part() }
    net.back = () => { here = true; for (const r of open) r.meet() }
    return net
  }
  return {device, idle: async () => { do await new Promise(r => setTimeout(r, 5)); while (queue.length) }}
}
