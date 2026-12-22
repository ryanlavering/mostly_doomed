// A scene = a small patch on one saved table (scenarios/crypt-free-16.json): who stands where, which foes wait, what the party has. No agent has to set it up.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const here = path.dirname(new URL(import.meta.url).pathname), read = f => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));
const pack = read('../../packs/srd-5.1.pack.json'), list = Object.values(pack).filter(Array.isArray).flat().concat(Object.values(pack.content || {}).filter(Array.isArray).flat());
export const monster = name => { const m = list.find(x => x && x.name === name && x.ac && x.hp !== undefined); if (!m) throw new Error('no monster called ' + name); return m; };
const SIZE = { Large: 2, Huge: 3, Gargantuan: 4 };
/** The kind letter of every square of a saved map ("24x17:25s5o..."): s wall, o floor, D door, L locked, ... */
export function squares(enc) { const [, w, h, body] = /^(\d+)x(\d+):(.*)$/.exec(enc), all = []; for (const [, n, k] of body.matchAll(/(\d+)([a-zA-Z])/g)) for (let i = 0; i < +n; i++) all.push(k); return { w: +w, h: +h, at: (x, y) => all[y * w + x] }; }
export function buildStorage(scene) {
  const base = read('scenarios/crypt-free-16.json'), s = { ...base.storage }, get = k => JSON.parse(s[k]), put = (k, v) => { s[k] = JSON.stringify(v); };
  const mapKey = Object.keys(s).find(k => k.startsWith('pd.table.map.')), T = get('game_table/v1'), map = get(mapKey), bag = get('prettydice.bag.v1');
  delete s[Object.keys(s).find(k => k.startsWith('pd.table.snap.'))];   // Start over would bring back the unpatched scene
  if (scene.foes) { map.staged = {}; map.hiddenRows = []; bag.init.rows = []; T.ops = T.ops.filter(o => !(o.d && o.d.key === 'm:Magmin 1')); }
  for (const f of scene.foes || []) { const m = monster(f.name), sz = f.sz || SIZE[m.size] || 1, hp = f.hp || +(m.hp.cur || m.hp.max || m.hp); f.at.forEach(([x, y], i) => { const n = `${f.name} ${i + 1}`; map.staged['m:' + n] = { x, y, sz, reach: 5, auto: !f.byHand }; map.hiddenRows.push(n); bag.init.rows.push({ name: n, total: 0, kind: 'npc', ac: +m.ac, hp: { cur: hp, max: Math.max(hp, +(m.hp.max || m.hp)) } }); }); }
  if (scene.captive === null) map.loot = map.loot.filter(l => l.id !== 'captive'); else if (scene.captive) Object.assign(map.loot.find(l => l.id === 'captive'), scene.captive);
  for (const [id, p] of Object.entries(scene.party || {})) {
    const c = bag.characters.find(x => x.id === id), { at, items, ...rest } = p; if (!c) throw new Error('no character ' + id); if (rest.hp !== undefined) rest.hp = Array.isArray(rest.hp) ? { cur: rest.hp[0], max: rest.hp[1] } : { ...c.hp, cur: rest.hp }; Object.assign(c, rest); if (items) c.items = [...c.items, ...items];
    for (const o of T.ops) { if (at && o.k === 'g/place' && o.d.key === 'c:' + id) Object.assign(o.d, { x: at[0], y: at[1] }); if (o.k === 'g/seat' && o.d.card.cid === id) { if (rest.hp) o.d.card.hp = rest.hp; if (p.bot !== undefined) o.d.bot = p.bot; } }
  }
  let playerBag = null;
  { const c = bag.characters.find(x => x.id === 'thessaly'); if (c && !(c.spells || []).length) c.spells = ['Sacred Flame', 'Healing Word', 'Cure Wounds', 'Bless'].map((name, i) => ({ id: 'ts' + i, name, mode: 'known' })); }   // the saved cleric has an empty spell list: by hand she was offered no spell (run 32)
  if (scene.phones === 2) { playerBag = JSON.stringify({ ...bag, characters: bag.characters.filter(c => c.id === scene.player), init: { round: 1, turn: 0, rows: [] } }); T.ops = T.ops.filter(o => !(o.k === 'g/seat' && o.d.card.cid === scene.player)); bag.characters = bag.characters.filter(c => c.id !== scene.player); }   // the player's phone brings that character itself
  if (scene.paused !== false) T.ops.push({ a: base.loopbackId, k: 'g/pause', d: { on: true } });   // the bots wait until the DM resumes: an agent needs a minute to read
  if (scene.noMap) {   // before any map: the DM still has to choose one
    T.ops = T.ops.filter(o => ['create', 'g/dm', 'g/seat'].includes(o.k)); T.ops.forEach((o, i) => { o.s = o.l = i + 1; }); T.lamport = T.ops.length; delete s[mapKey]; bag.init.rows = [];
    put('game_table/v1', T); put('prettydice.bag.v1', bag); for (const k in s) if (typeof s[k] !== 'string') s[k] = JSON.stringify(s[k]);
    return { storage: { ...s, ...(scene.storage || {}) }, query: base.query.replace(/seed=\d+/, 'seed=' + (scene.seed || 1)), dmId: base.loopbackId, meta: T.meta, playerBag };
  }
  const m = squares(map.enc), taken = {}, stand = (n, x, y, z = 1) => { for (let i = 0; i < z; i++) for (let j = 0; j < z; j++) { const k = m.at(x + i, y + j), c = `${x + i},${y + j}`; if (!k || k === 's') throw new Error(`${n} stands in a wall at ${c}`); if (taken[c]) throw new Error(`${n} and ${taken[c]} both stand at ${c}`); taken[c] = n; } };
  for (const o of T.ops) if (o.k === 'g/place' && o.d.key[0] === 'c') stand(o.d.key, o.d.x, o.d.y); for (const [k, p] of Object.entries(map.staged || {})) stand(k, p.x, p.y, p.sz);   // run 18: a Ghoul in a wall was moved next door by the app
  T.ops.forEach((o, i) => { o.s = o.l = i + 1; }); T.lamport = T.ops.length;
  put('game_table/v1', T); put(mapKey, map); put('prettydice.bag.v1', bag); for (const k in s) if (typeof s[k] !== 'string') s[k] = JSON.stringify(s[k]);
  return { storage: { ...s, ...(scene.storage || {}) }, query: base.query.replace(/seed=\d+/, 'seed=' + (scene.seed || 1)), dmId: base.loopbackId, meta: T.meta, playerBag };
}
/* `node scene.mjs <scene>` checks a scene file without a browser or the lock (start.sh does it before it queues). */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { buildStorage(JSON.parse(fs.readFileSync(new URL(`scenes/${process.argv[2]}.json`, import.meta.url), 'utf8'))); console.log(`scene ${process.argv[2]} is sound`); }
  catch (e) { console.error(`scene ${process.argv[2]}: ${e.message}`); process.exit(1); }
}
