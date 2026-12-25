// MD-20: signed actions and signed cuts (docs/design/signed-table.md).
import { test, expect } from './helpers/app.mjs';

test('@quick the library: forged, changed and foreign actions, keys, signed cuts, a newcomer, a version 2 table, a long catch-up', async () => {
  test.setTimeout(60000);
  await import('../lib/game_table/test/signed.test.mjs');   // asserts as it loads
});

// The library reads the identity Trystero keeps: a device's member id must stay what it was, or people lose their place in running games.
test('@quick a device keeps its member id: the vendor\'s own and ours are the same, and ours signs', async ({ app, page }) => {
  await page.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } send() {} close() {} addEventListener() {} }; });   // no relay is called
  await app.open();
  const r = await page.evaluate(async () => {
    const V = await import('/lib/game_table/vendor/table-vendor.js'), I = await import('/lib/game_table/src/identity.js'), N = await import('/lib/game_table/src/net.js');
    const rec = name => new Promise((ok, no) => { const o = indexedDB.open('trystero_identity_v1'); o.onerror = () => no(o.error); o.onsuccess = () => { const q = o.result.transaction('identities').objectStore('identities').get(name); q.onsuccess = () => { o.result.close(); ok(q.result); }; }; });
    const vendor = async (appId, roomId) => { const room = V.joinRoom({ appId, password: 'p' }, roomId), self = await room.getSelf(); room.leave(); return self.userId; };
    const ours = async appId => { const room = N.openRoom({ appId, roomId: 'ours', password: 'p' }), self = await room.self(), key = await room.key(), g = await room.sign('hello'); room.leave(); return { id: self.userId, key, ok: await room.verify(self.userId, key, 'hello', g) }; };
    // a device that played before: the vendor made its identity
    const old = await vendor('id-old', 'a'), stored = await rec('id-old'), now = await ours('id-old'), after = await rec('id-old');
    // a new device: ours makes it, and the vendor takes it as its own
    const made = await ours('id-new'), taken = await vendor('id-new', 'b');
    return { old, stored: stored.userId, hashed: await I.userIdOf(I.keyOfJwk(stored.signPubJwk)), now, after: after.userId, made, taken };
  });
  expect([r.stored, r.hashed, r.now.id, r.after]).toEqual([r.old, r.old, r.old, r.old]);
  expect(r.now.ok).toBe(true); expect(r.made.ok).toBe(true); expect(r.taken).toBe(r.made.id);
});
