/* The adventure goes on by itself (owner, 2026-12-23; docs/design/table-panel-mobile.md, section 12). At a "Just me" table, when three rounds of walking about after a fight, or five where they met nobody, brought nothing new, the party walks to a way out,
   the scene tables are rolled again and it arrives in the next scene. In "Full auto" unasked, otherwise after the answer to one question. Only the device that runs the table does this.
   The ways out come from the map this device keeps; nothing of them is sent: the log only says that the party leaves. */
import { readers } from './moments.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { guestly } from './owners.js';
import { hunting } from './secrets.js';
import { settled, quietRounds, knownOf, quietNeed, isOut, captives } from './encounter.js';
import { decides, manual, playsItself, waits, askOnward, askDeus, toldOnward } from './decide.js';
import { undoPending } from './undo.js';
import { partyOver } from './over.js';
import { beginNext, restFor } from './scenepane.js';
import { host } from './host.js';
import { lairNow } from './story.js';
import { sagaHolds } from './saga.js';   // MD-251
import { wantedTrip, takeTrip, isTrip, waysFrom, markEdge, errand, shopTrip, loadWorld, fallTo, noteShut, depthNow, roundAgain, wayTo, heardAim, roadLost, noteRoad, newHere } from './journey.js';
import { loadLocal, hiddenLeft } from '../map/mappane.js';
import { findPath, overlaps } from '../map/path.js';
import { distOf } from './range.js';
import { startSpots } from '../map/scene.js';
import { motionMode, busyMs } from '../map/motion.js';
import { waitK } from '../map/walk.js';
import { closeVeil, tickVeil, underVeil, openVeil, veiled, FADE_MS } from './veil.js';
import { usable } from './windows.js';
import { wayDir, OPPOSITE, DIR_WORDS } from '../map/entries.js';
import { gotAway } from './flight.js';   // MD-53

const XP_MS = 4000;
export const WALK_MS = 60000, STUCK_MS = 20000, SETTLE_MS = 600, STEPS = 60;   // longest walk out; how long a prize nobody can reach, or an award nobody can give, holds the party; a breath before it goes; squares a walker does at a time: the whole way in one go, a walk in stretches stopped and started (MD-40)
const KEY = t => 'md.table.onward.' + String((t.meta && t.meta.roomId) || 'x');
const fresh = room => ({ room, since: 0, at: 0, plan: null, sent: 0, tries: {}, veil: 0 });
let left = '', rested = '';   // the place just left, for the curtain
let mem = fresh('');
const going = t => { try { return localStorage.getItem(KEY(t)) || ''; } catch { return ''; } };
const setGoing = (t, v) => { try { v ? localStorage.setItem(KEY(t), v) : localStorage.removeItem(KEY(t)); } catch {} };
const AUTO = 'auto|';   // set in front of the key when nobody was asked: such a walk stops when somebody takes a character in hand or wants to decide
const unasked = (t, g) => playsItself(t) && !Object.values(g.cards || {}).some(c => !c.away && !c.bot && !guestly(g, c));   // a character you play yourself is not walked away; a guest's comes along (MD-129)
/** MD-156: is the party on its way out, everybody with it? Then the walk of a hero somebody plays by hand needs no tap either. */
export const leaving = t => mem.room === String((t.meta && t.meta.roomId) || 'x') && !!mem.plan && !!going(t);
const ROAD = 'road';   // MD-300: no side, but the long road to a place they have only heard of
const TO = /^to:(\w+)\|/;   // likewise: the way somebody picked
/** MD-199: the party walks on to the next place by a way out, as after "Move on" to the question (not the scene tables, which start somewhere else). */
export const moveOn = (t, g) => { setGoing(t, placeKey(g)); t.emit('state'); };
/** The known ways the party can walk to from where it stands. */
function openWays(t, g) {
  const l = loadLocal(t) || {}, key = party(g).find(k => !(g.dying && g.dying[k]) && !isOut(g, k)), sideOf = e => wayDir(g.map, (l.entries || []).find(x => x.x === e.x && x.y === e.y) || e);
  return key ? waysFrom(t).filter(({ dir }) => { const e = wayOut(g.map, g.pos[key], l.entries || [], !!(g.map.mood && g.map.mood.out), [dir]); return e && sideOf(e) === dir; }) : [];
}
/** What the party knows of this place: a question is asked once for each. */
export const placeKey = g => `onward:${(g.map && g.map.label) || ''}:${g.combats | 0}:${knownOf(g)}`;
const party = g => Object.keys(g.pos || {}).filter(k => k[0] === 'c');

