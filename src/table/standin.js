/* MD-18: when the DM drops out (docs/design/dm-drops-out.md). Pure: who may stand in, what g/dm does, and what the DM's own record learns when they take the table back.
   The reducer cannot know who is online: it checks only the right; the button (standinpane.js) is what waits for "offline". g.standin = null | {id: which time, for: the DM who was away, moved: the party went to another map}. */
import { tell } from './events.js';
import { rebuildTracker, bandOf } from './project.js';
import { decode, encode } from '../map/grid.js';

/** Who may stand in: the host; when the DM is the host, the member who has been here longest of the others. */
export const standInOf = (dm, host, order) => host !== dm ? host : (order || []).find(u => u !== dm) || null;
const who = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 24);
/** g/dm: {to} the DM hands the role on; {to: self, standin: true} the one who may stands in; {to: self, back: true} the DM who was away takes it back; {leave: true} they leave it where it is. */
export function reduceDm(g, op, ctx, dm) {
  const d = op.d && typeof op.d === 'object' ? op.d : {}, a = op.a, s = g.standin;
  if (d.standin === true) {
    if (g.own || d.to !== a || a === dm || (s && s.for === a) || a !== standInOf(dm, ctx.host, ctx.order) || !ctx.isActive(a)) return g;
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
/* MD-66: the table never knew a monster's numbers, so a stand-in's device makes its own: the rule book by the name, and the health everybody sees. */
const baseOf = n => String(n).replace(/\s+\d+$/, '').toLowerCase();
const monster = r => !!r && r.kind !== 'pc' && !r.cid;
/** A monster this device does not know (somebody's own, or renamed): enough to finish the fight with. */
export const UNKNOWN = {hp: 20, ac: 12};
/** The top of each health band (project.js): "half when bloodied". The top, so that the DM's own number, less the damage done since, is never above what the table then shows. */
export const guessCur = (band, max) => band === 'defeated' ? 0 : band === 'bloodied' ? Math.max(1, Math.floor(max / 2)) : band === 'critical' ? Math.max(1, Math.floor(max / 4)) : max;
/** The rebuilt rows of monsters, with AC and HP. `pool`: this device's monster records. HP the table showed exactly stays. */
export function fillRows(rows, proj, pool) {
  return (rows || []).map(r => {
    if (!monster(r)) return r;
    const rec = (pool || []).find(m => String(m.name).toLowerCase() === baseOf(r.name)) || UNKNOWN, max = (r.hp && r.hp.max) || rec.hp || UNKNOWN.hp;
    const band = r.dead ? 'defeated' : (((proj && proj.rows) || []).find(p => p.name === r.name) || {}).band || 'healthy', conds = (r.conds || []).filter(c => c[0] !== '≈');
    const {conds: _c, ...o} = r;
    return {...o, ...(conds.length ? {conds} : {}), ac: rec.ac ?? UNKNOWN.ac, hp: r.hp || {max, cur: guessCur(band, max)}};
  });
}
/** What a stand-in saw happen to the monsters, kept on its device: {name: {from: HP at the start, cur, max, ac, fell, new: came on this watch}}. */
export const startWatch = rows => Object.fromEntries((rows || []).filter(r => monster(r) && r.hp).map(r => [r.name, {from: r.hp.cur, cur: r.hp.cur, max: r.hp.max, ac: r.ac, fell: !!r.dead}]));
/** The watch brought up to the tracker as it is. A row that has left it, with no token on the board, fell or fled; who fell stays so (the name may be used again). */
export function noteWatch(watch, rows, g) {
  const out = {...watch}, here = new Set(), down = (g.enc && g.enc.down) || {}, on = n => !!(g.pos || {})['m:' + n];
  for (const r of rows || []) { if (!monster(r) || !r.hp) continue; here.add(r.name); const w = out[r.name]; if (w && w.fell) continue; out[r.name] = {...(w || {new: true}), cur: r.hp.cur, max: r.hp.max, ac: r.ac, fell: !!r.dead || (!on(r.name) && !!down['m:' + r.name])}; }
  for (const [n, w] of Object.entries(out)) if (!w.fell && !here.has(n) && !on(n)) out[n] = {...w, fell: true};
  return out;
}
/** What goes home with 'standback' (to the DM alone, and only numbers this device made itself): the damage done (less than 0: healed), who fell, and newcomers. */
export const reportOf = watch => Object.fromEntries(Object.entries(watch || {}).flatMap(([n, w]) => w.new ? [[n, {new: true, hp: {cur: w.cur, max: w.max}, ac: w.ac, fell: !!w.fell}]] : w.fell || w.from !== w.cur ? [[n, {d: w.from - w.cur, fell: !!w.fell}]] : []));
/** The DM's own tracker, brought up to where the table is: whose turn, who fell, HP that the table shows, and newcomers. HP the players never saw stays the DM's;
    where the table's health band is no longer theirs, a guess from the band holds until the stand-in's report is in. `at`: {name: {own, set, band}}, what that report is applied to. */
export function trackerSince(init, proj, pool) {
  const mine = (init && init.rows) || [], shown = (proj && proj.rows) || [];
  if (!shown.length) return {rows: mine, round: (init && init.round) || 1, turn: (init && init.turn) || 0, at: {}};
  const at = {};
  const rows = mine.map(r => {
    const p = shown.find(x => x.name === r.name); if (!p) return r;
    const dead = p.dead || p.band === 'defeated'; let hp = r.hp;
    if (hp && p.hp) hp = {...hp, cur: p.hp.cur};
    else if (hp && monster(r)) { const band = p.band || 'healthy', set = dead ? 0 : bandOf(hp, r.dead) === band ? hp.cur : guessCur(band, hp.max); at[r.name] = {own: hp.cur, set, band}; hp = {...hp, cur: set}; }
    return {...r, ...(hp ? {hp} : {}), ...(dead ? {dead: true} : {})};
  });
  const fresh = fillRows(rebuildTracker({rows: shown.filter(p => !mine.some(r => r.name === p.name))}).rows, proj, pool);
  for (const r of fresh) if (monster(r) && !shown.find(p => p.name === r.name).hp) at[r.name] = {own: null, set: r.hp.cur, band: shown.find(p => p.name === r.name).band};
  rows.push(...fresh);
  const up = (shown.find(p => p.active) || {}).name, turn = rows.findIndex(r => r.name === up);
  return {rows, round: proj.round || 1, turn: Math.max(0, turn), at};
}
/** The stand-in's report applied, once, to the DM's tracker: their own number, less the damage done since (and less what they have done themself since coming back).
    `down`: names the numbers now say are dead though they may still stand; `gone`: names that fell or fled and have left the table. */
export function homeRows(rows, report, at, g) {
  const down = [], gone = [], num = v => Number.isFinite(+v) ? Math.trunc(+v) : 0;
  const out = (rows || []).map(r => {
    const w = monster(r) && report && Object.hasOwn(report, r.name) ? report[r.name] : null, a = at && Object.hasOwn(at, r.name) ? at[r.name] : null;
    if (!w || (w.new && !(a && a.own === null))) return r;
    if (w.fell) {
      if (a && a.band !== 'defeated' && (g.pos || {})['m:' + r.name]) return r;   // somebody new under a fallen one's name
      (a ? down : gone).push(r.name); return {...r, dead: true, ...(r.hp ? {hp: {...r.hp, cur: 0}} : {})};
    }
    if (!r.hp) return r;
    const max = w.new ? Math.max(1, num(w.hp && w.hp.max)) : r.hp.max, since = a ? a.set - r.hp.cur : 0;
    const own = w.new ? num(w.hp && w.hp.cur) : Math.min((a ? a.own : r.hp.cur) - num(w.d), a ? guessCur(a.band, max) : max);   // never above what the table showed: an earlier stand-in's damage counts too
    const cur = Math.max(0, Math.min(max, own - since)), {dead: _d, ...o} = r;
    if (!cur) down.push(r.name);
    return {...o, ...(w.new && w.ac != null ? {ac: num(w.ac)} : {}), hp: {max, cur}, ...(cur ? {} : {dead: true})};
  });
  return {rows: out, down, gone};
}
