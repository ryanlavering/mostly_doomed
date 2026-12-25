/* MD-18: when the DM drops out (docs/design/dm-drops-out.md). Pure: who may stand in, what g/dm does, and what the DM's own record learns when they take the table back.
   The reducer cannot know who is online: it checks only the right; the button (standinpane.js) is what waits for "offline". g.standin = null | {id: which time, for: the DM who was away, moved: the party went to another map}. */
import { tell } from './events.js';
import { rebuildTracker } from './project.js';
import { decode, encode } from '../map/grid.js';

/** Who may stand in: the host; when the DM is the host, the member who has been here longest of the others. */
export const standInOf = (dm, host, order) => host !== dm ? host : (order || []).find(u => u !== dm) || null;
const who = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 24);
/** g/dm: {to} the DM hands the role on; {to: self, standin: true} the one who may stands in; {to: self, back: true} the DM who was away takes it back; {leave: true} they leave it where it is. */
export function reduceDm(g, op, ctx, dm) {
  const d = op.d && typeof op.d === 'object' ? op.d : {}, a = op.a, s = g.standin;
  if (d.standin === true) {
    if (d.to !== a || a === dm || (s && s.for === a) || a !== standInOf(dm, ctx.host, ctx.order) || !ctx.isActive(a)) return g;
    return tell({...g, dm: a, standin: {id: a + ':' + op.s, for: s ? s.for : dm, ...(s && s.moved ? {moved: true} : {})}}, `${who(d.who) || 'Another player'} runs the table while the DM is away.`);
  }
  if (d.back === true) return s && s.for === a && d.to === a ? tell({...g, dm: a, standin: null}, 'The DM is back.') : g;
  if (d.leave === true) return s && s.for === a ? {...g, standin: null} : g;
  return a === dm && ctx.isActive(d.to) ? {...g, dm: d.to, ...(s && d.to === s.for ? {standin: null} : {})} : g;
}
/** While somebody stands in: has the party left the map the DM knows? */
export function noteMoved(n, g, op) {
  if (!n.standin || n.standin.moved || n === g) return n;
  const other = op.k === 'g/leave' || (op.k === 'g/map' && g.map && n.map && (n.map.w !== g.map.w || n.map.h !== g.map.h || n.map.label !== g.map.label));
  return other ? {...n, standin: {...n.standin, moved: true}} : n;
}
/** The same map as when the DM left: their record (hidden things and all) counts again, with what has been opened since as open. `rec`: the stored record; `map`: the public one. */
export function openedSince(rec, map) {
  const m = rec && decode(rec.enc); if (!m || !map || m.w !== map.w || m.h !== map.h) return null;
  const secret = new Set(rec.secret || []), hidden = new Set(rec.unrevealed || []), cells = m.cells.slice();
  for (let i = 0; i < cells.length; i++) { const k = map.cells[i], at = `${i % m.w},${(i / m.w) | 0}`; if (k === 'u' || secret.has(at)) continue; cells[i] = k; hidden.delete(at); }   // a secret door is published as wall: the DM's own knows better
  return {...rec, enc: encode({w: m.w, h: m.h, cells}), unrevealed: [...hidden], losSeen: []};
}
/** The DM's own tracker, brought up to where the table is: whose turn, who fell, HP that the table shows, and newcomers. HP the players never saw stays the DM's. */
export function trackerSince(init, proj) {
  const mine = (init && init.rows) || [], shown = (proj && proj.rows) || [];
  if (!shown.length) return {rows: mine, round: (init && init.round) || 1, turn: (init && init.turn) || 0};
  const rows = mine.map(r => { const p = shown.find(x => x.name === r.name); return !p ? r : {...r, ...(p.hp && r.hp ? {hp: {...r.hp, cur: p.hp.cur}} : {}), ...(p.dead || p.band === 'defeated' ? {dead: true} : {})}; });
  rows.push(...rebuildTracker({rows: shown.filter(p => !mine.some(r => r.name === p.name))}).rows);
  const up = (shown.find(p => p.active) || {}).name, turn = rows.findIndex(r => r.name === up);
  return {rows, round: proj.round || 1, turn: Math.max(0, turn)};
}
