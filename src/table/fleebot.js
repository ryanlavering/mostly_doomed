/* MD-53: what a bot votes, and how it gets out (flight.js). Pure. */
import { findPath, overlaps } from '../map/path.js';
import { walks } from './flee.js';
import { kindAt } from '../map/grid.js';
import { wayDir } from '../map/entries.js';
import { gap, clear, distOf } from './range.js';
import { loadOf } from './npc.js';
import { voters, fitOnes, atWay } from './flight.js';
import { approach, trim, others, foesOf, afoot } from './bots.js';
import { isMonsterKey, isOut } from './encounter.js';
import { creeping } from './quiet.js';

const PTS = 7;   // one point of nerve, in percent
/** How likely it is to vote for standing, 5 to 95 percent: its own nerve, how many are up on each side as everybody can see, and how hurt it is. */
export function standChance(g, key, nerve, frac = 1) {
  const foes = Object.keys(g.pos).filter(k => isMonsterKey(k) && !isOut(g, k)).length, odds = Math.max(-3, Math.min(3, g.flight && g.flight.big && g.flight.st === 'ask' ? -2 : g.flight && g.flight.quiet && g.flight.st === 'ask' ? -1 : fitOnes(g).length - foes));   // MD-170: in a hard room the few in sight are not all there are
  return Math.max(5, Math.min(95, Math.round(45 + PTS * nerve + 10 * odds + 40 * (frac - .5))));
}
/** {v, why}: d100 at or under the chance stands. */
export function castVote(g, key, nerve, frac, rng = Math.random) { const p = standChance(g, key, nerve, frac), n = 1 + Math.floor(rng() * 100); return { v: n <= p ? 'stand' : 'flee', why: `${p}% to stand, rolled ${n}` }; }

/** The nearest way out the party has seen, for all who are up together: {x, y, dir}, or null. `entries`: the ways of the DM's map; out of doors the edge of the map is one too. */
export function nearestWay(g, entries = [], out = false, shun = new Map()) {   // shun: {side: how many enemies they ran from there}. Taken only when there is no other way out, then the one with the fewest (MD-246, MD-261)
  const m = g.map, reach = voters(g).map(k => walks(m, g.pos[k], [], 400)); if (!reach.length) return null;
  const cells = entries.map(e => ({ x: e.x, y: e.y, dir: wayDir(m, e) })).filter(e => kindAt(m, e.x, e.y) !== 'u');
  if (out) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (Math.min(x, y, m.w - 1 - x, m.h - 1 - y) === 0 && ['o', 'd'].includes(m.cells[y * m.w + x])) cells.push({ x, y, dir: wayDir(m, { x, y }) });
  let best = null; for (const c of cells) { const ft = reach.map(w => (w.get(c.x + ',' + c.y) || { ft: null }).ft); if (ft.every(f => f === null)) continue; const sum = ft.reduce((a, f) => a + (f ?? 500), 0), back = shun.has(c.dir) ? 1 + shun.get(c.dir) : 0; if (!best || back < best.back || (back === best.back && sum < best.sum)) best = { ...c, sum, back }; }
  return best && { x: best.x, y: best.y, dir: best.dir };
}

/** MD-261 (owner, 2026-12-31): the way out `at` leads back to enemies they ran from, and those did not look fewer than the ones here: no use running. */
export const noBetter = (g, at, shun) => !!at && shun.has(at.dir) && shun.get(at.dir) >= Object.keys(g.pos).filter(k => isMonsterKey(k) && !isOut(g, k)).length;

/** Who fetches whom: each of the fallen by the nearest who still has a hand for it. [keys] for `key`, nearest first. */
export function toFetch(g, key, cap) {
  const up = voters(g), room = Object.fromEntries(up.map(k => [k, cap(k)])), mine = [];
  const lying = Object.entries(g.dying || {}).filter(([k, x]) => x.st !== 'dead' && g.pos[k] && !g.pos[k].in && !(g.carry || {})[k]).map(([k]) => k);
  const pairs = lying.flatMap(w => up.map(k => ({ w, k, d: gap(g.pos[k], g.pos[w], distOf(g)) }))).sort((a, b) => a.d - b.d || (a.k + a.w < b.k + b.w ? -1 : 1)), done = new Set();
  for (const p of pairs) if (!done.has(p.w) && room[p.k] > 0) { done.add(p.w); room[p.k]--; if (p.k === key) mine.push(p.w); }
  return mine;
}
/** A turn on the run: fetch the wounded that are this one's to fetch, then to the way out. null when there is no getting through: then it fights.
    `cap(k)`: how many more k could carry with its weapons put away. */
