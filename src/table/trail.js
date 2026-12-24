/* A level for scenes survived (owner, 2026-12-23): the first level takes many scenes at the XP of low monsters. Whoever has survived 5 scenes at level 1 gets the XP of level 2 (300), then 6 scenes at level 2, 7 at level 3 and so on. Pure (no DOM).
   A scene counts for a character that was in it, is on their feet at the end, and saw a fight there; leaving in the middle of a fight does not count.
   g.trail = {at: the table's fight count when this place was entered, by: {cid: {lv, n, due?}}}   n scenes at level lv; due = the level the scenes have earned. A level gained in any way starts the count anew.
   The XP goes out as a g.fx entry with `to`, the total to reach: the device with the sheet adds what is missing. */
import { SHEETS, DEFAULT_RULES } from '../characters.js';
import { houseRule } from './allow.js';
import { tell } from './events.js';
import { FX_MAX } from './xp.js';

export const scenesFor = lv => 4 + lv;
const xpOf = card => (SHEETS[card.rules || DEFAULT_RULES] || SHEETS[DEFAULT_RULES]).xp;
const names = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];
/** What leaving a place brings: `g` before, `n` after. */
export function runTrail(g, n, op) {
  if (op.k !== 'g/leave' || n === g) return n;
  const old = g.trail || {at: 0, by: {}}, at = n.combats | 0, seen = at > (old.at | 0) && !(g.enc && g.enc.phase !== 'free');
  if (!seen || houseRule(g, 'mile') === 'off') return at === (old.at | 0) ? n : {...n, trail: {...old, at}};
  const by = {...old.by}, fx = [], up = [], left = [];
  for (const c of Object.values(g.cards || {})) {
    const {cid, name, level} = c.card || {}, k = 'c:' + cid; if (c.away || !cid || !(g.pos || {})[k] || (g.dying || {})[k]) continue;
    const lv = level || 1, had = by[cid] && by[cid].lv === lv ? by[cid] : {lv, n: 0}, to = xpOf(c.card)[lv], need = scenesFor(lv); if (!to || had.due) continue;
    if (had.n + 1 < need) { by[cid] = {lv, n: had.n + 1}; left.push(need - had.n - 1); continue; }
    by[cid] = {lv, n: need, due: lv + 1}; up.push({name: name || 'A character', lv: lv + 1});
    fx.push({id: `${op.a}:${op.s}:${cid}`, key: k, kind: 'xp', n: 0, to, label: `${name || 'Character'}: ${need} scenes survived, enough for level ${lv + 1}`});
  }
  let out = {...n, trail: {at, by}, ...(fx.length ? {fx: [...(n.fx || []), ...fx].slice(-FX_MAX)} : {})};
  for (const lv of new Set(up.map(x => x.lv))) { const w = `${names(up.filter(x => x.lv === lv).map(x => x.name))} survived ${scenesFor(lv - 1)} scenes: enough for level ${lv}`; out = tell(out, w + '.', {k: 'xp', w}); }
  if (!up.length && left.length) { const m = Math.min(...left), w = `Scene survived. ${m} more to the next level`; out = tell(out, w + '.', {k: 'xp', w}); }
  return out;
}
/** Is a level the scenes have earned still to be taken? */
export const dueLevel = (g, cid) => { const x = ((g.trail || {}).by || {})[cid], c = Object.values(g.cards || {}).find(y => !y.away && y.card.cid === cid); return x && x.due && c && (c.card.level || 1) < x.due ? x.due : 0; };
/** The XP an fx entry brings to a sheet. */
export const xpGain = (f, ch) => f.to ? Math.max(0, f.to - ((ch && ch.xp) || 0)) : f.n;
