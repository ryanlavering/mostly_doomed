/* MD-59 (owner, 2026-12-24): a word to the party while the bots play it: target this foe, stand, flee, explore over here, leave this way. An order changes what the bots want, not what they may do; whoever is dying still comes first.
   g.orders = null | {foe?: key, will?: 'stand' | 'flee', go?: {k: 'pin' | 'way', x, y, dir?}, head?: 'up' | 'down' (MD-138: to the surface, or deep), place?: {id, name, walk?: true: place by place, also when it is far (MD-270)} (MD-269: to a place on the world map; these two hold from place to place, through fights), rd, at: the map's name, deaf: {foe, will, go: [keys who go their own way this time]}}. Pure (no DOM, no dice: the device that gives the order rolls who listens). */
import { isMonsterKey, isOut, captives } from './encounter.js';
import { distOf } from './range.js';
import { startFlight, holdFast, nameOf, wayWords, names } from './flight.js';
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { entriesOf, guestly } from './owners.js';
import { seen, kindAt } from '../map/grid.js';
import { findPath, overlaps } from '../map/path.js';
import { DIR_WORDS } from '../map/entries.js';
import { PLACES } from '../map/scenetables.js';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), fightOn = g => !!(g.enc && g.enc.phase === 'combat');
const label = g => (g.map && g.map.label) || '';
const party = g => Object.keys(g.pos || {}).filter(k => k[0] === 'c' && !isOut(g, k));
export const botOf = (g, k) => Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === k);
/** The characters an order is for: the ones bots play, up and on the map. */
export const listeners = g => party(g).filter(k => botOf(g, k));
/** May this foe be named? One that stands where the party sees it. */
export const mayTarget = (g, k) => fightOn(g) && isMonsterKey(k) && !!g.pos[k] && !g.enc.down[k] && !!g.map && seen(g.map, g.pos[k]);
/** Does `key` follow the order of this kind ('foe' | 'will' | 'go')? */
export const heeds = (g, key, kind) => !!(g.orders && g.orders[kind] && !(g.orders.deaf[kind] || []).includes(key));
/** Who goes their own way this time: `chance(key)` 0..1 of listening, asked once for each order. Somebody always listens. */
export function whoIsDeaf(g, chance, rng = Math.random) {
  if (houseRule(g, 'heed') === 'all') return []; const all = listeners(g), deaf = all.filter(k => rng() >= chance(k)); return deaf.length && deaf.length === all.length ? deaf.slice(1) : deaf;
}
/** What an order does to a bot's plan for its turn (bots.js): {focus, retreat}. */
export function planOf(g, key) {
  if (key[0] === 'm' || !g.orders) return {}; return { ...(heeds(g, key, 'foe') ? { focus: g.orders.foe } : {}), ...(g.orders.will === 'stand' && heeds(g, key, 'will') ? { retreat: false } : {}) };
}
/** Fleeing by order, who does not listen fights on for that round, and then goes with the others. */
export const lingers = (g, key) => !!(g.orders && g.orders.will === 'flee' && !heeds(g, key, 'will') && g.enc && g.enc.round <= g.orders.rd);
const HEAD = { up: 'To the surface', down: 'Go deep' };
/** The order as a few words, for the chip and the log. */
export function orderWords(g) {
  const o = g.orders; if (!o) return ''; if (o.go) return o.go.k === 'pin' ? 'Explore there' : o.go.dir.length > 1 ? `Go ${DIR_WORDS[o.go.dir]}` : `Leave ${DIR_WORDS[o.go.dir]}`;
  return o.will === 'flee' ? 'Flee' : [o.foe && `Target ${o.foe.slice(2)}`, o.will === 'stand' && 'Stand'].filter(Boolean).join(', ') || (o.place ? `Go to ${o.place.name}` : HEAD[o.head] || '');
}

