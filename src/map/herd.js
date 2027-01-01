/* MD-253: laying the animals of a place out, and where one goes that somebody came too near to. Who they are: beasts.js. Pure (no DOM). */
import { spotsFor } from './features.js';
import { findPath, stands } from './path.js';
import { BEASTS, HOMES, KEEP, ODDS, YARD } from './beasts.js';
import { fenced } from './farm.js';

const pick = (rng, l) => l[Math.floor(rng() * l.length)], apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The animals of a place, as features for the DM's record: one sort, each with a square of its own, together, away from the way in.
    `kindFor(names)` = the creature of the monster list one of those names stands for, if the party could bear a fight with it, or ''; `calm`: nobody here is to start anything, so none that warns. */
export function herdFor(o) {
  if (o.place !== 'farm' || o.pen !== undefined) return herd(o); const l = herd({ ...o, pen: true }), room = (o.room ?? 20) - l.length; return [...l, ...herd({ ...o, pen: false, homes: YARD, taken: [...(o.taken || []), ...l], room }).map((f, i) => ({ ...f, id: 'b' + (l.length + i + 1) }))];   // MD-277: some in the paddock, some about the yard
}
function herd(o) {
  const { map: m, place, rng = Math.random, taken = [], near = null, stop = false, out = false, room = 20, kindFor = () => '', pen = null, homes = HOMES[place] } = o; if (!homes || !m.entries || !m.entries[0] || room < 1 || rng() >= (place === 'farm' ? 1 : stop ? ODDS.stop : out ? ODDS.out : ODDS.in)) return [];
  const can = homes.filter(id => BEASTS[id].way !== 'warn' || !stop && kindFor(BEASTS[id].kinds)); if (!can.length) return [];
  const beast = pick(rng, can), B = BEASTS[beast], kind = B.kinds ? kindFor(B.kinds) : '', from = near || m.entries[0], spots = spotsFor(m).filter(s => apart(s, from) >= 4 && taken.every(u => apart(u, s) >= 2) && (place !== 'farm' || m.cells[s.y * m.w + s.x] === 'o') && (pen === null || fenced(m, s.x, s.y) === pen)); if (!spots.length) return pen ? herd({ ...o, pen: null }) : [];
  const first = pick(rng, spots), n = Math.min(room, B.n[0] + Math.floor(rng() * (B.n[1] - B.n[0] + 1))), at = [first, ...spots.filter(s => s !== first && apart(s, first) <= 3).sort((a, b) => apart(a, first) - apart(b, first) || a.y - b.y || a.x - b.x)].slice(0, n), start = Math.floor(rng() * B.looks.length);
  return at.map((s, i) => ({ id: 'b' + (i + 1), x: s.x, y: s.y, who: true, beast, ...(kind ? { kind } : {}), name: B.name, text: B.looks[(start + i) % B.looks.length], dc: B.dc, ...(stop && KEEP[beast].cp ? { cp: KEEP[beast].cp } : {}), hides: { text: B.won }, ...(kind ? { foe: { crew: 30, temper: 2 } } : {}) }));
}

/** Where an animal goes that somebody came too near to: {x, y, path} within `most` squares of walking, as far from everybody as it can get; null when it is cornered. Only over what `m` shows: the public map, so that it gives nothing away.
    `people` = who it is afraid of, `others` = whoever else takes up room. */
export function awayFrom(m, f, people, others, most) {
  const gap = p => Math.min(...people.map(q => apart(p, q))), now = gap(f), free = (x, y) => stands(m, x, y, 1) && m.cells[y * m.w + x] !== 'u' && ![...people, ...others].some(o => x >= o.x && x < o.x + (o.sz || 1) && y >= o.y && y < o.y + (o.sz || 1)), to = [];
  for (let y = Math.max(0, f.y - most); y <= Math.min(m.h - 1, f.y + most); y++) for (let x = Math.max(0, f.x - most); x <= Math.min(m.w - 1, f.x + most); x++) if (gap({ x, y }) > now && free(x, y)) to.push({ x, y, d: gap({ x, y }) });
  to.sort((a, b) => b.d - a.d || apart(a, f) - apart(b, f) || a.y - b.y || a.x - b.x);
  for (const c of to.slice(0, 12)) { const p = findPath(m, { x: f.x, y: f.y, sz: 1 }, { x: c.x, y: c.y }, people.map(q => ({ ...q, hostile: true }))); if (p && p.path && p.path.length && p.path.length <= most) return { x: c.x, y: c.y, path: [[f.x, f.y], ...p.path.map(q => [q.x, q.y])] }; }
  return null;
}
