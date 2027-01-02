/* MD-302 (owner, 2027-01-02): "we could use locked doors (and perhaps secret locked doors) to provide 'shortcut' paths directly to story point destinations … The locked door would lead to the nearest unreached story destination, with a max radius based on its level."
   A passage is a small room behind a locked door, cut into the rock or closed off, with a way out of its own: `dir` 'short' and `to`, the id of the place it leads to, wherever that lies. Both are in the DM's own record; players learn of the way when they see its square, and where it leads when they have gone it. Pure. */
import { decode, encode } from './grid.js';
import { random, hash } from './gen.js';
import { carve, pocketOf, shutOff, wallOff } from './vault.js';
import { cleanEntries, wayDir, MAX_ENTRIES } from './entries.js';
import { REACH, LOCK_DCS, steps } from '../table/keys.js';

export const SHORT = 'short', SHORT_NAME = 'Passage', SECRET = .25;
/** The lowest level of lock whose reach is `n` places; 0: none reaches that far. */
export const levelFor = n => 1 + REACH.findIndex(r => r >= n);
/** The nearest of `goals` ([{id, at}]) from `at` that a lock of level `most` or less leads to: {id, lv}, or null. One next door needs no passage. */
export function aimFrom(at, goals, most) {
  const l = goals.map(n => ({ id: n.id, n: steps(at, n.at) })).filter(x => x.n > 1).sort((a, b) => a.n - b.n)[0], lv = l ? levelFor(l.n) : 0; return lv && lv <= most ? { id: l.id, lv } : null;
}
/** The record `rec` of a new map with a passage to the place `aim`, or as it was where there is no rock for it. The same map always gets the same. */
export function withPassage(rec, aim) {
  const m0 = decode(rec.enc), entries = cleanEntries(rec.entries); if (!m0 || !entries.length || entries.length >= MAX_ENTRIES || entries.some(e => wayDir(m0, e) === SHORT)) return rec;
  const R = random(hash('passage|' + rec.enc)), had = rec.secret || [], m = { ...m0, entries, secret: had }, rooms = x => had.map(d => JSON.stringify(pocketOf(x, d))).join('|');
  let c, door, floor; for (const dig of [carve, shutOff, wallOff]) {   // rock first, else a small room with one door, else a corner walled off: none that touches a secret room
    c = dig(m, R); door = c && c.secret.find(d => !had.includes(d)); if (!door) continue; c = { ...c, entries, secret: [...had, door] }; floor = pocketOf(c, door); if (floor.length && rooms(c) === rooms(m)) break; door = '';
  }
  if (!door) return rec; const [x, y] = door.split(',').map(Number);
  const cells = [...c.cells]; cells[y * m0.w + x] = 'L'; const end = floor[0];   // the farthest from the door
  return { ...rec, enc: encode({ w: m0.w, h: m0.h, cells }), secret: R() < SECRET ? [...had, door] : had, lockDcs: { ...(rec.lockDcs || {}), [door]: LOCK_DCS[aim.lv - 1] }, entries: [...entries, { x: end.x, y: end.y, name: SHORT_NAME, dir: SHORT, to: aim.id }] };
}
/** The hidden door of a passage on this map, 'x,y', or ''. */
export const hiddenPassage = m => (m.secret || []).find(d => { const at = pocketOf(m, d); return cleanEntries(m.entries).some(e => e.dir === SHORT && at.some(c => c.x === e.x && c.y === e.y)); }) || '';
