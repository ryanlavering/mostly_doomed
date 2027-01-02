/* MD-238 (owner, 2026-12-31: "Traps: Sprung monsters, pits"): traps, and who walks into them. Pure (no DOM): the caller gives the dice.
   MD-239 ("pits (fall down N levels and crawl back up to surface, etc.)"): one kind has no bell but a hole: who walks into it and fails a Dexterity save falls `deep` floors, and the others climb down after them.
   MD-240: the snare waits for somebody who is alone, and takes them away (table/taken.js).
   Where they are stands only in the DM device's record of the map: `traps` [{id, x, y, kind, dc, foes, deep?, seen?}]. dc = what it takes to notice it, and to jump back from a pit; deep = how many floors a pit goes down, at most; foes = the monsters that hear it; seen = whoever found it by searching.
   A trap somebody has noticed harms nobody any more: everybody steps around it. Found or sprung, it is a feature of the place like any other (features.js). */
import { findPath } from './path.js';
import { kindAt } from './grid.js';
import { distances } from './scene.js';

/** What rings. name, looks: what anybody sees once it is known; done: the same after it went off. */
export const TRAPS = {
  wire: { name: 'a trip wire', looks: 'Ankle high, and very patient. A bell hangs at the other end.', done: 'It hangs loose. The bell is still swinging.' },
  plate: { name: 'a loose flagstone', looks: 'It sits a finger higher than its neighbours. Something under it wants to click.', done: 'It clicked. Somewhere a bell has stopped ringing.' },
  string: { name: 'a string of bells', looks: 'Somebody has hung it where nobody would look, and everybody would walk.', done: 'They are on the floor now, and every one of them has been heard.' },
  pit: { name: 'a covered pit', looks: 'Branches and dust, laid out with great care over nothing at all.', done: 'It lies open. A cold draught comes up out of it.', falls: true },
  boards: { name: 'rotten boards', looks: 'They would hold a cat. They have been waiting for somebody who is not a cat.', done: 'There is a hole where they were, and a long way down.', falls: true },
  snare: { name: 'a snare', looks: 'A loop, a counterweight and a sack. Somebody wanted company.', done: 'It has had its go, and hangs there, open.', takes: true },
};
export const PITS = 1 / 3, SNARES = 1 / 3, INDOORS = ['warehouse', 'upper-floor', 'cellar'];
/** How many floors a party of these levels may fall at most: the fall does 1d6 a floor. */
export const deepFor = levels => { const l = Math.min(20, ...levels); return l >= 5 ? 3 : l >= 2 ? 2 : 1; };
export const HOMES = ['warehouse', 'sewer', 'crypt', 'cave', 'mine', 'ruined-keep', 'cellar', 'upper-floor', 'forest'], ODDS = .4, NEAR = 2, WARNS = 4, BLIND = 5, ALONE = 5;
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** That part of a stored or handed-over record, checked; nothing when there is none. */
export function trapPart(j) {
  const l = (j && Array.isArray(j.traps) ? j.traps : []).slice(0, 6).filter(q => q && typeof q.id === 'string' && /^[\w-]{1,20}$/.test(q.id) && int(q.x, 0, 999) && int(q.y, 0, 999) && Object.hasOwn(TRAPS, q.kind) && int(q.dc, 1, 40));
  return l.length ? { traps: l.map(q => ({ id: q.id, x: q.x, y: q.y, kind: q.kind, dc: q.dc, foes: (Array.isArray(q.foes) ? q.foes : []).filter(n => typeof n === 'string').slice(0, 6).map(n => n.slice(0, 60)), ...(TRAPS[q.kind].falls ? { deep: int(q.deep, 1, 3) ? q.deep : 1 } : {}), ...(typeof q.seen === 'string' ? { seen: q.seen.slice(0, 40) } : {}) })) } : {};
}
/** A trap on the way from `start` to one of the ways out, where the party is likely to walk: [trap], or [] when there is none this time. `taken`: squares with something on them. */
export function trapsFor({ map: m, place, start, taken = [], foes = [], deep = 0, snare = false, rng = Math.random }) {
  if (!HOMES.includes(place) || !(foes.length || deep || snare) || rng() >= ODDS) return []; const outs = (m.entries || []).filter(e => apart(e, start) >= 8); if (!outs.length) return [];
  const to = outs[Math.floor(rng() * outs.length)], p = findPath(m, { x: start.x, y: start.y, sz: 1 }, { x: to.x, y: to.y }); if (!p || !p.path) return [];
  const can = p.path.filter(c => apart(c, start) >= 5 && apart(c, to) >= 2 && kindAt(m, c.x, c.y) === 'o' && !taken.some(o => apart(o, c) < 1)); if (!can.length) return [];
  const wall = (x, y) => kindAt(m, x, y) !== 'o', tight = can.filter(c => (wall(c.x - 1, c.y) && wall(c.x + 1, c.y)) || (wall(c.x, c.y - 1) && wall(c.x, c.y + 1))), from = tight.length ? tight : can;   // MD-290: where nobody walks around it by chance
  const c = from[Math.floor(rng() * from.length)], pit = deep > 0 && (!foes.length || rng() < PITS), sack = !pit && snare && (!foes.length || rng() < SNARES), kinds = pit ? [INDOORS.includes(place) ? 'boards' : 'pit'] : sack ? ['snare'] : Object.keys(TRAPS).filter(k => !TRAPS[k].falls && !TRAPS[k].takes && (place !== 'forest' || k !== 'plate')); return [{ id: 'trap1', x: c.x, y: c.y, kind: kinds[Math.floor(rng() * kinds.length)], dc: 10 + Math.floor(rng() * 6), foes: pit || sack ? [] : foes, ...(pit ? { deep: 1 + Math.floor(rng() * deep) } : {}) }];
}
/** The first trap on a walk ([x, y] squares, the start first, where nobody steps on anything). */
export const stepsOn = (traps, path) => { for (const [x, y] of path.slice(1)) { const q = traps.find(o => o.x === x && o.y === y); if (q) return q; } return null; };
/** What it becomes once it is known: a feature with nothing left to find. */
export const asFeat = (q, sprung) => ({ id: q.id, x: q.x, y: q.y, name: TRAPS[q.kind].name, text: TRAPS[q.kind].looks, told: sprung ? TRAPS[q.kind].done : 'Now that you know of it, you step around it.' });
/** Where somebody lands who comes through the ceiling: open floor well away from every way in and out, that one can walk away from. null when there is none. */
export function landing(m, entries = [], rng = Math.random) {
  const first = entries[0], steps = first && distances(m, first), list = [];
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) if (kindAt(m, x, y) === 'o' && (!steps || steps.has(y * m.w + x))) list.push({ x, y, far: Math.min(6, ...entries.map(e => apart(e, { x, y }))), room: [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => kindAt(m, x + a, y + b))).filter(k => k === 'o').length });
  const best = list.filter(c => c.room >= 6), l = best.length ? best : list, far = Math.max(0, ...l.map(c => c.far)), may = l.filter(c => c.far === far); if (!may.length) return null; const c = may[Math.floor(rng() * may.length)]; return { x: c.x, y: c.y };
}
