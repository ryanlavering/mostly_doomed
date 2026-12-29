/* A level for scenes survived (owner, 2026-12-23): the first level takes many scenes at the XP of low monsters. Whoever has survived 5 scenes at level 1 gets the XP of level 2 (300), then 6 scenes at level 2, 7 at level 3 and so on. Pure (no DOM).
   A scene counts for a character that was in it, is on their feet at the end, and saw a fight there; leaving in the middle of a fight does not count.
   g.trail = {at: the table's fight count when this place was entered, by: {cid: {lv, n, due?}}}   n scenes at level lv; due = the level the scenes have earned. A level gained in any way starts the count anew.
   The XP goes out as a g.fx entry with `to`, the total to reach: the device with the sheet adds what is missing. */
import { SHEETS, DEFAULT_RULES } from '../characters.js';
import { houseRule } from './allow.js';
import { tell } from './events.js';
import { isGone } from './dead.js';
import { FX_MAX } from './xp.js';
import { rulesetOfTable } from '../rulesets/table.js';

export const scenesFor = (lv, g = null) => rulesetOfTable(g).reward.scenes(lv);
const xpOf = card => (SHEETS[card.rules || DEFAULT_RULES] || SHEETS[DEFAULT_RULES]).xp;
const names = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];
/** What leaving a place brings: `g` before, `n` after. */
export function runTrail(g, n, op) {
  if (op.k !== 'g/leave' || n === g) return n;
  const old = g.trail || {at: 0, by: {}}, at = n.combats | 0, seen = at > (old.at | 0) && !(g.enc && g.enc.phase !== 'free');
  if (seen) n = earnDeus(g, n);
  if (!seen || houseRule(g, 'mile') === 'off') return at === (old.at | 0) ? n : {...n, trail: {...old, ...(n.trail || {}), at}};
  const by = {...old.by}, fx = [], up = [], left = [];
  for (const c of Object.values(g.cards || {})) {
    const {cid, name, level} = c.card || {}, k = 'c:' + cid; if (c.away || !cid || !(g.pos || {})[k] || (g.dying || {})[k]) continue;
    const lv = level || 1, had = by[cid] && by[cid].lv === lv ? by[cid] : {lv, n: 0}, to = xpOf(c.card)[lv], need = scenesFor(lv, g); if (!to || !need || had.due) continue;
    if (had.n + 1 < need) { by[cid] = {lv, n: had.n + 1}; left.push(need - had.n - 1); continue; }
    by[cid] = {lv, n: need, due: lv + 1}; up.push({name: name || 'A character', lv: lv + 1});
    fx.push({id: `${op.a}:${op.s}:${cid}`, key: k, kind: 'xp', n: 0, to, label: `${name || 'Character'}: ${need} scenes survived, enough for level ${lv + 1}`});
  }
  let out = {...n, trail: {...(n.trail || {}), at, by}, ...(fx.length ? {fx: [...(n.fx || []), ...fx].slice(-FX_MAX)} : {})};
  for (const lv of new Set(up.map(x => x.lv))) { const w = `${names(up.filter(x => x.lv === lv).map(x => x.name))} survived ${scenesFor(lv - 1, g)} scenes: enough for level ${lv}`; out = tell(out, w + '.', {k: 'xp', w}); }
  if (!up.length && left.length) { const m = Math.min(...left), w = `Scene survived. ${m} more to the next level`; out = tell(out, w + '.', {k: 'xp', w}); }
  return out;
}

