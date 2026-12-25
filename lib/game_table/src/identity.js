// Who a member is, and the proof of it (docs: README, "Signed actions"). A member's id is the hash of their device's public key, the way Trystero makes it,
// so anybody with the key can check that it belongs to the id and that it signed a thing. WebCrypto and IndexedDB only: no Trystero here, no DOM.
const ALGO = {name: 'ECDSA', namedCurve: 'P-256'}, SIGN = {name: 'ECDSA', hash: 'SHA-256'}
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const enc = s => new TextEncoder().encode(s)
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const KEY = /^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/

// A public key travels as "x.y". These two strings (the domain tag and the base 62 cut to 22) are Trystero 0.27's: tests/table-signed.spec.mjs holds them against the vendor file.
export async function userIdOf(key) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc('trystero:uid:v1:' + key)))
  let v = hash.reduce((n, b) => (n << 8n) | BigInt(b), 0n) % 62n ** 22n, out = ''
  for (let i = 0; i < 22; i++) { out = B62[Number(v % 62n)] + out; v /= 62n }
  return out
}
export const keyOfJwk = jwk => jwk.x + '.' + jwk.y

export const signWith = async (privateKey, text) => b64u(await crypto.subtle.sign(SIGN, privateKey, enc(text)))

const imported = new Map()   // id + key -> the key ready to verify with, or null: they do not belong together
function publicKey(uid, key) {
  const at = uid + ' ' + key
  let p = imported.get(at)
  if (!p) {
    p = (async () => {
      if (typeof key !== 'string' || !KEY.test(key) || await userIdOf(key) !== uid) return null
      const [x, y] = key.split('.')
      return crypto.subtle.importKey('raw', new Uint8Array([4, ...unb64u(x), ...unb64u(y)]), ALGO, false, ['verify'])
    })().catch(() => null)
    if (imported.size > 500) imported.clear()
    imported.set(at, p)
  }
  return p
}

// Without a text: does the key belong to the id. With one: does it, and did it sign this text.
export async function verify(uid, key, text, signature) {
  const pub = await publicKey(uid, key)
  if (!pub) return false
  if (text === undefined) return true
  try { return await crypto.subtle.verify(SIGN, pub, unb64u(signature), enc(text)) } catch { return false }
}

export async function newIdentity() {
  const pair = await crypto.subtle.generateKey(ALGO, false, ['sign', 'verify'])
  const {x, y} = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return {userId: await userIdOf(x + '.' + y), signPubJwk: {crv: 'P-256', kty: 'EC', x, y}, privateKey: pair.privateKey}
}

// The device's identity, where Trystero has kept it all along (its database, store, key and lock), so that nobody's id changes. A new device gets one written the same way.
const DB = 'trystero_identity_v1', STORE = 'identities'
const done = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error) })
const sound = async r => {
  try { if (!r?.privateKey || !r.signPubJwk) return false; const key = keyOfJwk(r.signPubJwk); return await userIdOf(key) === r.userId && await verify(r.userId, key, 'probe', await signWith(r.privateKey, 'probe')) } catch { return false }
}
async function stored(name) {
  const open = indexedDB.open(DB, 1)
  open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE) }
  const db = await done(open)
  try {
    const read = () => done(db.transaction(STORE, 'readonly').objectStore(STORE).get(name))
    let rec = await read()
    if (await sound(rec)) return rec
    const made = await newIdentity(), tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(made, name)
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error) })
    return made
  } finally { db.close() }
}

const mine = new Map()   // one per app for the life of the page: the lobby and the table must be the same member
export function deviceIdentity(appId) {
  const name = appId || '__default__'
  let p = mine.get(name)
  if (!p) {
    const locks = globalThis.navigator?.locks, load = () => locks ? locks.request('trystero:user_identity:v1:' + name, () => stored(name)) : stored(name)
    p = (globalThis.indexedDB ? load() : Promise.reject(new Error('no IndexedDB'))).catch(e => { console.warn('identity not kept on this device', e); return newIdentity() })
    mine.set(name, p)
  }
  return p
}