/** MD-129: a guest at a table that runs itself, holding a hero (or their own character): they may call an order as well. */
export const guestMay = (g, uid) => !!g.own && uid !== g.dm && entriesOf(g, uid).some(([, c]) => !c.away && guestly(g, c));
const ideas = (g, no) => { if (!no.length) return g; const who = names(no.map(k => nameOf(g, k))), w = `${who} ${no.length > 1 ? 'have' : 'has'} other ideas`; return tell(g, w + '.', { k: 'talk', a: no[0], w: w.slice(nameOf(g, no[0]).length).trim() }); };
const among = (g, deaf) => { const all = listeners(g); return (Array.isArray(deaf) ? deaf : []).filter((k, i, l) => all.includes(k) && l.indexOf(k) === i); };
/** `by`: {a, who} for a guest's call. Who goes their own way is then weighed by the table's device (`weigh`), which alone has the sheets. */
const put = (g, kind, val, deaf, words, by = null) => {
  const o = g.orders || { deaf: {} }, no = by ? [] : among(g, deaf), rd = g.enc.round || 0, { [kind]: _f, ...from } = o.from || {}, weigh = (o.weigh || []).filter(x => x !== kind);
  const n = { ...g, orders: { ...o, [kind]: val, at: label(g), rd, deaf: { ...o.deaf, [kind]: no }, ...(by ? { from: { ...from, [kind]: { a: by.a, rd } }, weigh: [...weigh, kind] } : { from, weigh }) } };
  const line = by ? `${by.who} calls: ${words}` : `Order: ${words}`;
  return ideas(tell(n, line + '.', { k: 'vote', w: line }), no);
};
const less = (g, kind) => { if (!g.orders || !g.orders[kind]) return g; const { [kind]: _, ...o } = g.orders; return { ...g, orders: o.foe || o.will || o.go || o.head || o.place ? o : null }; };
/** A place on the world map as an order says it: "the street market", or its own name. */
export const placeWords = p => { if (p.heard) return p.name; const k = PLACES.find(x => x.id === p.place); return k ? `the ${k.name.toLowerCase()}` : p.name || 'that place'; };
const sights = (g, id) => g.world && typeof id === 'string' && Object.hasOwn(g.world.places, id) && id !== g.world.here ? g.world.places[id] : null;
/** What a guest may call; never the way out of the scene. */
const CALLS = { foe: 'foe', stand: 'will', flee: 'will', pin: 'go' };
/** MD-129: one order for each guest in a round, the last one counts: what they called before, this round, goes. */
function call(g, d, a, on) {
  const m = g.map, e = g.enc, kind = CALLS[d.k]; if (!kind || g.halt || !guestMay(g, a)) return g;
  const hero = entriesOf(g, a).find(([, c]) => !c.away && guestly(g, c))[1], by = { a, who: String(d.who || '').slice(0, 24) || hero.card.name }, rd = e.round || 0;
  const ok = d.k === 'foe' ? typeof d.key === 'string' && mayTarget(g, d.key) && !(g.orders && g.orders.foe === d.key)
    : d.k === 'stand' ? fightOn(g) && !(g.orders && g.orders.will === 'stand')
    : d.k === 'flee' ? fightOn(g) && !(g.flight && ['flee', 'gone'].includes(g.flight.st)) && !(g.orders && g.orders.will === 'flee')
    : e.phase === 'free' && on;
  if (!ok) return g;
  let n = g; for (const [k, f] of Object.entries((g.orders || {}).from || {})) if (k !== kind && f.a === a && f.rd === rd) n = less(n, k);
  if (d.k === 'foe') return put(n, 'foe', d.key, [], `all on ${d.key.slice(2)}`, by);
  if (d.k === 'stand') return put(holdFast(n), 'will', 'stand', [], 'stand and fight', by);
  if (d.k === 'flee') return put(n, 'will', 'flee', [], 'flee', by);   // the way out is named by the table's device ('heard'), which alone knows the ways
  return put({ ...n, enc: { ...n.enc, idle: 0, ways: 0 } }, 'go', { k: 'pin', x: d.x, y: d.y }, [], 'explore over there', by);
}
/** MD-129: the table's device has weighed a guest's call: who goes their own way, and, to flee, by which way. */
function heard(g, d, on) {
  const o = g.orders, kind = d.what; if (!o || !(o.weigh || []).includes(kind)) return g;
  let n = { ...g, orders: { ...o, weigh: o.weigh.filter(x => x !== kind) } }; if (!o[kind]) return n;
  if (kind === 'will' && o.will === 'flee') {
    const m = g.map, at = on && seen(m, { x: d.x, y: d.y, sz: 1 }) && { x: d.x, y: d.y, ...(Object.hasOwn(DIR_WORDS, d.dir) ? { dir: d.dir } : {}) }, run = at ? startFlight(n, at) : n;
    if (run === n) return tell(less(n, 'will'), 'There is no way out they know of.', { k: 'vote', w: 'There is no way out they know of' });
    n = run;
  }
  const no = among(n, d.deaf); return ideas({ ...n, orders: { ...n.orders, deaf: { ...n.orders.deaf, [kind]: no } } }, no);
}
export function reduceOrders(g, op, h) {   // h: {dm}
  switch (op.k) { case 'g/order': break; default: return undefined; }
  const d = isObj(op.d) ? op.d : {}, m = g.map, e = g.enc; if (!m || !e || e.defeat) return g;
  const on = Number.isInteger(d.x) && Number.isInteger(d.y) && d.x >= 0 && d.y >= 0 && d.x < m.w && d.y < m.h;
  if (op.a !== h.dm) return call(g, d, op.a, on);
  switch (d.k) {
    case 'heard': return heard(g, d, on);
    case 'head': return e.phase === 'free' && Object.hasOwn(HEAD, d.to) && !(g.orders && g.orders.head === d.to) ? put(less(less(g, 'go'), 'place'), 'head', d.to, [], d.to === 'up' ? 'go to the surface' : 'go deep') : g;
    case 'there': return g.orders && g.orders.head ? tell(less(g, 'head'), g.orders.head === 'up' ? 'The party is on the surface.' : 'There is nothing deeper than this.', { k: 'vote', w: g.orders.head === 'up' ? 'The party is on the surface' : 'There is nothing deeper than this' }) : g;
    case 'place': { const p = sights(g, d.id); if (!p || (g.orders && g.orders.place && g.orders.place.id === d.id)) return g; const name = placeWords(p); return put(less(less(g, 'go'), 'head'), 'place', { id: d.id, name, ...(d.walk === true ? { walk: true } : {}) }, [], `go to ${name}`); }   // MD-269: in a fight too; they set out when it is over
    case 'came': { const p = g.orders && g.orders.place; if (!p) return g; const w = d.lost === true ? `The party knows no way to ${p.name} from here` : `The party has come to ${p.name}`; return tell(less(g, 'place'), `${w}.`, { k: 'vote', w }); }
    case 'off': return ['foe', 'will', 'go', 'head', 'place'].includes(d.what) ? less(g, d.what) : g.orders ? { ...g, orders: null } : g;
    case 'foe': return typeof d.key === 'string' && mayTarget(g, d.key) && !(g.orders && g.orders.foe === d.key) ? put(g, 'foe', d.key, d.deaf, `all on ${d.key.slice(2)}`) : g;
    case 'stand': return fightOn(g) && !(g.orders && g.orders.will === 'stand') ? put(holdFast(g), 'will', 'stand', d.deaf, 'stand and fight') : g;
    case 'flee': { const at = on && seen(m, { x: d.x, y: d.y, sz: 1 }) && { x: d.x, y: d.y, ...(Object.hasOwn(DIR_WORDS, d.dir) ? { dir: d.dir } : {}) }, n = fightOn(g) && at ? startFlight(g, at) : g; return n === g ? g : put(less(n, 'foe'), 'will', 'flee', d.deaf, `flee${at.dir ? `, ${wayWords(at).replace('the way ', '').replace('the ', 'to the ')}` : ''}`); }
    case 'pin': return e.phase === 'free' && on ? put({ ...g, enc: { ...e, idle: 0, ways: 0 } }, 'go', { k: 'pin', x: d.x, y: d.y }, d.deaf, 'explore over there') : g;
    case 'way': return e.phase === 'free' && Object.hasOwn(DIR_WORDS, d.dir) ? put(g, 'go', { k: 'way', dir: d.dir, ...(on && seen(m, { x: d.x, y: d.y, sz: 1 }) ? { x: d.x, y: d.y } : {}) }, [], d.dir.length > 1 ? `leave by the way ${DIR_WORDS[d.dir]}` : `leave to the ${DIR_WORDS[d.dir]}`) : g;
    default: return g;
  }
}
/** After every op: an order that has nothing left to say goes. */
export function runOrders(was, g) {
  if (g === was || !g.orders) return g; const o = g.orders;
  if (!g.map || !g.enc || g.enc.defeat || o.at !== label(g)) {
    if (!(o.head || o.place) || (g.enc && g.enc.defeat)) return { ...g, orders: null };
    return o.foe || o.will || o.go || o.at !== label(g) ? { ...g, orders: { ...(o.place ? { place: o.place } : { head: o.head }), at: label(g), rd: 0, deaf: {} } } : g;   // MD-138: on to the next place with it
  }
  const fight = fightOn(g); let n = g; if (o.foe && !mayTarget(g, o.foe)) n = less(n, 'foe'); if (o.will && !fight) n = less(n, 'will'); if (o.go && g.enc.phase !== 'free') n = less(n, 'go'); return n;
}

