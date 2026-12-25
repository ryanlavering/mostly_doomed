// Thin transport wrapper. The only file that knows about Trystero, so the transport can be swapped.
import {joinRoom} from '../vendor/table-vendor.js'
import {deviceIdentity, keyOfJwk, signWith, verify} from './identity.js'

// `quiet`: nothing is contacted until connect(); until then it is a room with nobody else in it.
export function openRoom({appId, roomId, password, quiet = false}) {
  // Our own identity object around the device's stored key: the same member id as ever, and we can sign with it (the vendor bundle does not give it out).
  const me = () => deviceIdentity(appId)
  const identity = async () => { const {userId, signPubJwk, privateKey} = await me(); return {userId, signPubJwk, sign: async bytes => new Uint8Array(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, privateKey, bytes))} }
  let room = null, act = null
  const sets = {msg: new Set(), join: new Set(), leave: new Set(), ujoin: new Set(), uleave: new Set()}
  const fire = (name, ...a) => sets[name].forEach(fn => { try { fn(...a) } catch (e) { console.error(e) } })
  const connect = () => {
    if (room) return
    room = joinRoom({appId, password, identity}, roomId)
    act = room.makeAction('m')
    act.onMessage((data, ctx) => fire('msg', data, ctx))
    room.onPeerJoin(c => fire('join', c))
    room.onPeerLeave(c => fire('leave', c))
    room.onUserJoin(c => fire('ujoin', c))
    room.onUserLeave(c => fire('uleave', c))
  }
  if (!quiet) connect()
  const sub = name => fn => { sets[name].add(fn); return () => sets[name].delete(fn) }
  return {
    connect,
    self: async () => room ? room.getSelf() : {userId: (await me()).userId},
    key: async () => keyOfJwk((await me()).signPubJwk),
    sign: async text => signWith((await me()).privateKey, text),
    verify,
    send: async (data, target) => { if (act) await act.send(data, target ? {target} : undefined) },
    onMessage: sub('msg'), onPeerJoin: sub('join'), onPeerLeave: sub('leave'),
    onUserJoin: sub('ujoin'), onUserLeave: sub('uleave'),
    users: () => room ? Object.keys(room.getUsers()) : [],
    peerIds: () => room ? Object.keys(room.getPeers()) : [],
    leave: async () => { if (room) await room.leave() }
  }
}
