// Thin transport wrapper. The only file that knows about Trystero, so the transport can be swapped.
import {joinRoom} from '../../vendor/table-vendor.js'

export function openRoom({appId, roomId, password}) {
  const room = joinRoom({appId, password}, roomId)
  const act = room.makeAction('m')
  const sets = {msg: new Set(), join: new Set(), leave: new Set(), ujoin: new Set(), uleave: new Set()}
  const fire = (name, ...a) => sets[name].forEach(fn => { try { fn(...a) } catch (e) { console.error(e) } })
  act.onMessage((data, ctx) => fire('msg', data, ctx))
  room.onPeerJoin(c => fire('join', c))
  room.onPeerLeave(c => fire('leave', c))
  room.onUserJoin(c => fire('ujoin', c))
  room.onUserLeave(c => fire('uleave', c))
  const sub = name => fn => { sets[name].add(fn); return () => sets[name].delete(fn) }
  return {
    ready: room.ready,
    self: () => room.getSelf(),
    send: (data, target) => act.send(data, target ? {target} : undefined),
    onMessage: sub('msg'), onPeerJoin: sub('join'), onPeerLeave: sub('leave'),
    onUserJoin: sub('ujoin'), onUserLeave: sub('uleave'),
    users: () => Object.keys(room.getUsers()),
    peerIds: () => Object.keys(room.getPeers()),
    leave: () => room.leave()
  }
}
