/* MD-238: what the DM's device does about the traps of a place (map/traps.js has what they are, and where they are is in its record alone).
   g/trap {act: 'found' | 'sprung' | 'after' | 'pulled' | 'taken' | 'clear', kind, key, came?}: said to the table. Sprung, monsters come: not out of the blue, but from as far off as the party can see.
   A pit (MD-239) holds while they fight: nobody is to fight on two floors at once. Else it asks for a Dexterity save like a spell does (g/tpl with `pit`); who fails has g.enc.fell = {k, n} (spells.js), and onward.js takes everybody down there. 'after': the others follow; 'pulled': it was no way down after all.
   A snare (MD-240) closes on somebody who is alone: the same save, who fails has g.enc.snared = their key, and 'taken' takes them off the board (taken.js). 'clear': a new game. */
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { isOut } from './encounter.js';
import { clear, distOf } from './range.js';
import { blindHere } from './lamps.js';
import { waits } from './decide.js';
import { fallTo } from './journey.js';
import { areaFor } from './burst.js';
import { castTemplate } from './castrun.js';
import { nextName, namesInUse, rowOf } from '../map/newmon.js';
import { trapsOf, trapGone, tellFeats, chestSpot, standUp } from '../map/mappane.js';
import { stands, findPath } from '../map/path.js';
import { seen } from '../map/grid.js';
import { mayTake, take, takenOf } from './taken.js';
import { TRAPS, NEAR, WARNS, BLIND, ALONE, stepsOn, asFeat } from '../map/traps.js';

export const trapsOn = g => houseRule(g, 'traps') !== 'off', pitsOn = g => houseRule(g, 'traps') === 'on', snaresOn = g => pitsOn(g) && houseRule(g, 'snare') === 'on' && !takenOf(g).length && Object.values(g.cards || {}).filter(c => !c.away && c.seat).length > 1;
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function reduceTraps(g, { k, d, a }, h) {
  switch (k) {
    case 'g/trap': {
      const key = typeof d.key === 'string' && g.pos[d.key] ? d.key : ''; if (a === h.dm && d.act === 'clear') { const { taken: _t, ...rest } = g; return g.taken ? rest : g; } if (a !== h.dm || !key) return g;
      if (d.act === 'taken') { if (!g.enc || g.enc.snared !== key) return g; const o = mayTake(g, key) ? take(tell(g, null, { k: 'talk', a: key, w: 'is gone. Somebody is dragging a sack away, somewhere ahead' }), key) : g; if (o !== g) return o; const { snared: _s, ...enc } = g.enc; return tell({ ...g, enc }, null, { k: 'talk', a: key, w: 'is cut loose again' }); }
      if (d.act === 'after') return g.enc && g.enc.fell ? tell(g, null, { k: 'talk', a: key, w: 'is down there. The others climb after' }) : g;
      if (d.act === 'pulled') { if (!g.enc || !g.enc.fell) return g; const { fell: _f, ...enc } = g.enc; return tell({ ...g, enc }, null, { k: 'talk', a: key, w: 'is pulled out again' }); }
      if (!Object.hasOwn(TRAPS, d.kind)) return g; const { name, falls, takes } = TRAPS[d.kind]; if (takes && d.act === 'sprung') return tell(g, null, { k: 'talk', a: key, w: 'is alone when a snare closes, and a sack comes down' });
      if (falls && d.act === 'sprung') return tell(g, null, { k: 'talk', a: key, w: `steps on ${name}, and the ground gives way` });
      if (d.act === 'found') return tell(g, null, { k: 'sight', a: key, w: `spots ${name}. Everybody steps around it` });
      return d.act === 'sprung' ? tell(g, null, { k: 'talk', a: key, w: `walks into ${name}, and a bell rings. ${d.came === true ? 'Somebody has heard it' : 'Nobody comes'}` }) : g;
    }
    default: return undefined;
  }
}