/* MD-51: points of deus ex machina, g.trail.deus = {n: points in hand, s: scenes survived}: 3 at the start (fewer at a higher danger: START_POINTS in deus.js, MD-81), one more for every 5 scenes, never more than 3. */
export const DEUS_MAX = 3, DEUS_EVERY = 5;
export const deusOf = g => ((g.trail || {}).deus) || {n: DEUS_MAX, s: 0};
export const deusOn = g => ['both', 'points'].includes(houseRule(g, 'dead'));
function earnDeus(g, n) {
  if (!Object.values(g.cards || {}).some(c => !c.away && (g.pos || {})['c:' + c.card.cid] && !(g.dying || {})['c:' + c.card.cid])) return n;
  const {n: had, s} = deusOf(g), more = (s + 1) % DEUS_EVERY === 0 && had < DEUS_MAX && deusOn(g), o = {...n, trail: {...(n.trail || {at: 0, by: {}}), deus: {n: had + (more ? 1 : 0), s: s + 1}}};
  return more ? tell(o, null, {k: 'xp', w: `${s + 1} scenes survived: one more point of deus ex machina`}) : o;
}
/** Why `cid` cannot be brought back now: '' when they can, null when there is no offer to make. */
export function deusWhy(g, cid) {
  const e = g.enc; if (!deusOn(g) || !isGone(g, 'c:' + cid) || !Object.values(g.cards || {}).some(c => !c.away && c.card.cid === cid)) return null;
  if (!Object.values(g.cards).some(c => !c.away && !(g.dying || {})['c:' + c.card.cid])) return null;   // nobody is left to tell the tale: that is Game over
  return e && (e.phase !== 'free' || e.defeat) ? 'After the fight.' : deusOf(g).n > 0 ? '' : 'No points left.';
}
/** Points to show: how many are in hand, or null where a game has none (the house rule, or not dealt out yet). */
export const deusShown = g => deusOn(g) && (g.trail || {}).deus ? g.trail.deus.n : null;
export const deusNext = g => DEUS_EVERY - deusOf(g).s % DEUS_EVERY;   // scenes until the next one is earned
export function reduceDeus(g, op, h) {   // h: {dm}
  const d = op.d && typeof op.d === 'object' ? op.d : {}, name = cid => ((Object.values(g.cards || {}).find(c => !c.away && c.card.cid === cid) || {card: {}}).card.name) || 'Someone';
  switch (op.k) {
    case 'g/deus': {   // {cid}: a point brings a dead one back; their device sees to the sheet. {start: 0-3}: the points a game begins with, once, before anything is counted
      if (d.start !== undefined) return op.a !== h.dm || (g.trail || {}).deus || !Number.isInteger(d.start) || d.start < 0 || d.start > DEUS_MAX ? g : {...g, trail: {...(g.trail || {at: 0, by: {}}), deus: {n: d.start, s: 0}}};
      if (op.a !== h.dm || typeof d.cid !== 'string' || deusWhy(g, d.cid) !== '') return g;
      const key = 'c:' + d.cid, {[key]: _x, ...dying} = g.dying, u = deusOf(g), e = g.enc, w = 'is back from the dead. Do not ask how';
      return tell({...g, dying, trail: {...(g.trail || {at: 0, by: {}}), deus: {...u, n: u.n - 1}}, ...(e ? {enc: {...e, down: Object.fromEntries(Object.entries(e.down || {}).filter(([k]) => k !== key))}} : {})}, `${name(d.cid)} ${w}.`, {k: 'up', t: key, w});
    }
    case 'g/recruit': {   // {cid, for}: `cid`, just seated, takes the place of `for`, who is dead and leaves the table; one scene short of the next level
      const c = Object.values(g.cards || {}).find(x => !x.away && x.card.cid === d.cid), out = Object.entries(g.cards || {}).find(([, x]) => !x.away && x.seat && x.card.cid === d.for);
      if (op.a !== h.dm || !c || !out || d.cid === d.for || !isGone(g, 'c:' + d.for) || isGone(g, 'c:' + d.cid)) return g;
      const old = 'c:' + d.for, {[out[0]]: _c, ...cards} = g.cards, {[old]: _p, ...pos} = g.pos || {}, {[old]: _d, ...dying} = g.dying, lv = c.card.level || 1, t = g.trail || {at: 0, by: {}}, {[d.for]: _b, ...by} = t.by || {}, w = `comes to take the place of ${out[1].card.name}`;
      return tell({...g, cards, pos, dying, trail: {...t, by: {...by, [d.cid]: {lv, n: Math.max(0, scenesFor(lv, g) - 1)}}}}, `${c.card.name} ${w}.`, {k: 'join', a: 'c:' + d.cid, w});
    }
    default: return undefined;
  }
}
/** Is a level the scenes have earned still to be taken? */
export const dueLevel = (g, cid) => { const x = ((g.trail || {}).by || {})[cid], c = Object.values(g.cards || {}).find(y => !y.away && y.card.cid === cid); return x && x.due && c && (c.card.level || 1) < x.due ? x.due : 0; };
/** The XP an fx entry brings to a sheet. */
export const xpGain = (f, ch) => f.to ? Math.max(0, f.to - ((ch && ch.xp) || 0)) : f.n;
