// An invite may answer its own join requests (createInvite({onRequest})): then no 'join-request' goes out, so nothing else asks too. node test/invite.test.mjs
import assert from 'node:assert'
import {Table, parseInvite} from '../src/table.js'
import {game} from '../src/game-highest-die.js'
import {makeHub} from './hub.mjs'

const mem = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)} }
const hub = makeHub(), tables = [], mk = id => { const t = new Table({appId: 'invite-test', game, net: hub.device(id), storage: mem()}); tables.push(t); return t }
const host = mk('a'); await host.start('Ann'); await hub.idle()
let asked = 0; host.on('join-request', () => asked++)

const knock = async (code, id) => {
  const inv = parseInvite(code), lobby = hub.device(id)({appId: inv.a, roomId: 'L' + inv.l.slice(0, 12), password: inv.l}), got = []
  lobby.onMessage(m => got.push(m.t)); await hub.idle(); await lobby.send({t: 'hello', pv: 3, name: id}, inv.p); await hub.idle(); await lobby.leave()
  return got
}
const own = await host.createInvite({onRequest: req => { if (req.name === 'bo') req.approve(); else req.deny() }})
await knock(own.code, 'bo'); await knock(own.code, 'cy')
assert.equal(asked, 0, 'the handler answered, so the event did not go out'); own.close()
const usual = await host.createInvite(); await knock(usual.code, 'dee')
assert.equal(asked, 1, 'without a handler the request goes out as before'); usual.close()
for (const t of tables) { clearInterval(t.syncTimer); clearTimeout(t.persistTimer); clearTimeout(t.cutTimer); t.room?.leave() }
console.log('invite ok')