export function fleePlan(g, me, { cap = k => 1 - loadOf(g, k) } = {}) {
  g = afoot(g, me.key); const key = me.key, at = g.flight && g.flight.at, diag = (g.mode && g.mode.diag) || '555', sp = me.speed ?? 30; if (!at || !g.pos[key]) return null;
  if (sp < 5) return [{ t: 'dodge' }, { t: 'endturn' }];   // held: breaking free comes first (botrun.js)
  const first = []; let mine = toFetch(g, key, cap);
  if (me.word) { const w = Object.keys(g.dying || {}).filter(k => g.dying[k].st !== 'dead' && g.pos[k] && !(g.carry || {})[k] && gap(g.pos[key], g.pos[k], distOf(g)) <= (me.word.range || 60) && clear(g.map, g.pos[key], g.pos[k], distOf(g))).sort((a, b) => mine.includes(a) - mine.includes(b) || (a < b ? -1 : 1))[0]; if (w) { first.push({ t: 'word', target: w }); mine = mine.filter(k => k !== w); } }   // whoever can walk again need not be carried
  const run = total => {
    let st = g, left = total, load = loadOf(g, key); const out = [], here = () => st.pos[key];
    const go = p => { const path = trim(st, key, p, Math.floor(left / (1 + load)), diag); if (!path.length) return; const end = path.at(-1), f = findPath(st.map, here(), end, others(st, key), diag, 0, undefined, distOf(g)); out.push({ t: 'move', path }); left -= (f ? f.ft : path.length * 5) * (1 + load); st = { ...st, pos: { ...st.pos, [key]: { ...here(), x: end.x, y: end.y } } }; };
    for (const w of mine) {
      if (gap(here(), st.pos[w], distOf(g)) > 5) { const p = approach(st, key, w, 5, left, diag); if (!p || p.ft > sp * 4) continue; go(p); if (gap(here(), st.pos[w], distOf(g)) > 5) return { out, end: 'way' }; }
      out.push({ t: 'lift', target: w }); load++; st = { ...st, pos: { ...st.pos, [w]: { ...st.pos[w], x: here().x, y: here().y } } };
    }
    if (!atWay(st, key)) {
      const oth = others(st, key); let p = null;
      for (let y = at.y - 1; y <= at.y + 1; y++) for (let x = at.x - 1; x <= at.x + 1; x++) { if (oth.some(o => overlaps(x, y, 1, o))) continue; const q = findPath(st.map, here(), { x, y }, oth, diag, 0, undefined, distOf(g)); if (q && (!p || q.ft < p.ft)) p = q; }
      if (!p) return { out, end: 'shut' }; go(p);
    }
    return atWay(st, key) ? { out: [...out, { t: 'out' }], end: 'out' } : { out, end: 'way' };
  };
  const close = foesOf(g, key).some(k => gap(g.pos[key], g.pos[k], distOf(g)) <= 5), walk = run(sp), last = o => o.at(-1) && o.at(-1).t === 'out' ? o : [...o, { t: 'endturn' }];
  if (creeping(g)) return walk.end === 'shut' ? null : last(walk.out);   // MD-171: on tiptoe, no faster than a walk
  if (walk.end === 'shut' && !walk.out.some(s => s.t === 'lift')) return null;
  const spent = ((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action;
  if (walk.end === 'out' || spent) return last([...first, ...(close && !spent ? [{ t: 'disengage' }] : []), ...walk.out]);
  const p = !first.length && (me.powers || []).find(q => q.kind === 'quick' && q.acts.includes('dash') && (q.left === undefined || q.left > 0)), dash = run(sp * 2);
  if (close && p) return last([{ t: 'disengage' }, { t: 'dash', bonus: true, ...(p.left === undefined ? {} : { pay: p.id }) }, ...dash.out]);
  if (close && me.hp <= me.maxHp / 2) return last([...first, { t: 'disengage' }, ...walk.out]);   // too hurt to take another blow on the way
  return last([...first, { t: 'dash' }, ...dash.out]);
}