/** What `key` notices without looking for it; a roll in the book's sense it is not. */
const eyes = (g, key) => { const c = Object.values(g.cards || {}).find(x => x.card && 'c:' + x.card.cid === key), pp = Number(((c || {}).card || {}).pp); return (Number.isFinite(pp) ? pp : 10) - (blindHere(g, key) ? BLIND : 0); };
const was = { at: '', done: new Set() }, tagOf = w => `${w.n}|${w.key}`;   // the walks looked at already
/** Every tick on the DM's device. True when something was done. */
export function tickTraps(t, g, pd, rng = Math.random) {
  const at = ((t.meta && t.meta.roomId) || 'x') + '|' + ((g.map || {}).label || ''), walks = (g.walks || []).filter(w => w.key[0] === 'c'); if (was.at !== at) { was.at = at; was.done = new Set(walks.map(tagOf)); }
  if (g.enc && g.enc.snared && !g.halt && !(g.tpl || []).length) return !!t.submit('g/trap', { act: 'taken', key: g.enc.snared });
  const all = trapsOf(t); if (!all.length || !g.map || !g.enc || g.halt || !trapsOn(g) || !['free', 'combat'].includes(g.enc.phase) || g.enc.defeat || waits(t)) return false;
  const searched = all.find(q => q.seen && g.pos[q.seen]); if (searched) return known(t, searched, searched.seen);
  const due = walks.filter(w => !was.done.has(tagOf(w))); was.done = new Set(walks.map(tagOf));
  for (const w of due) { const q = g.pos[w.key] && stepsOn(all, w.path); if (!q || (TRAPS[q.kind].falls || TRAPS[q.kind].takes) && g.enc.phase !== 'free') continue; const sees = [w.key, ...Object.keys(g.pos).filter(k => k[0] === 'c' && k !== w.key && !isOut(g, k) && apart(g.pos[k], q) <= WARNS && clear(g.map, g.pos[k], { x: q.x, y: q.y, sz: 1 }, distOf(g)))].find(k => eyes(g, k) >= q.dc); return sees ? known(t, q, sees) : spring(t, g, pd, q, w.key, rng); }   // the walker, or a friend close by who calls out
  for (const q of all) for (const [key, p] of Object.entries(g.pos)) if (key[0] === 'c' && !isOut(g, key) && apart(p, q) <= NEAR && eyes(g, key) >= q.dc && clear(g.map, p, { x: q.x, y: q.y, sz: 1 }, distOf(g))) return known(t, q, key);
  return false;
}
/** From now on it is a thing in the place that everybody sees. */
function known(t, q, key, sprung = false, came = false) {
  if (!t.submit('g/trap', { act: sprung ? 'sprung' : 'found', kind: q.kind, key, ...(came ? { came } : {}) })) return false; const f = asFeat(q, sprung);
  trapGone(t, q.id); tellFeats(t, l => [...l.filter(x => x.id !== f.id), f]); t.submit('g/feats', { list: [f], again: true }); return true;
}
/** Where those who heard it come in: in sight, some way off, with a way to get at whoever rang; by one of the ways in and out if there is one. */
export function comesFrom(g, key, rng = Math.random) {
  const m = g.map, me = g.pos[key], heroes = Object.entries(g.pos).filter(([k]) => k[0] === 'c' && !isOut(g, k)).map(([, p]) => p), list = [], ways = (m.ways || []).filter(w => Number.isInteger(w.x));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const p = { x, y, sz: 1 }, d = Math.min(99, ...heroes.map(o => apart(o, p))); if (d >= 4 && stands(m, x, y, 1) && seen(m, p)) list.push({ x, y, s: Math.min(8, ...ways.map(w => apart(w, p))) + Math.max(0, d - 9) + rng() }); }
  return list.sort((a, b) => a.s - b.s).slice(0, 12).find(c => findPath(m, { x: c.x, y: c.y, sz: 1 }, { x: me.x, y: me.y })) || null;
}
/** MD-240. Not in front of a friend: it lies there until somebody comes by alone. */
function snap(t, g, q, key, rng) {
  if (!snaresOn(g) || !mayTake(g, key) || Object.entries(g.pos).some(([k, p]) => k[0] === 'c' && k !== key && !isOut(g, k) && apart(p, q) <= ALONE)) return false;
  if (!known(t, q, key, true)) return false; castTemplate(t, { ...areaFor(t.view().game.pos[key], { r: 0 }), spell: 'The snare', save: 'dex', dc: q.dc, on: key, snare: true }, rng); return true;
}
/** MD-239. Who can fly does not fall. */
function giveWay(t, g, q, key, rng) {
  const c = Object.values(g.cards || {}).find(x => x.card && 'c:' + x.card.cid === key); if (c && c.card.fly) return known(t, q, key); const by = fallTo(t, q.deep || 1), n = by ? by.drop : 0; if (!known(t, q, key, true)) return false;
  castTemplate(t, { ...areaFor(t.view().game.pos[key], { r: 0 }), spell: 'The fall', save: 'dex', dc: q.dc, on: key, dmg: `${Math.max(1, n)}d6`, type: 'bludgeoning', ...(n ? { pit: n } : {}) }, rng); return true;
}
function spring(t, g, pd, q, key, rng) {
  if (TRAPS[q.kind].takes) return snap(t, g, q, key, rng);
  if (TRAPS[q.kind].falls) return giveWay(t, g, q, key, rng);
  const pool = (pd && pd.monsterPool && pd.monsterPool()) || [], foes = q.foes.map(n => pool.find(m => m.name === n)).filter(Boolean), from = foes.length ? comesFrom(g, key, rng) : null; if (!known(t, q, key, true, !!from)) return false; if (!from) return true;
  const I = pd.bag.init || (pd.bag.init = { round: 1, turn: 0, rows: [] });
  for (const mon of foes) { const now = t.view().game, at = chestSpot(t, now, from); if (!at) break; const name = nextName(mon.name, namesInUse(now, I.rows)); I.rows = [...(I.rows || []), rowOf(mon, name, houseRule(g, 'mhp') === 'roll')]; standUp(t, now, 'm:' + name, at); }
  try { pd.save(); } catch {} return true;
}
