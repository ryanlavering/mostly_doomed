/* A level for fights won (owner, 2026-12-23: the first level takes many scenes at the XP of low monsters; 2026-12-29, MD-188: "it should be won; seeing and fleeing a room doesn't help"; "only one point per room entry, even if there are multiple fights"). Whoever has won 5 fights at level 1 gets the XP of level 2 (300), then 6 at level 2, 7 at level 3 and so on. Pure (no DOM).
   A fight is won when it ends with the party in the place and at least half of its foes beaten or run off. Fleeing, creeping by, a defeat, and leaving in the middle of it win nothing. The first one won after coming into a place counts, further ones there do not until the party has left and come in again. It counts for everybody who was there and is not dead.
   g.trail = {at: the number of the last fight that was counted, here: this visit has had its point, by: {cid: {lv, n, due?}}}   n fights won at level lv; due = the level they have earned. A level gained in any way starts the count anew.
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
const BACK = new Set(['g/leave', 'g/restore', 'g/unstep', 'g/undo']);
/** Did `op` end a fight that the party won? `g` before, `n` after. */
export function wonBy(g, n, op) {
  const e = g.enc; if (BACK.has(op.k) || !e || e.phase !== 'combat' || e.defeat || (n.enc && (n.enc.phase !== 'free' || n.enc.defeat)) || (n.flight && n.flight.st === 'gone')) return false;
  const foes = (e.order || []).filter(k => k[0] === 'm'), down = {...e.down, ...((n.enc || {}).down || {})}, beaten = foes.filter(k => down[k]).length; return beaten > 0 && beaten * 2 >= foes.length;
}
/** What a fight brings that is over: `g` before, `n` after. */
export function runTrail(g, n, op) {
  if (n !== g && n.trail && n.trail.here && (op.k === 'g/leave' || (op.k === 'g/map' && op.d && op.d.fresh === true))) { const {here, ...rest} = n.trail; return {...n, trail: rest}; }   // on to the next place
  if (n === g || !wonBy(g, n, op) || houseRule(g, 'mile') === 'off') return n;
  const old = n.trail || {at: 0, by: {}}, at = n.combats | 0; if (old.here || (at && at === (old.at | 0))) return n;   // one for each visit; taken back and won again: once is enough
  const by = {...old.by}, fx = [], up = [], left = [];
  for (const c of Object.values(n.cards || {})) {
    const {cid, name, level} = c.card || {}, k = 'c:' + cid; if (c.away || !cid || !(n.pos || {})[k] || isGone(n, k)) continue;
    const lv = level || 1, had = by[cid] && by[cid].lv === lv ? by[cid] : {lv, n: 0}, to = xpOf(c.card)[lv], need = scenesFor(lv, g); if (!to || !need || had.due) continue;
    if (had.n + 1 < need) { by[cid] = {lv, n: had.n + 1}; left.push(need - had.n - 1); continue; }
    by[cid] = {lv, n: need, due: lv + 1}; up.push({name: name || 'A character', lv: lv + 1});
    fx.push({id: `${op.a}:${op.s}:${cid}`, key: k, kind: 'xp', n: 0, to, label: `${name || 'Character'}: ${need} fights won, enough for level ${lv + 1}`});
  }
  let out = {...n, trail: {...(n.trail || {}), at, here: true, by}, ...(fx.length ? {fx: [...(n.fx || []), ...fx].slice(-FX_MAX)} : {})};
  for (const lv of new Set(up.map(x => x.lv))) { const w = `${names(up.filter(x => x.lv === lv).map(x => x.name))} won ${scenesFor(lv - 1, g)} fights: enough for level ${lv}`; out = tell(out, w + '.', {k: 'xp', w}); }
  if (!up.length && left.length) { const m = Math.min(...left), w = `Fight won. ${m} more to the next level`; out = tell(out, w + '.', {k: 'xp', w}); }
  return {...out, events: (out.events || []).map((e, i) => e.id ? e : {id: `${op.a}:${op.s}.won${i}`, ...e})};
}

