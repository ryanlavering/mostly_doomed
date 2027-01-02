/* MD-5, stage 3: the world on the device that runs the table (docs/design/world.md). Which place lies past a way, and each place as it was left. The rules of what may lie where are src/map/world.js's.
   Kept under md.table.world.<room>: the world, and `recs`: {place id: {local: the DM's record of its map, rows: its monsters in the tracker, bodies, quiet}}. Nothing of it is sent; what everybody may see of it goes out on its own (stage 4). */
import { host } from './host.js';
import { settled } from './encounter.js';
import { houseRule } from './allow.js';
import { handOf, aimOf } from './questlist.js';
import { marbleFor } from '../map/floors.js';
import { nearestPlace, apart, wayNearer, isSurface, downward, belowNow, spotNear, towards, trip, TRIP_OVER, upChance, upward, LANDS, publicPlace, addPlace, emptyWorld, farSpot, landFor, nodeAt, floorOf, openWay, past, under, stepFrom, toUnknown, walked, waysOf, fitting, houseOf, houseWays } from '../map/world.js';
import { canClimb } from './windows.js';
import { arriveBy, cleanEntries, DIR_WORDS, OPPOSITE, wayDir } from '../map/entries.js';
import { decode } from '../map/grid.js';
import { shortOf } from './lamppane.js';
import { priceAt } from './trade.js';
import { sidesOf } from '../map/path.js';
import { loadLocal, mapMonsters, rawLocal, setEntries } from '../map/mappane.js';
import { PLACES } from '../map/scenetables.js';
import { aimFrom, withPassage, SHORT, SHORT_NAME } from '../map/passage.js';
import { lockMost } from './keys.js';
import { distances, place } from '../map/scene.js';

