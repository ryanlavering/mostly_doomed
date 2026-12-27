/* MD-18: the device side of standing in for a DM who has dropped out (standin.js has the rules).
   Nothing hidden is ever sent ahead: the stand-in starts from what everybody knows (the published map, the tracker as "Rebuild from table" makes it, seats rebuilt from their public cards).
   Kept on the device: md.table.standin.<room>.<me> = {id, for, moved, watch} while this device stands in; md.table.away.<room>.<me> = {from, moved, map, at} after its DM took the table back, until the stand-in's answer is in.
   Monsters (MD-66): the stand-in's device makes its own HP and AC (standin.js fillRows) and notes the damage done on its watch, which goes home with that answer. */
import { standInOf, openedSince, trackerSince, fillRows, startWatch, noteWatch, reportOf, homeRows } from './standin.js';
import { rebuildTracker } from './project.js';
import { visitSeats, visitorGains, takeGains } from './handover.js';
import { importWorld, leavePlace } from './journey.js';
import { exportLocal, importLocal, loadLocal, rawLocal, putRawLocal, clearLocal } from '../map/mappane.js';
import { encode, decode } from '../map/grid.js';
import { landFor } from '../map/world.js';
import { host } from './host.js';

export const AWAY_MS = 60000;
const key = (kind, t) => `md.table.${kind}.${(t.meta && t.meta.roomId) || 'x'}.${t.view().me}`;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
const setInit = init => { const pd = host(); if (!pd || !pd.bag) return; pd.bag.init = init; try { pd.save(); } catch {} try { if (typeof pd.renderLog === 'function') pd.renderLog(); } catch {} };
const awayMs = () => Number.isFinite(window.__pdAwayMs) ? window.__pdAwayMs : AWAY_MS;   // tests set it
const dmOf = v => v.game.dm || v.host;
const mapSig = g => g.map ? encode(g.map) : '';
const mapName = g => g.map ? `${g.map.w}x${g.map.h}:${g.map.label || ''}` : '';   // the same place, however much of it has been opened since
const myInit = () => ((host() || {}).bag || {}).init;
const pool = () => { try { return host().monsterPool(); } catch { return []; } };
const rebuilt = proj => { const i = rebuildTracker(proj); return {...i, rows: fillRows(i.rows, proj, pool())}; };
let gone = {dm: '', since: 0, due: false}, busy = false;