/* MD-51: points of deus ex machina, g.trail.deus = {n: points in hand}: at most 3 for the whole game, fewer at a higher danger (START_POINTS in deus.js, MD-81). None are earned (owner, 2026-12-29, MD-168): they save a rough start, and a long game goes on without them. */
export const DEUS_MAX = 3;
export const deusOf = g => ((g.trail || {}).deus) || {n: DEUS_MAX};
export const deusOn = g => ['both', 'points'].includes(houseRule(g, 'dead'));
const seated = (g, cid) => Object.values(g.cards || {}).some(c => !c.away && c.card.cid === cid);
/** MD-226 (owner, 2026-12-30): the dead of this game who have no seat any more, somebody new came for them or the party went on without them: [{cid, nm, at}], the latest first. */
export const leftDead = g => [...((g.tally || {}).lost || [])].reverse().filter((x, i, l) => x.cid && !seated(g, x.cid) && l.findIndex(y => y.cid === x.cid) === i);
/** Did the party leave this dead one in another place? Whoever lies here just gets up. */
export const isLeft = (g, cid) => !!g.map && !(g.pos || {})['c:' + cid];
/** Why `cid` cannot be brought back now: '' when they can, null when there is no offer to make. */
export function deusWhy(g, cid) {
  const e = g.enc; if (!deusOn(g) || !(seated(g, cid) ? isGone(g, 'c:' + cid) : leftDead(g).some(x => x.cid === cid))) return null;
  if (!Object.values(g.cards).some(c => !c.away && !(g.dying || {})['c:' + c.card.cid])) return null;   // nobody is left to tell the tale: that is Game over
  return e && (e.phase !== 'free' || e.defeat) ? 'After the fight.' : deusOf(g).n > 0 ? '' : 'No points left.';
}
/** Points to show: how many are in hand, or null where a game has none (the house rule, or not dealt out yet). */
export const deusShown = g => deusOn(g) && (g.trail || {}).deus ? g.trail.deus.n : null;
export function reduceDeus(g, op, h) {   // h: {dm}
  const d = op.d && typeof op.d === 'object' ? op.d : {}, name = cid => ((Object.values(g.cards || {}).find(c => !c.away && c.card.cid === cid) || {card: {}}).card.name) || (leftDead(g).find(x => x.cid === cid) || {}).nm || 'Someone';
  switch (op.k) {
    case 'g/deus': {   // {cid}: a point brings a dead one back; their device sees to the sheet. {start: 0-3}: the points a game begins with, once, before anything is counted
      if (d.start !== undefined) return op.a !== h.dm || (g.trail || {}).deus || !Number.isInteger(d.start) || d.start < 0 || d.start > DEUS_MAX ? g : {...g, trail: {...(g.trail || {at: 0, by: {}}), deus: {n: d.start}}};
      if (op.a !== h.dm || typeof d.cid !== 'string' || deusWhy(g, d.cid) !== '') return g;
      const key = 'c:' + d.cid, {[key]: _x, ...dying} = g.dying || {}, u = deusOf(g), e = g.enc, w = isLeft(g, d.cid) || !seated(g, d.cid) ? 'was not as dead as your medicine check said' : 'is back from the dead. Do not ask how';
      return tell({...g, dying, trail: {...(g.trail || {at: 0, by: {}}), deus: {...u, n: u.n - 1}}, ...(e ? {enc: {...e, down: Object.fromEntries(Object.entries(e.down || {}).filter(([k]) => k !== key))}} : {})}, `${name(d.cid)} ${w}.`, {k: 'up', t: key, w});
    }
    case 'g/recruit': {   // {cid, for}: `cid`, just seated, takes the place of `for`, who is dead and leaves the table; one fight short of the next level
      const c = Object.values(g.cards || {}).find(x => !x.away && x.card.cid === d.cid), out = Object.entries(g.cards || {}).find(([, x]) => !x.away && x.seat && x.card.cid === d.for);
      if (op.a !== h.dm || !c || !out || d.cid === d.for || !isGone(g, 'c:' + d.for) || isGone(g, 'c:' + d.cid)) return g;
      const old = 'c:' + d.for, {[out[0]]: _c, ...cards} = g.cards, {[old]: _p, ...pos} = g.pos || {}, {[old]: _d, ...dying} = g.dying, lv = c.card.level || 1, t = g.trail || {at: 0, by: {}}, {[d.for]: _b, ...by} = t.by || {}, w = `comes to take the place of ${out[1].card.name}`;
      return tell({...g, cards, pos, dying, trail: {...t, by: {...by, [d.cid]: {lv, n: Math.max(0, scenesFor(lv, g) - 1)}}}}, `${c.card.name} ${w}.`, {k: 'join', a: 'c:' + d.cid, w});
    }
    default: return undefined;
  }
}
/** Is a level the fights won have earned still to be taken? */
export const dueLevel = (g, cid) => { const x = ((g.trail || {}).by || {})[cid], c = Object.values(g.cards || {}).find(y => !y.away && y.card.cid === cid); return x && x.due && c && (c.card.level || 1) < x.due ? x.due : 0; };
/** The XP an fx entry brings to a sheet. */
export const xpGain = (f, ch) => f.to ? Math.max(0, f.to - ((ch && ch.xp) || 0)) : f.n;