const upTo = (path, n, oth, sz) => { let k = Math.min(n, path.length); while (k > 0 && oth.some(q => overlaps(path[k - 1].x, path[k - 1].y, sz, q))) k--; return path.slice(0, k); };
/** One round of walking to a pin: {done} when somebody is there (or as near as can be), else {steps: [{key, path} | {key, door}]}. A pin on unseen ground is come at from the seen edge nearest to it. `shut`: locks given up on, "x,y". */
export function pinPlan(g, keys, meFor, pin, shut = new Set()) {
  const m = g.map, { w, h, cells } = m, open = { ...m, cells: cells.map((c, i) => 'DL'.includes(c) && !shut.has((i % w) + ',' + Math.floor(i / w)) ? 'o' : c) }, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 's' : open.cells[y * w + x];
  const reach = new Set(), todo = keys.map(k => g.pos[k].y * w + g.pos[k].x); todo.forEach(i => reach.add(i));
  while (todo.length) { const i = todo.pop(), x = i % w, y = Math.floor(i / w); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * w + x + dx; if (!'suDL'.includes(at(x + dx, y + dy)) && !reach.has(j)) { reach.add(j); todo.push(j); } } }
  const far = i => Math.hypot(i % w - pin.x, Math.floor(i / w) - pin.y), dark = kindAt(m, pin.x, pin.y) === 'u', edge = i => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(i % w + a, Math.floor(i / w) + b) === 'u');
  const all = [...reach], list = dark && all.some(edge) ? all.filter(edge) : all, i = list.sort((a, b) => far(a) - far(b))[0], goal = { x: i % w, y: Math.floor(i / w) }, cheb = p => Math.max(Math.abs(p.x - goal.x), Math.abs(p.y - goal.y));
  if (keys.some(k => cheb(g.pos[k]) <= (dark ? 0 : 1))) return { done: true, goal };
  const steps = [], ends = [], diag = (g.mode && g.mode.diag) || '555';
  for (const key of [...keys].sort((a, b) => cheb(g.pos[a]) - cheb(g.pos[b]))) {
    const pos = g.pos[key], sz = pos.sz || 1, oth = [...Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({ ...p, hostile: isMonsterKey(k) && !isOut(g, k) })), ...captives(g), ...ends];
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const c = { x: goal.x + dx, y: goal.y + dy }; if (!reach.has(c.y * w + c.x) || c.x < 0 || c.x >= w) continue; if (c.x === pos.x && c.y === pos.y) break;
      const p = findPath(open, pos, c, oth, diag, 0, undefined, distOf(g)); if (!p || !p.path.length) continue;
      const k = p.path.findIndex(s => 'DL'.includes(cells[s.y * w + s.x])); if (k === 0) { const q = p.path[0]; if (!steps.some(s => s.door)) steps.push({ key, door: { x: q.x, y: q.y, act: cells[q.y * w + q.x] === 'D' ? 'open' : 'unlock' } }); break; }
      const path = upTo(k < 0 ? p.path : p.path.slice(0, k), Math.max(1, Math.floor(((meFor(key) || {}).speed ?? 30) / 5)), oth, sz); if (path.length) { const e = path.at(-1); ends.push({ x: e.x, y: e.y, sz }); steps.push({ key, path }); break; }
    }
  }
  return steps.length ? { steps, goal } : { done: true, goal };
}