/** What everybody knows becomes this device's record: nothing hidden, no secrets; what is under the fog stays unknown. */
function takePublic(t, g) {
  const w = g.world, here = w && w.places[w.here];
  if (w) importWorld(t, {v: 1, key: w.w, n: Math.max(0, ...Object.keys(w.places).map(id => +id.slice(1))), here: w.here || null, recs: {},
    nodes: Object.fromEntries(Object.entries(w.places).map(([id, p]) => { const m = p.enc ? decode(p.enc) : null; return [id, {...p, land: landFor(p.place, null), taken: p.ways.filter(e => e.taken).map(e => e.dir), w: m ? m.w : 0, h: m ? m.h : 0}]; }))});
  if (!g.map) return clearLocal(t);
  importLocal(t, {enc: mapSig(g), label: g.map.label, bg: g.map.bg || null, mood: g.map.mood, entries: here ? here.ways : [], ...(g.map.sight ? {rules: {'md.table.los': '1'}} : {})});
}
function standIn(t, g) {
  const s = g.standin; if (read(key('standin', t))?.id === s.id) return;
  const init = rebuilt(g.proj);
  write(key('standin', t), {id: s.id, for: s.for, watch: startWatch(init.rows)}); write(key('away', t), null);
  takePublic(t, g); setInit(init);
  busy = true; visitSeats(t, g, host()).catch(e => console.warn('stand-in sheets', e)).finally(() => { busy = false; t.emit('state'); });
}
/** From the DM's poll, after the tracker has been tidied: what this stand-in has seen happen to the monsters. */
export function watchStandIn(t, g) {
  const f = read(key('standin', t)); if (!f || !myInit()) return;
  const watch = noteWatch(f.watch, myInit().rows, g); if (JSON.stringify(watch) !== JSON.stringify(f.watch)) write(key('standin', t), {...f, watch});
}
/** The DM who was away, before the role is theirs again (so their old record is never published over what happened since). True when this device was the one away. */
export function comeHome(t) {
  const g = t.view().game, me = t.view().me, s = g.standin; if (!s || s.for !== me) return false;
  takeGains(t, g, [], host());   // HP as the table shows it, before this device publishes its sheets again
  const l = loadLocal(t), moved = !!s.moved || !g.map || !l || l.w !== g.map.w || l.h !== g.map.h;
  let at = {};
  if (!moved) { putRawLocal(t, JSON.stringify(openedSince(JSON.parse(rawLocal(t)), g.map))); const {at: was, ...init} = trackerSince(myInit(), g.proj, pool()); at = was; setInit(init); }
  else {
    if (l) { const map = {w: l.w, h: l.h, cells: l.cells.map((c, i) => (l.unrevealed || []).includes(`${i % l.w},${(i / l.w) | 0}`) ? 'u' : (l.secret || []).includes(`${i % l.w},${(i / l.w) | 0}`) ? 's' : c)}; leavePlace(t, {...g, map, pos: {}, loot: [], bodies: [], enc: null}); }   // the old place goes to the DM's world as they left it
    takePublic(t, {...g, world: null}); setInit(rebuilt(g.proj));
  }
  write(key('away', t), {from: dmOf(t.view()), moved, map: mapName(g), at}); write(key('standin', t), null);
  return {moved};
}
/** Whisper {t: 'standback'}: what the stand-in's visiting sheets gained, and what happened to the monsters, or their record when the party is on another map. */
export function standBack(t, from, d) {
  const a = read(key('away', t)), v = t.view(); if (!a || a.from !== from || dmOf(v) !== v.me) return;
  write(key('away', t), null);
  takeGains(t, v.game, d.gains, host());
  if (!a.moved && d.watch && a.map === mapName(v.game)) monstersHome(t, v.game, a.at, d.watch);
  if (a.moved && d.map && d.sig === mapSig(v.game)) { try { host().takeMonsters(d.monsters); } catch {} importLocal(t, d.map); if (d.init && Array.isArray(d.init.rows)) setInit(d.init); }
}
function monstersHome(t, g, at, report) {
  const init = myInit(); if (!init || !Array.isArray(init.rows)) return;
  const h = homeRows(init.rows, report, at, g), fight = g.enc && g.enc.phase === 'combat', up = (init.rows[init.turn] || {}).name;
  const rows = fight ? h.rows : h.rows.filter(r => !h.gone.includes(r.name));   // as at the end of a fight: the fallen leave the tracker
  setInit({...init, rows, turn: Math.max(0, rows.findIndex(r => r.name === up))});
  if (fight) for (const n of [...h.down, ...h.gone]) if (g.pos['m:' + n] && !g.enc.down['m:' + n]) t.submit('g/down', {key: 'm:' + n});
}
/** From the poll. 'busy': the stand-in's device is still getting ready, do nothing else yet; 'hold': visiting sheets stay for now. */
export function tickStandIn(t, v, monsters) {
  const g = v.game, me = v.me, dm = dmOf(v), s = g.standin;
  const offline = dm !== me && v.members.some(m => m.uid === dm && !m.online);
  if (!offline) { const was = gone.due; gone = {dm: '', since: 0, due: false}; if (was) t.emit('state'); }
  else { if (gone.dm !== dm) gone = {dm, since: Date.now(), due: false}; if (!gone.due && Date.now() - gone.since >= awayMs()) { gone.due = true; t.emit('state'); } }
  if (s && dm === me && s.for !== me) { standIn(t, g); const f = read(key('standin', t)); if (s.moved && f && !f.moved) write(key('standin', t), {...f, moved: true}); return busy ? 'busy' : ''; }
  if (s && s.for === me) return 'hold';
  const f = read(key('standin', t)); if (!f) return '';
  if (dm === me) { write(key('standin', t), null); return ''; }   // left with this device: it is the DM like any other
  if (dm !== f.for) { write(key('standin', t), null); return ''; }
  watchStandIn(t, g);   // what was done since the last poll
  if (!t.whisper(f.for, {t: 'standback', gains: visitorGains(t, host()), ...(f.moved ? {map: exportLocal(t), sig: mapSig(g), init: myInit(), monsters: monsters()} : {watch: reportOf((read(key('standin', t)) || f).watch)})})) return 'hold';
  write(key('standin', t), null); return '';
}
/** The quiet note and the button for those who are here, and the two answers for the DM who is back. */
export function standInCards({t, view, $}) {
  const g = view.game, me = view.me, dm = dmOf(view), s = g.standin, name = u => (view.members.find(m => m.uid === u) || {}).name || 'Another player';
  if (s && s.for === me) return [$('div', {class: 'card', 'data-pending': '', 'data-qk': 'standback', 'data-standin': 'back'}, $('p', {class: 'qline'}, `${name(dm)} runs the table while you were away.`),
    $('div', {class: 'row'}, $('button', {class: 'primary', onclick: () => { comeHome(t); t.submit('g/dm', {to: me, back: true}); t.emit('state'); }}, 'Take it back'),
      $('button', {onclick: () => { t.submit('g/dm', {leave: true}); t.emit('state'); }}, `Leave it with ${name(dm)}`)))];
  if (!gone.due || gone.dm !== dm || dm === me) return [];
  if (g.own) return [$('div', {class: 'card', 'data-standin': 'table', 'data-qk': 'standin', 'data-status': '', role: 'status'}, $('p', {class: 'qline'}, 'The table is away. The game goes on when it is back.'))];   // MD-129: the game is that device's
  const may = me === standInOf(dm, view.host, view.members.map(m => m.uid)) && !(s && s.for === me);
  return [$('div', {class: 'card', 'data-standin': 'away', 'data-qk': 'standin', 'data-nonstop': '', role: 'status'}, $('p', {class: 'qline'}, 'The DM is away.'),
    may ? $('div', {class: 'row'}, $('button', {onclick: () => { if (t.submit('g/dm', {to: me, standin: true, who: name(me)})) tickStandIn(t, t.view(), () => []); t.emit('state'); }}, 'Run the table until they are back')) : null)];
}