/** Where the party leaves: a way out that is not the one it came by (the first), else outdoors the nearest edge of the map well away from there, else the way it came. Only what it has seen and can walk to. {x, y} or null. Pure. */
export function wayOut(map, from, entries = [], out = false, want = null) {   // want: the sides worth leaving by (journey.js)
  const reach = c => { if (map.cells[c.y * map.w + c.x] === 'u') return null; if (c.x === from.x && c.y === from.y) return 0; const p = findPath(map, from, c, []); return p ? p.path.length : null; };
  const nearest = l => { let best = null; for (const c of l) { const n = reach(c); if (n !== null && (!best || n < best.n)) best = { x: c.x, y: c.y, n }; } return best && { x: best.x, y: best.y }; };
  if (want && want.length) { const w = nearest(entries.filter(e => want.includes(wayDir(map, e)))); if (w) return w; }
  const other = !(want && want.length && out) && nearest(entries.slice(1)); if (other) return other;
  if (out) {
    const came = entries[0], edge = [];
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (Math.min(x, y, map.w - 1 - x, map.h - 1 - y) <= 1 && map.cells[y * map.w + x] === 'o' && (!came || Math.max(Math.abs(x - came.x), Math.abs(y - came.y)) >= 8)) edge.push({ x, y });
    const good = c => !want || want.includes(wayDir(map, c)); if (want && want.length && edge.some(good)) edge.splice(0, edge.length, ...edge.filter(good));
    edge.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y)); for (const c of edge.slice(0, 12)) if (reach(c) !== null) return c;
  }
  return nearest(entries.slice(0, 1));
}
/** The next stretch for one walker towards its spot: at most STEPS squares, never ending on somebody. [] = there, or no way. */
export function stretch(g, key, spot) {
  const pos = g.pos[key]; if (!pos || (pos.x === spot.x && pos.y === spot.y)) return [];
  const oth = Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({ ...p, hostile: k[0] === 'm' && !isOut(g, k) })).concat(captives(g)), p = findPath(g.map, pos, spot, oth, (g.mode && g.mode.diag) || '555', 0, undefined, distOf(g));
  if (!p) return []; let n = Math.min(STEPS, p.path.length); while (n > 0 && oth.some(o => overlaps(p.path[n - 1].x, p.path[n - 1].y, pos.sz || 1, o))) n--;
  return p.path.slice(0, n);
}
/** Has this place nothing more to give, and is everything of the last fight dealt with? */
function done(t, g, now) {
  const e = g.enc; if (!g.map || !e || e.phase !== 'free' || e.defeat || g.halt || partyOver(g) || !party(g).length || quietRounds(g) < quietNeed(g)) { mem.since = 0; return false; }
  if (e.queue.length || (e.burst || []).length || (g.rest && g.rest.rows.some(r => r.st === 'ask')) || (g.vote && g.vote.open) || (g.bodies || []).some(b => b.ask) || (g.feats || []).some(f => f.ask) || (g.exams || []).length || (g.dreq || []).length || undoPending() || hunting(now) || sagaHolds(t, g)) { mem.since = 0; return false; }
  if (!mem.since) mem.since = now;
  return now - mem.since > (settled(g) && !g.award ? SETTLE_MS : STUCK_MS);
}
/** MD-53: the party fled. Straight on through the way out, without a rest: by itself in Full auto once it has been read, else on a tap. */
const READ_MS = 4500; let through = false;
export const goThrough = t => { through = true; t.emit('state'); };
function fled(t, g, now, rngFor, solo) {
  if (!mem.since) mem.since = now;
  if (g.halt || undoPending()) return;
  if (!through) { if (solo && askDeus(t, g)) return; if (!(solo && unasked(t, g)) || now - mem.since < (g.award ? STUCK_MS : READ_MS * waitK(g))) return; }
  if (motionMode() !== 'off') { if (!mem.veil) { mem.veil = now; closeVeil(g.flight.quiet ? 'The party slips away' : 'The party runs for it'); return; } if (veiled() && now - mem.veil < FADE_MS) return; }
  const { at } = g.flight; through = false; if (at && at.dir) markEdge(t, at, at.dir); left = (g.map && g.map.label) || ''; rested = g.flight.quiet ? 'Nobody noticed' : 'No time to rest'; setGoing(t, ''); mem = fresh(mem.room); underVeil();
  if (beginNext(t, t.view().game, rngFor, (at && OPPOSITE[at.dir]) || null, false) === false) openVeil(); else setRan(t, hereNow(t, t.view().game));
}
/** MD-239: somebody has fallen through the floor. Straight down after them, without a rest and without a question; then up again, if nobody has said where to. */
const LOOK_MS = 2500; let hole = 0;
function plunge(t, g, now, rngFor) {
  const { k, n } = g.enc.fell; if (!hole) hole = now; if (g.halt || undoPending() || g.enc.phase !== 'free' || g.enc.defeat || partyOver(g) || (g.tpl || []).length || g.award && now - hole < XP_MS || now - hole < LOOK_MS * waitK(g)) return;
  const by = fallTo(t, n); if (!by) { hole = 0; t.submit('g/trap', { act: 'pulled', key: k }); return; }   // nothing there after all
  if (motionMode() !== 'off') { if (!mem.veil) { mem.veil = now; closeVeil('Down, and after them'); return; } if (veiled() && now - mem.veil < FADE_MS) return; }
  hole = 0; left = (g.map && g.map.label) || ''; rested = 'A long way down'; setGoing(t, ''); mem = fresh(mem.room); underVeil(); if (party(g).filter(x => x !== k && !isOut(g, x)).length) t.submit('g/trap', { act: 'after', key: k });
  if (beginNext(t, t.view().game, rngFor, null, false, { by }) === false) { openVeil(); t.submit('g/trap', { act: 'pulled', key: k }); } else climb = `${loadWorld(t).here}`;
}
let climb = '';
/** Down there they make for the surface, unless the party has its orders or somebody plays a hero by hand. */
function crawl(t, g) {
  if (!climb || !g.map || !g.enc || g.enc.phase !== 'free' || !party(g).length) return; const at = loadWorld(t).here === climb && depthNow(t); climb = '';
  if (at && !at.top && unasked(t, g) && !(g.orders && (g.orders.head || g.orders.go || g.orders.place))) t.submit('g/order', { k: 'head', to: 'up' });
}
/* MD-115 (owner, 2026-12-26): "If the party escapes to a quiet room they may take a rest there. On flee." The place they ran to is kept until they have rested, fought or gone on. */
const RAN = t => 'md.table.ran.' + String((t.meta && t.meta.roomId) || 'x'), hereNow = (t, g) => `${loadWorld(t).here || ''}|${g.combats | 0}`;
const ranTo = t => { try { return localStorage.getItem(RAN(t)) || ''; } catch { return ''; } }, setRan = (t, v) => { try { v ? localStorage.setItem(RAN(t), v) : localStorage.removeItem(RAN(t)); } catch {} };
/** Quiet: they have looked about for a round, no foe is in sight, and none is hidden here (which only this device knows: then nothing is said and they go on looking about). */
export const quietHere = (g, hidden) => !!g.enc && g.enc.phase === 'free' && !g.enc.defeat && !g.halt && !hidden && quietRounds(g) >= 1 && !(g.enc.queue || []).length && !Object.keys(g.pos || {}).some(k => k[0] === 'm' && !isOut(g, k));
function restHere(t, g) {
  const at = ranTo(t); if (!at || !g.map || !g.enc) return; if (at !== hereNow(t, g)) { setRan(t, ''); return; }
  if (g.rest || manual(t) || waits(t) || readers(t).size || undoPending() || !quietHere(g, hiddenLeft(t))) return;
  const r = restFor(g, host()); setRan(t, ''); t.submit('g/elog', { text: `It is quiet here. ${r.why || `The party takes ${rulesetOfTable(g).rest.WORDS.short[1]}.`}` }); t.submit('g/rest', { kind: r.kind });
}
/** Which side to leave by, when nobody said: any of the sides worth it that can be walked to, by chance. The nearest one was nearly always straight ahead, and the world grew in a line (owner, 2026-12-24). */
export function pickSide(want, open, rng = Math.random) { const l = (want || []).filter(d => open.includes(d)); return l.length ? [l[Math.floor(rng() * l.length)]] : want; }
function walk(t, g, now, rngFor, to = '') {
  if (!mem.plan) {
    const head = !to && g.orders && g.orders.head, open = openWays(t, g).map(w => w.dir); noteShut(t, open);
    { const aim = heardAim(t, g); if (aim) noteRoad(t, aim.id); } const road = to === ROAD; if (road) to = '';   // MD-300
    const goal = road || to || head || lairNow(t, g).length ? null : errand(t), keys = party(g).filter(k => !(g.dying && g.dying[k]) && !isOut(g, k)), l = loadLocal(t) || {}, wish = to || road ? null : wantedTrip(t, goal), want = to ? [to] : wish && wish.sides, side = to ? want : pickSide(want, open), exit = keys.length ? wayOut(g.map, g.pos[keys[0]], usable(g, l.entries), !!(g.map.mood && g.map.mood.out), side) : null;
    let dir = exit && wayDir(g.map, (l.entries || []).find(e => e.x === exit.x && e.y === exit.y) || exit); const far = road || !to && !!dir && ((want && !want.length) || roundAgain(t, dir)); if (far) dir = null;   // MD-156: nothing new can be reached from any place they know, or they have come through here again and again: a journey, anywhere. They went to and fro between two rooms for ever
    mem.plan = { exit, dir, spots: exit ? startSpots(g.map, keys, [exit.x, exit.y]) : [], arrive: dir ? OPPOSITE[dir] : null, hops: null }; mem.at = now; mem.tries = {};
    { const o = to && g.orders && g.orders.place, hops = o ? !o.walk && (wayTo(t, o.id) || {}).hops : !to && wish && wish.hops; if (dir && isTrip(g, hops) && hops[0] === dir) mem.plan.hops = hops; }   // MD-270
    const shop = goal && goal.path[0] === dir ? goal : null; if (shop && (shop.path.length === 1 || mem.plan.hops)) shopTrip(t, shop.id);   // MD-108
    t.submit('g/elog', { text: `${g.orders && (g.orders.go || g.orders.place) ? '' : 'Nothing new here. '}${far && !road && !(wish && wish.name) ? 'They have been everywhere around here. ' : ''}The party moves on${far ? ', on a long road' : dir ? ', ' + (dir.length > 1 ? DIR_WORDS[dir] : 'to the ' + DIR_WORDS[dir]) : ''}${(to || road) && g.orders && g.orders.place ? `, making for ${g.orders.place.name}` : ''}${!shop && wish && wish.name ? `, making for ${wish.name.split(',')[0].replace(/^(?!a |an |the )/i, 'the ').replace(/^the (.)/, (_, c) => 'the ' + c.toLowerCase())}` : ''}${head ? head === 'up' ? ', making for the surface' : ', looking for a way down' : ''}${shop ? `, back for ${shop.what}: ${shop.who}` : ''}.`.slice(0, 160) });
  }
  if (g.enc.queue.length) return;
  if (now - mem.at < WALK_MS) {
    const next = mem.plan.spots.filter(s => (mem.tries[s.key] || 0) < 3).map(s => ({ key: s.key, path: stretch(g, s.key, s), spot: s })).filter(x => { const p = g.pos[x.key]; return p && !(p.x === x.spot.x && p.y === x.spot.y); });
    const ready = next.filter(x => x.path.length); if (ready.length) { for (const x of ready) t.submit('g/queue', { key: x.key, path: x.path }); mem.tries = {}; return; }
    if (next.length) { if (now - mem.sent < 700) return; mem.sent = now; for (const x of next) mem.tries[x.key] = (mem.tries[x.key] || 0) + 1; return; }   // somebody stands in the way: another moment
  }
  if (motionMode() !== 'off') {   // what is drawn catches up first: everybody walks out, then the curtain, then the next place (it used to cut in while they were still on their way)
    if (busyMs(t) > 0) return;
    if (!mem.veil) { mem.veil = now; closeVeil(mem.plan.hops ? 'The party takes the way it knows' : 'The party moves on'); return; }
    if (veiled() && now - mem.veil < FADE_MS) return;
  }
  const { arrive, exit, dir, hops } = mem.plan; if (exit && dir) markEdge(t, exit, dir); left = (g.map && g.map.label) || ''; setGoing(t, ''); mem = fresh(mem.room); underVeil();
  const far = hops && takeTrip(t, hops); if (far) { const now = loadWorld(t).nodes[far.end], name = now.name.split(',')[0].toLowerCase(), text = far.met || far.held ? `They are held up on the way, here: ${name}.` : `They pass ${far.past} places they know.`; t.submit('g/elog', { text }); }
  if (beginNext(t, t.view().game, rngFor, far ? OPPOSITE[far.dir] : arrive, true, far) === false) openVeil(); const r = t.view().game.rest; rested = r ? `After ${rulesetOfTable(t.view().game).rest.WORDS[r.kind][1]}` : '';
}
/** The XP of the last fight is given first (tickAward does it once they are told to leave); where it cannot be worked out, the party does not wait for it for long. */
let xp = { id: '', at: 0 };
function holdsXp(g, now) { if (!g.award) return false; if (xp.id !== g.award.id) xp = { id: g.award.id, at: now }; return now - xp.at < XP_MS; }
/** Every tick on the device that runs the table. `solo`: a Just me table. */
export function tickOnward(t, g, solo, rngFor = null, now = Date.now()) {
  const room = String((t.meta && t.meta.roomId) || 'x'); if (mem.room !== room) mem = fresh(room);
  tickVeil(g, left, rested, waitK(g));
  if (gotAway(g)) return fled(t, g, now, rngFor, solo);
  if (g.enc && g.enc.fell) return plunge(t, g, now, rngFor);
  hole = 0; through = false; crawl(t, g); restHere(t, g); if (!solo) return;
  let go = g.orders && g.orders.go;   // MD-59: told to look about somewhere, or to leave this way
  const aim = !go && g.orders && g.orders.place;   // MD-269: to a place on the world map: a step at a time, each by the next way there
  if (aim && g.map && g.enc && g.enc.phase === 'free' && !g.enc.defeat) {
    const r = wayTo(t, aim.id), dir = r && r.path[0]; if (r && !dir) { t.submit('g/order', { k: 'came' }); return; }
    const w = loadWorld(t), heard = heardAim(t, g, w), look = !!heard && newHere(t) && (w.nodes[w.here] || { taken: [] }).taken.includes(dir) && !going(t);   // MD-300: not back out of a new place before they have looked for a way on
    if (heard && (going(t) ? going(t).startsWith(`to:${ROAD}|`) : roadLost(t, heard.id))) { if (going(t) || done(t, g, now)) go = { k: 'way', dir: ROAD }; }
    else if (look && !done(t, g, now)) { /* they look about first */ }
    else if (dir && (going(t).startsWith(`to:${dir}|`) || openWays(t, g).some(w => w.dir === dir))) go = { k: 'way', dir }; else if (heard) { if (done(t, g, now)) go = { k: 'way', dir: ROAD }; } else if (!dir || done(t, g, now)) { t.submit('g/order', { k: 'came', lost: true }); return; }   // shut in: they look about first
  }
  if (go && go.k === 'pin') { if (going(t)) { setGoing(t, ''); if (mem.veil) openVeil(); } mem = fresh(room); return; }
  if (go && !going(t).startsWith(`to:${go.dir}|`) && !holdsXp(g, now) && !waits(t) && !Object.values(g.dying || {}).some(d => d.st === 'dying')) { if (askDeus(t, g)) return; mem = fresh(room); mem.ordered = true; setGoing(t, `to:${go.dir}|${placeKey(g)}`); }
  const head = g.orders && g.orders.head; if (head) { const at = depthNow(t); if (at && (head === 'up' ? at.top : at.end)) { t.submit('g/order', { k: 'there' }); return; } }   // MD-138
  const key = placeKey(g), told = toldOnward(); if (told) setGoing(t, told); const on = told || going(t);
  if (on) {
    if (mem.ordered && !go) { const shut = mem.veil; setGoing(t, ''); mem = fresh(room); if (shut) openVeil(); for (const q of (g.enc && g.enc.queue) || []) if (q.key[0] === 'c') t.submit('g/unqueue', { id: q.id }); return; }   // MD-269: the order was taken back on the way out: the party stays
    if (on.startsWith(AUTO) && !unasked(t, g)) { const shut = mem.veil; setGoing(t, ''); mem = fresh(room); if (shut) openVeil(); for (const q of (g.enc && g.enc.queue) || []) if (q.key[0] === 'c') t.submit('g/unqueue', { id: q.id }); return; }   // taken over on the way out: the party stays
    if (g.halt || waits(t) || readers(t).size || undoPending()) return;   // MD-224: nobody is left behind reading
    const to = (on.match(TO) || [])[1] || ''; if ((on.startsWith(AUTO) ? on.slice(AUTO.length) : on.replace(TO, '')) !== key || !g.enc || g.enc.phase !== 'free' || g.enc.defeat) { const shut = mem.veil; setGoing(t, ''); mem = fresh(room); if (shut) openVeil(); return; }   // something new on the way out: that comes first
    return walk(t, g, now, rngFor, to);
  }
  if (!done(t, g, now) || waits(t) || readers(t).size) return;
  if (askDeus(t, g)) return;   // MD-51
  if (head) return setGoing(t, (unasked(t, g) ? AUTO : '') + key);   // where to has been said: no question
  if (decides(t)) return askOnward(t, key, party(g)[0], openWays(t, g));
  if (unasked(t, g)) setGoing(t, AUTO + key);
}