const KEY = t => 'md.table.world.' + ((t.meta && t.meta.roomId) || 'x'), SIDES = ['n', 'e', 's', 'w'], RECS = 60, HANDED = 20, TOP = 2, BOTTOM = -4;
const openAir = place => !!(PLACES.find(p => p.id === place) || {}).out && place !== 'ruined-keep';
export function loadWorld(t) { try { const w = JSON.parse(localStorage.getItem(KEY(t))); if (w && w.v === 1 && w.nodes) return { recs: {}, ...w }; } catch {} return { ...emptyWorld(), recs: {} }; }
/** Kept as long as there is room: the places left longest ago lose their record first (they are then laid out anew when the party comes back). */
function keep(t, w) {
  if (!w.key) w.key = Math.random().toString(36).slice(2, 10) || 'w';   // so that a table that knew another world starts its map afresh
  const ids = Object.keys(w.recs).sort((a, b) => (w.recs[a].left || 0) - (w.recs[b].left || 0)); while (ids.length > RECS) delete w.recs[ids.shift()];
  for (;;) { try { localStorage.setItem(KEY(t), JSON.stringify(w)); return; } catch { if (!ids.length) return; delete w.recs[ids.shift()]; } }
}
/** For whoever takes over as DM (whispered with the map, never an op): the world, with the places left last as they were left. */
export function exportWorld(t) {
  const { rested: _r, ...w } = loadWorld(t); if (!w.key) return null;
  const ids = Object.keys(w.recs).sort((a, b) => (w.recs[b].left || 0) - (w.recs[a].left || 0)).slice(0, HANDED); return { ...w, recs: Object.fromEntries(ids.map(id => [id, w.recs[id]])) };
}
const DIRS = Object.keys(OPPOSITE), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** The new DM's device takes it on: only sound places, each on a spot of its own. */
export function importWorld(t, w) {
  if (!isObj(w) || w.v !== 1 || !/^\w{1,20}$/.test(w.key) || !isObj(w.nodes) || !Number.isInteger(w.n)) return; const nodes = {}, spots = new Set();
  for (const [id, n] of Object.entries(w.nodes)) {
    if (!/^p\d{1,4}$/.test(id) || +id.slice(1) > w.n || !isObj(n) || !PLACES.some(p => p.id === n.place) || !LANDS.includes(n.land) || !Array.isArray(n.at) || n.at.length !== 3 || !n.at.every(Number.isInteger) || spots.has(n.at.join())) continue; spots.add(n.at.join());
    nodes[id] = { id, place: n.place, land: n.land, at: [...n.at], name: String(n.name || '').slice(0, 40), ways: cleanEntries(n.ways).filter(e => DIRS.includes(e.dir)), taken: DIRS.filter(d => Array.isArray(n.taken) && n.taken.includes(d)), w: n.w | 0, h: n.h | 0, ...(typeof n.story === 'string' && /^[a-z0-9-]{1,16}$/.test(n.story) ? { story: n.story } : {}), ...(typeof n.quest === 'string' && /^\w{1,12}$/.test(n.quest) ? { quest: n.quest } : {}), ...(Number.isInteger(n.asof) ? { asof: n.asof } : {}) };
  }
  const recs = {}; for (const [id, r] of Object.entries(isObj(w.recs) ? w.recs : {}).slice(0, RECS)) if (nodes[id] && isObj(r) && isObj(r.local) && typeof r.local.enc === 'string' && decode(r.local.enc)) recs[id] = { local: r.local, rows: Array.isArray(r.rows) ? r.rows : [], bodies: Array.isArray(r.bodies) ? r.bodies : [], quiet: r.quiet === true, ...(r.ran === true ? { ran: true, ...(Number.isInteger(r.saw) ? { saw: r.saw } : {}) } : {}), left: Number(r.left) || 0, longs: r.longs | 0 };
  keep(t, { v: 1, key: w.key, n: w.n, here: nodes[w.here] ? w.here : null, nodes, recs, longs: w.longs | 0, below: Math.max(0, w.below | 0) });
}
/** The party leaves by the side `dir` without walking there (the scene card): under the open sky a way is made on that edge when the map has none. */
export function edgeWay(t, dir) { const l = loadLocal(t), list = l && openWay(l, l.entries, dir); if (list && list.length !== cleanEntries(l.entries).length) setEntries(t, list); }
/** MD-93 (owner, 2026-12-25): a way that leads to a place the party has been to is known by its name, so the way back always is. The mark is kept with the ways of the map on this device; publishMap sends it. */
const beenTo = (w, n) => !!n && !(isHeard(n) && !w.recs[n.id]);   // not one they have only heard of
export function nameKnown(t) {
  const l = loadLocal(t), w = l && loadWorld(t), n = l && hereIn(w, l); if (!n) return false; const list = cleanEntries(l.entries), next = list.map(({ known: _k, ...e }) => beenTo(w, past(w, n.id, wayDir(l, e)).node) ? { ...e, known: true } : e);
  if (JSON.stringify(list) === JSON.stringify(next)) return false; setEntries(t, next); return true;
}
export const clearWorld = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
const sideList = l => JSON.stringify(l.map(e => [e.x, e.y, e.dir]).sort());
/** The place the party is in: the one whose map this device holds. null for a map that came from elsewhere (built by hand, a rewind to an older table). */
export function hereIn(w, local) {
  if (!local) return null; const now = sideList(waysOf(local, local.entries)), same = n => n && n.w === local.w && n.h === local.h && sideList(n.ways) === now;
  const h = w.nodes[w.here]; if (h && h.w === local.w && h.h === local.h && h.name === local.label) return h;   // also when the DM has moved a way since
  return same(h) ? h : Object.values(w.nodes).find(same) || null;
}
/** The ways out of a place the party knows of: those whose square it has seen, and under the open sky every side. */
export function knownWays(n, unseen = new Set(), climb = false) {   // climb: they can leave by a window (MD-275)
  const seen = n.ways.filter(e => (climb || !e.win) && (!unseen.has(e.x + ',' + e.y) || n.taken.includes(e.dir))); if (openAir(n.place)) for (const dir of SIDES) if (!seen.some(e => e.dir === dir)) seen.push({ dir }); return seen;
}
const unseenOf = (w, id, local, here) => new Set(((id === here ? local : (w.recs[id] || {}).local) || {}).unrevealed || []);
/** MD-108: the nearest shop, by places on the way, where the party has seen `name` for sale and some was left: {id, name, who, path}, or null. Only traders that came into view count (`out`), and the place they are in now is not one to go back to. */
export const SHOP_FAR = 4, GEAR_FAR = 2, TRIPS = 4;   // places on the way; times they go back to one shop (so that a deal that fails cannot keep them walking to and fro)
export function shopFor(t, name, w = loadWorld(t), local = loadLocal(t)) {
  const n = hereIn(w, local), seller = id => id !== (n && n.id) && ((w.trips || {})[id] || 0) < TRIPS && (((w.recs[id] || {}).local || {}).feats || []).find(f => f.trade && f.out && (f.wares || []).some(x => x.name.toLowerCase() === name.toLowerCase() && x.q > 0)); if (!n) return null;
  const s = nearestPlace(w, n.id, seller); return s && { ...s, name: w.nodes[s.id].name, who: seller(s.id).name };
}
/** What the party goes back to a shop for now: {what: "torches", id, path, name, who}, or null. Torches first (MD-108); then the nearest shop, not as far away, where somebody would buy a potion or better gear with the coins they have (MD-110): the rule set says what, as it does at the counter. */
export function errand(t, w = loadWorld(t), local = loadLocal(t)) {
  const g = t.view().game, rule = houseRule(g, 'back'), n = hereIn(w, local), pd = host(); if (!n || rule === 'never') return null;
  for (const x of shortOf(g)) { const s = shopFor(t, x, w, local); if (s && s.path.length <= SHOP_FAR) return { ...s, what: `${x.toLowerCase()}es` }; }
  if (rule !== 'all' || !pd || !pd.shopping) return null;
  const who = Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => c.card.cid);
  const deal = id => { if (id === n.id || ((w.trips || {})[id] || 0) >= TRIPS) return null; for (const f of ((w.recs[id] || {}).local || {}).feats || []) if (f.trade && f.out) for (const c of who) { const d = pd.shopping(c, { trade: f.trade, off: f.off, wares: f.wares || [] }, cp => priceAt(f, cp), 0, true); if (d) return { what: d.wear ? 'better gear' : `a ${d.name.toLowerCase()}`, who: f.name }; } return null; };
  const s = nearestPlace(w, n.id, id => !!deal(id)); return s && s.path.length <= GEAR_FAR ? { ...s, name: w.nodes[s.id].name, ...deal(s.id) } : null;
}
/** They set out for the shop next door: one of the trips to it. */
export function shopTrip(t, id) { const w = loadWorld(t); if (!w.key) return; w.trips = { ...w.trips, [id]: ((w.trips || {})[id] || 0) + 1 }; keep(t, w); }
/** Which sides to leave by, best first: ways nobody has taken, else the first step back towards the nearest place that has one. After five encounters below ground, mostly what leads up (MD-136). null: this map is not one of the world's; []: everything has been walked. */
export const wantedSides = (t, shop = null, rng = Math.random) => { const r = wantedTrip(t, shop, rng); return r && r.sides; };
/** The same as {sides, hops: the ways they have walked before that it takes, when it is a longer trip (MD-270), name?: what they make for}. */
export function wantedTrip(t, shop = null, rng = Math.random) {   // shop: errand()'s answer (MD-108)
  const w = loadWorld(t), local = loadLocal(t), n = hereIn(w, local); if (!n) return null; const by = (sides, hops = [], name = '') => ({ sides, hops, name });
  if (shop) return by([shop.path[0]], shop.path);
  const known = x => knownWays(x, unseenOf(w, x.id, local, n.id)).filter(e => x.taken.includes(e.dir) || !(x.shut || []).includes(e.dir)), head = headOf(t.view().game);   // MD-138: an order for where to go comes before the party's own wish for daylight
  const goal = !head && goalNow(t, w); if (goal) {   // MD-244: a story map they have heard of, else the quest in hand, before their own wish for daylight
    const near = nearestPlace(w, n.id, x => x === goal.id); if (near && near.path.length) return by([near.path[0]], near.path, goal.name);
    if (!near && (goal.story || goal.quest)) { const path = w.n - (goal.asof | 0) <= TALE_FAR && !tired(w, goal.id) && towards(w, n.id, goal.id, known); return path ? by([path[0]], path.slice(0, -1), goal.name) : by([], [], goal.name); }   // no way there, or too long on the way: the long road, which ends there (beginNext)
  }
  const up = head ? +(head === 'up') : upChance(w.below | 0), rise = head === 'down' ? downward(w, n.id, known) : up && rng() < up && upward(w, n.id, known); if (rise) return by(rise);
  const path = toUnknown(w, n.id, known); if (!path) return by([]);
  return path.length ? by([path[0]], path) : by(known(n).map(x => x.dir).filter(d => !n.taken.includes(d) && !past(w, n.id, d).node));
}
const headOf = g => (g && g.orders && g.orders.head) || '';
/** MD-269: the way from here to a place of the world, over ways the party has walked: {path: [dir], hops: those of them they have walked}, empty when they are there; null when there is none, or this map is not one of the world's. */
export function wayTo(t, id) {
  const w = loadWorld(t), l = loadLocal(t), n = hereIn(w, l), r = n && nearestPlace(w, n.id, x => x === id); if (r || !n || !isHeard(w.nodes[id])) return r && { ...r, hops: r.path };
  const path = towards(w, n.id, id, x => knownWays(x, unseenOf(w, x.id, l, n.id)).filter(e => x.taken.includes(e.dir) || !(x.shut || []).includes(e.dir))); return path && { id, path, hops: path.slice(0, -1) };   // MD-244: only heard of: that way, as far as they can tell
}
/* MD-244: a story map the party has heard of is a place of the world with `story` = the map's id until they come there; where a quest leads has `quest` = its id. */
const TALE_FAR = 8;   // places on the way there before the road simply leads to it
export const heardOf = w => Object.values(w.nodes).find(n => n.story) || null;
const heardPlace = n => ({ id: n.id, place: n.place, name: n.name, at: n.at, enc: '', ways: [], heard: true });
/** The table has lost sight of it (a step back in time): said again. True when it was. */
export function sayHeard(t, g) { const w = loadWorld(t), q = ((g.quests || {}).list || []).filter(x => x.st === 'open').map(x => x.id), n = Object.values(w.nodes).find(x => (x.story || q.includes(x.quest)) && !((g.world || {}).places || {})[x.id]); return !!n && !!g.world && g.world.w === w.key && t.submit('g/world', { w: w.key, here: g.world.here, place: heardPlace(n) }) !== false; }
const isHeard = n => !!n && !!(n.story || n.quest);
/* MD-300 (owner, 2027-01-01): "I picked a mystery 'heard about it' spot", and the party went to and fro for ever. world.road = {id, best: the fewest steps it ever seemed to be from there, n: places since then that brought them no nearer, at: the last place counted}. */
const PATIENCE = 3, tired = (w, id) => !!w.road && w.road.id === id && w.road.n >= PATIENCE;
/** The place they have only heard of that they make for: as told, else by themselves; null without one. */
export function heardAim(t, g, w = loadWorld(t)) { const o = g.orders || {}, n = o.place ? w.nodes[o.place.id] : o.head || o.go ? null : goalNow(t, w); return isHeard(n) ? n : null; }
/** Have they looked for a way there long enough? Then the long road takes them (beginNext). */
export const roadLost = (t, id) => tired(loadWorld(t), id);
/** They set out from here for a place only heard of: has the last stretch brought them nearer? */
export function noteRoad(t, id) {
  const w = loadWorld(t), n = hereIn(w, loadLocal(t)), goal = w.nodes[id]; if (!n || !goal) return; const had = w.road && w.road.id === id ? w.road : { id, best: Infinity, n: 0, at: '' }; if (had.at === n.id) return;
  const r = wayTo(t, id), left = r ? r.path.length + apart(r.path.reduce((a, d) => { if (!a.id) return a; const p = past(w, a.id, d); return { at: p.at, id: p.node && p.node.id }; }, { at: n.at, id: n.id }).at, goal.at) : Infinity, near = left < had.best; w.road = { id, best: near ? left : had.best ?? Infinity, n: near ? 0 : had.n + 1, at: n.id }; if (w.road.best === Infinity) w.road.best = 999; keep(t, w);
}
/** Is this the first time they are here, so that there may be ways they have not seen yet? */
export function newHere(t) { const w = loadWorld(t), n = hereIn(w, loadLocal(t)); return !!n && !w.recs[n.id]; }
/** Where the party wants to go by itself: a story map it has heard of, else where the quest in hand takes it, unless it ran from there and has not slept since. null without either. */
export function goalNow(t, w = loadWorld(t)) { const tale = heardOf(w); if (tale) return tale; const q = handOf(t.view().game), n = q && w.nodes[aimOf(q)], r = n && w.recs[n.id]; return n && !(r && r.ran && (r.longs | 0) >= (w.longs | 0)) ? n : null; }
/** Put it on the map, two to four places from here: where a story map is, or where a quest leads. Its place in the world, or '' when that cannot be done now. */
export function hearOf(t, g, { map = '', quest = '', heard, place }, rng = Math.random) {
  const w = loadWorld(t), n = hereIn(w, loadLocal(t)); if (!n || !w.key || !g.world || g.world.w !== w.key) return ''; const at = spotNear(w, n.at, map ? 0 : floorOf(place), rng); if (!at) return '';
  const { recs, ...bare } = w, [next, id] = addPlace(bare, { place, at, land: landFor(place, n), name: heard }); Object.assign(next.nodes[id], { asof: next.n }, map ? { story: map } : { quest });
  if (t.submit('g/world', { w: w.key, here: g.world.here, place: heardPlace(next.nodes[id]) }) === false) return ''; keep(t, { ...next, recs }); return id;
}
/** MD-138: how deep the party is: {top: on the surface, end: nothing is deeper}, or null on a map that is not one of the world's. */
export function depthNow(t) { const w = loadWorld(t), n = hereIn(w, loadLocal(t)); return n && { top: isSurface(n.place), end: n.at[2] <= BOTTOM }; }
/** Floors below or above the ground, 0 on a map from elsewhere (MD-139). */
export function floorsOff(t) { const w = loadWorld(t), n = hereIn(w, loadLocal(t)); return n ? Math.abs(n.at[2]) : 0; }
/** The ways here that the party sees and cannot walk to (`open`: those it can): remembered, or it would come back for them for ever. */
export function noteShut(t, open) {
  const w = loadWorld(t), l = loadLocal(t), n = hereIn(w, l); if (!n) return; const shut = knownWays(n, unseenOf(w, n.id, l, n.id)).map(e => e.dir).filter(d => !n.taken.includes(d) && !open.includes(d));
  if (JSON.stringify(shut) === JSON.stringify(n.shut || [])) return; w.nodes[n.id] = { ...n, shut }; keep(t, w);
}
/** The ways out the party knows of here, for the question which way to go: [{dir, to: the kind of place, when they have been that way}]. */
export function waysFrom(t) {
  const w = loadWorld(t), local = loadLocal(t), n = hereIn(w, local); if (!n) return [];
  const near = errand(t, w, local);   // MD-108: said in front of whoever chooses
  return knownWays(n, unseenOf(w, n.id, local, n.id), canClimb(t.view().game)).map(({ dir, win }) => { const to = (win || n.taken.includes(dir)) && past(w, n.id, dir).node; return { dir, to: to ? ((PLACES.find(p => p.id === to.place) || {}).name || to.name) + (win ? ', by the window' : '') : '' }; }).map(x => { return near && near.path[0] === x.dir && x.to ? { ...x, to: `${x.to}, for ${near.what}` } : x; });
}
/** What lies past the side `dir` of the place the party is in: {from, dir, node} (been there), {from, dir, places} to choose from, or null: a journey, anywhere. */
export function nextBy(t, dir) {
  const w = loadWorld(t), n = dir && hereIn(w, loadLocal(t)); if (!n) return null;
  const p = past(w, n.id, dir); return p.node ? w.recs[p.node.id] ? { from: n.id, dir, node: p.node, ...(n.ways.some(e => e.win && e.dir === dir) ? { win: true } : {}) } : { from: n.id, dir, places: [p.node.place], again: p.node.id, ...(p.node.story ? { story: p.node.story } : {}) } : { from: n.id, dir, places: p.places };
}
/** MD-239: who falls through the floor here comes out there: nextBy()'s answer with `drop`, the floors. Never into a place the party has only heard of: that one is to be walked into. */
export function fallTo(t, deep) {
  const w = loadWorld(t), n = hereIn(w, loadLocal(t)), to = n && under(w, n.id, deep, BOTTOM, x => !!(x.story || x.quest) && !w.recs[x.id]); if (!to) return null; const by = { from: n.id, dir: 'down', drop: to.drop };
  return to.node ? w.recs[to.node.id] ? { ...by, node: to.node } : { ...by, places: [to.node.place], again: to.node.id } : { ...by, places: to.places };
}
/** The spot `via` leads to. */
const spotBy = (from, via) => via.dir === SHORT ? from.at : via.drop ? [from.at[0], from.at[1], from.at[2] - via.drop] : stepFrom(from.at, via.dir);
/** MD-270: each place between, on a quick trip: the chance that somebody is met there; null when long ways are walked place by place. */
export const tripOdds = g => ({ ten: .1, five: .2, safe: 0, walk: null })[houseRule(g, 'trips')];
export const isTrip = (g, hops) => tripOdds(g) !== null && !!hops && hops.length > TRIP_OVER;
/** The trip over `hops`, as far as it gets: trip()'s answer (world.js) with `by` for the way in, like nextBy(). Enemies still standing in a place hold the party up there for sure. */
export function takeTrip(t, hops, rng = Math.random) {
  const w = loadWorld(t), n = hereIn(w, loadLocal(t)), r = n && trip(w, n.id, hops, { each: tripOdds(t.view().game) || 0, rng, busy: id => Object.keys(((w.recs[id] || {}).local || {}).staged || {}).some(k => k[0] === 'm') }); if (!r) return null;
  const node = w.nodes[r.end]; return { ...r, by: w.recs[node.id] ? { from: r.from, dir: r.dir, node } : { from: r.from, dir: r.dir, places: [node.place], again: node.id } };
}
/** MD-156: would this side lead to a place they have come back to twice already since the last new place or fight? */
export function roundAgain(t, dir) { const w = loadWorld(t), by = nextBy(t, dir), n = t.view().game.combats | 0; return !!(by && by.node) && (w.back || []).filter(([id, at]) => id === by.node.id && at === n).length >= 2; }
let counted = '';
/** MD-31: a long rest somebody has taken is counted once; a place remembers how many there had been when the party left it. */
export function noteRest(t, g) {
  const r = g.rest; if (!r || r.kind !== 'long' || counted === r.id || !r.rows.some(x => x.st === 'taken')) return; counted = r.id;
  const w = loadWorld(t); if (!w.key || w.rested === r.id) return; w.rested = r.id; w.longs = (w.longs | 0) + 1; keep(t, w);
}
const REFILL = { half: 0.5, always: 1, never: 0 };
/** Have new monsters moved into a place the party comes back to? (owner, 2026-12-24: quiet until a long rest, then half the time). Not where some of the old ones are still about. `resting`: the long rest on the way there. */
export const movedIn = (rec, longs, resting, rule, rng = Math.random) => !Object.keys((rec.local || {}).staged || {}).some(k => k[0] === 'm') && ((longs | 0) > (rec.longs | 0) || resting) && rng() < REFILL[rule];
/** Before the party leaves: this place as it is now. Monsters still about hide where they stood, a prize in the open lies there again, bodies stay. */
export function leavePlace(t, g) {
  const w = loadWorld(t), n = hereIn(w, loadLocal(t)); if (!n || !g.map) return;
  let r; try { r = JSON.parse(rawLocal(t)); } catch { return; } const down = (g.enc && g.enc.down) || {}, pd = host();
  const staged = Object.fromEntries(Object.entries(r.staged || {}).filter(([k]) => k[0] !== 'm' || !down[k]).map(([k, p]) => { const { veiled: _v, ...q } = p; return [k, q]; }));
  for (const [k, p] of Object.entries(g.pos)) if (k[0] === 'm' && !down[k]) staged[k] = { x: p.x, y: p.y, ...sidesOf(p), reach: p.reach || 5, auto: true };
  const loot = [...(r.loot || []), ...(g.loot || []).filter(l => !(r.loot || []).some(x => x.id === l.id))].filter(l => !l.hero), names = new Set(Object.keys(staged).map(k => k.slice(2))), { lurk: _l, draft: _d, ...rest } = r;
  const mine = new Set(mapMonsters(t, g)), rows = (((pd && pd.bag && pd.bag.init) || {}).rows || []).filter(x => names.has(x.name) && mine.has(x.name));
  w.recs[n.id] = JSON.parse(JSON.stringify({ local: { ...rest, staged, loot, autoPlaced: [], hiddenRows: [...names] }, rows, bodies: (g.bodies || []).map(({ ask: _a, ...b }) => b), quiet: settled(g) && !names.size && !loot.length, ...((g.flight || {}).st === 'gone' && !g.flight.quiet && Object.keys(g.pos).some(k => k[0] === 'm' && !down[k]) ? { ran: true, saw: Object.keys(g.pos).filter(k => k[0] === 'm' && !down[k]).length + Object.entries(r.staged || {}).filter(([k, p]) => k[0] === 'm' && p.veiled && !down[k] && !g.pos[k]).length } : {}), left: Date.now(), longs: w.longs | 0 }));
  w.here = n.id; w.nodes[n.id] = { ...n, ways: waysOf(loadLocal(t), r.entries) }; keep(t, w);
  if (n.w === g.map.w && n.h === g.map.h) t.submit('g/world', { w: w.key, here: n.id, place: publicPlace(w.nodes[n.id], g.map) });   // MD-30: the world map keeps it as the party saw it last
}
/** An edge of the open country was the way out: from now on it is a way like the others, on both of its sides. */
export function markEdge(t, spot, dir) {
  const w = loadWorld(t), l = loadLocal(t), n = hereIn(w, l); if (!n || n.ways.some(e => e.dir === dir)) return;
  const e = { x: spot.x, y: spot.y, name: `${DIR_WORDS[dir][0].toUpperCase() + DIR_WORDS[dir].slice(1)} side`, ...(wayDir(l, spot) === dir ? {} : { dir }) }, entries = cleanEntries([...(l.entries || []), e]);
  setEntries(t, entries); w.nodes[n.id] = { ...n, ways: waysOf(l, entries) }; w.here = n.id; keep(t, w);
}
/** Where a new place will lie. */
function spotFor(w, place, via) { const from = via && w.nodes[via.from], at = from && spotBy(from, via); return via && via.again && w.nodes[via.again] ? w.nodes[via.again].at : at && !nodeAt(w, at) ? at : farSpot(w, place); }
/** MD-273: how big its map may be, for sceneMap(); {} when nothing stands over or under it. */
export function fitFor(t, place, via) { const w = loadWorld(t); return fitting(w, spotFor(w, place, via), via && w.nodes[via.from]); }
/** They come out of a passage: the way in here leads back through it. */
const cameBy = (m, entries, from) => { const l = cleanEntries(entries), i = Math.max(0, l.findIndex(e => wayDir(m, e) === SHORT)); return l.map((e, j) => j === i ? { x: e.x, y: e.y, name: SHORT_NAME, dir: SHORT, to: from } : e); };
const PASSAGES = .5;
/** A new place: `rec` = its map as built, `via` = nextBy()'s answer when a way led here. Without one, or when the spot has been taken since, it lies apart from the rest. */
export function joinPlace(t, rec, place, via = null, cut = false) {   // cut: a passage may be dug here (MD-302)
  const m = decode(rec.enc); if (!m) return ''; let w = loadWorld(t), id; w.below = belowNow(w.below, place, true); w.back = []; const { recs, ...bare } = w, from = via && bare.nodes[via.from], z = from ? (via.dir === SHORT ? spotFor(bare, place, via) : spotBy(from, via))[2] : 0;
  const back = via && !via.drop ? OPPOSITE[via.dir] : null, spot = spotFor(bare, place, via), house = houseOf(bare, spot, place, from), end = !house && z >= TOP ? 'up' : z <= BOTTOM ? 'down' : ''; if (end && back !== end) rec.entries = cleanEntries(rec.entries).filter(e => wayDir(m, e) !== end);   // a mine does not climb for ever
  rec.entries = houseWays(bare, m, rec.entries, { at: spot, place, house, back, top: TOP }); { const aim = Object.values(w.nodes).some(isHeard) && heardAim(t, t.view().game, w); if (aim && !(via && via.again === aim.id)) rec.entries = wayNearer(bare, m, rec.entries, spot, aim.at, place); }   // MD-300
  if (back === SHORT) rec.entries = cameBy(m, rec.entries, via.from);
  if (cut && houseRule(t.view().game, 'passage') === 'on') { const to = aimFrom(spot, Object.values(bare.nodes).filter(n => isHeard(n) && !recs[n.id] && n.id !== (via && via.again)), lockMost(Object.values(t.view().game.cards).filter(c => !c.away).map(c => Number(c.card.level) || 1))); if (to && Math.random() < PASSAGES) Object.assign(rec, withPassage(rec, to));   // no throw where there is nowhere to lead to
  }
  const own = house ? { house } : {}, hall = marbleFor(house, place); if (hall && rec.mood) rec.mood = { ...rec.mood, floor: hall };   // MD-273, MD-274: nothing leads out over the street; a tower climbs, a palace spreads
  if (via && via.again && bare.nodes[via.again]) { id = via.again; const { story: _s, quest: _q, ...was } = bare.nodes[id]; w = { ...bare, nodes: { ...bare.nodes, [id]: { ...was, ways: waysOf(m, rec.entries), w: m.w, h: m.h, name: rec.name, ...own } } }; }
  else {
    const at = from && spotBy(from, via), joined = at && !nodeAt(bare, at);
    [w, id] = addPlace(bare, { place, at: joined ? at : farSpot(bare, place), land: landFor(place, joined ? from : null), name: rec.name, ways: waysOf(m, rec.entries) }); w.nodes[id] = { ...w.nodes[id], w: m.w, h: m.h, ...own };
    if (!joined) { keep(t, { ...w, here: id, recs }); return id; }
  }
  keep(t, { ...(from && !via.drop ? walked(w, via.from, via.dir, id) : { ...w, here: id }), recs }); return id;
}
/** MD-246: the sides of the place they are in that lead back to enemies they ran from, each with how many of those they had in sight there (MD-261). */
export function ranFrom(t, w = loadWorld(t)) {
  const n = hereIn(w, loadLocal(t)), to = d => { const p = n && past(w, n.id, d); const r = p && p.node && w.recs[p.node.id]; return r && r.ran ? r.saw ?? Object.keys((r.local || {}).staged || {}).filter(k => k[0] === 'm').length : null; };
  return new Map(n ? Object.keys(OPPOSITE).map(d => [d, to(d)]).filter(([, c]) => c !== null) : []);
}
/** MD-246: enemies the party ran from do not wait at the door for them: whoever stands near the way in goes further off, where there is room. */
const DOOR = 8;
export function stepBack(m, staged, door, rng = Math.random) {
  const steps = distances(m, door), far = p => (steps.get(p.y * m.w + p.x) ?? DOOR) >= DOOR, near = Object.entries(staged).filter(([k, p]) => k[0] === 'm' && !far(p)); if (!near.length) return staged;
  const at = place(m, near.map(([, p]) => ({ sz: p.sz || 1 })), { x: door.x, y: door.y }, rng, { minFar: DOOR, together: true, taken: Object.values(staged).filter(far) }); return { ...staged, ...Object.fromEntries(near.flatMap(([k, p], i) => at[i] ? [[k, { ...p, x: at[i].x, y: at[i].y }]] : [])) };
}
/** Back to a place the party knows: {rec, rows, bodies, quiet} with the way they come by first (made now when the two maps only met by growing together), or null when it cannot be entered. */
export function openPlace(t, via, resting = false, met = false) {   // met: somebody is there now, whatever the chance was (MD-270)
  const { recs, ...w } = loadWorld(t), id = via.node.id, r = recs[id], m = r && decode(r.local.enc), back = OPPOSITE[via.dir], ways = m && (via.drop ? cleanEntries(r.local.entries) : openWay(m, r.local.entries, back)), list = via.drop ? ways : ways && arriveBy(m, back === SHORT ? cameBy(m, ways, via.from) : ways, back); if (!list) return null;   // MD-239: who falls in comes by no way
  const refill = met || movedIn(r, w.longs, resting, houseRule(t.view().game, 'refill')); r.local.entries = list; if (r.ran && list[0]) r.local.staged = stepBack(m, r.local.staged || {}, list[0]); const next = { ...w, back: refill ? [] : [...(w.back || []), [id, t.view().game.combats | 0]].slice(-30), below: belowNow(w.below, via.node.place, refill), nodes: { ...w.nodes, [id]: { ...w.nodes[id], ways: waysOf(m, list) } } };
  keep(t, { ...(via.drop ? { ...next, here: id } : walked(next, via.from, via.dir, id)), recs }); return { rec: r.local, rows: r.rows || [], bodies: r.bodies || [], quiet: !!r.quiet && !refill, refill, met, place: via.node.place, ...(via.win ? { win: true } : {}), ...(via.drop ? { drop: via.drop } : {}) };
}
