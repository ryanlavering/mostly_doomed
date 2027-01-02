/* PD-342 E5: lite scripted player brains. Pure: a brain reads the public table state plus what a seat knows about its own character and returns a plan (a list of steps);
   the caller turns steps into ops and rolls. An LLM brain can replace `plan` later behind the same call (bring-your-own key, JC-103).
   me: {key, hp, maxHp, speed (ft), role: 'melee'|'ranged'|'support', attacks: [{key, reach (ft), range (ft, ranged only), ranged}], heal: {key, range} | null}
   Steps: {t:'move', path}, {t:'dash'}, {t:'disengage'}, {t:'attack', target, attack}, {t:'heal', target, heal}, {t:'word', target} (bonus action), {t:'pull', target} (out of a cube), {t:'give', target} (a healing potion to an ally), {t:'power', power, target} (a class feature), {t:'cast', spell, at, acts, dmg, on | area} (castplan.js), {t:'door', x, y} (open it), {t:'on', x, y} (it is open: think again from here), {t:'second'} (the bonus action's strike: the other light weapon, a monk's fist), {t:'endturn'} */
import { edges, mayReckless } from './stance.js';
import { spellTargets } from './spells.js';
import { spellsOn } from './boons.js';
import { findPath, overlaps, sealed, squeezeTo, pathCost, landed, sizeAt } from '../map/path.js';
import { gap, clear, rangeOf, whyNot, distOf, coverOf } from './range.js';
import { wayOut, breakOut, walks } from './flee.js';
import { gripWhy, flankedBy, flanking } from './conds.js';
import { powerWhy, powerTargets } from './powers.js';
import { affords } from './mend.js';
import { groundFor } from './mire.js';
import { stuckFriends } from './gullet.js';
import { bestCast, bestArea, bestSpell, bestHinder, average, strikeWorth } from './castplan.js';
import { isMonsterKey, isOut, captives } from './encounter.js';
import { rulesetOfTable } from '../rulesets/table.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 5;   // feet, 5-ft cells
const live = g => k => g.pos[k] && !(g.enc && g.enc.down[k]), apart = (g, a, b) => sealed(g.pos[a] || {}, g.pos[b] || {});   // MD-186: somebody was swallowed

export function foesOf(g, key) { return Object.keys(g.pos).filter(k => isMonsterKey(k) !== isMonsterKey(key) && live(g)(k) && !apart(g, key, k)); }
/** MD-206: the foes a hero has to reckon with: whoever sleeps is left alone while another is up. For a monster, all of them. */
export function awake(g, key) { const all = foesOf(g, key), up = isMonsterKey(key) ? all : all.filter(k => !spellsOn(g, k).sleep); return up.length ? up : all; }
export function alliesOf(g, key) { return Object.keys(g.pos).filter(k => k !== key && isMonsterKey(k) === isMonsterKey(key) && live(g)(k)); }
/** Friends who can still be saved: hurt ones on their feet and the fallen who are not dead (run 8 friction 008: healers ignored the dying). */
export const patientsOf = (g, key) => Object.keys(g.pos).filter(k => k !== key && isMonsterKey(k) === isMonsterKey(key) && !apart(g, key, k) && (live(g)(k) || (k[0] === 'c' && g.dying && g.dying[k] && g.dying[k].st !== 'dead') || (k[0] === 'n' && (g.npcs || {})[k])));
const fraction = (g, k, hp) => !live(g)(k) ? 0 : (hp && hp[k]) ?? 1;
const nearest = (g, key, list) => list.map(k => ({k, d: gap(g.pos[key], g.pos[k], distOf(g))})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1))[0] || null;
export const others = (g, key) => Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({...p, hostile: isMonsterKey(k) !== isMonsterKey(key) && !isOut(g, k)})).concat(captives(g));

/** The cells within `reach` feet of the target's edge, nearest first by path cost: where a mover wants to end. */
export function approach(g, key, target, reach, budgetFt, diag) {
  const me = g.pos[key], t = g.pos[target], oth = others(g, key), best = [];
  const r = Math.max(1, Math.round(reach / 5));
  const spots = []; if (me.big) return squeezeTo(g.map, me, c => gap(c, t, distOf(g)) <= reach && clear(g.map, c, t, distOf(g)), oth, diag, 0, distOf(g));
  for (let y = t.y - r - (me.sz || 1) + 1; y <= t.y + (t.sz || 1) + r - 1; y++) for (let x = t.x - r - (me.sz || 1) + 1; x <= t.x + (t.sz || 1) + r - 1; x++) {
    const c = {x, y, sz: me.sz}; if (gap(c, t, distOf(g)) <= reach && clear(g.map, c, t, distOf(g))) spots.push(c);
  }
  spots.sort((a, b) => cheb(a, me) - cheb(b, me));
  let tries = 0;
  for (const c of spots) { if (best.length && cheb(c, me) >= Math.min(...best.map(p => p.ft)) || ++tries > 80) break; const p = findPath(g.map, me, c, oth, diag, 0, undefined, distOf(g)); if (p) best.push(p); }   // nearest spots first; no spot farther off than the best path can beat it
  best.sort((a, b) => a.ft - b.ft);
  return best[0] || squeezeTo(g.map, me, c => gap(c, t, distOf(g)) <= reach && clear(g.map, c, t, distOf(g)), oth, diag, 0, distOf(g));   // MD-87: no way at its full size
}
/** MD-14: where flanking counts, the shortest walk to where a friend and this one have a foe between them, or null: none, or it flanks already. It leaves nobody's side on the way, so no foe gets a free swing for it. */
function flankWay(g, key, foes, at, budgetFt, diag) {
  if (!flanking(g) || !at || at.ranged || g.pos[key].big || foes.some(k => flankedBy(g, key, k, at))) return null;
  const me = g.pos[key], sz = me.sz || 1, oth = others(g, key), beside = c => foes.filter(k => gap({ ...c, sz }, g.pos[k], distOf(g)) <= 5); let best = null;
  for (const f of foes) {
    const t = g.pos[f]; if (gap(me, t, distOf(g)) > budgetFt + 5) continue;
    for (let y = t.y - sz; y <= t.y + (t.sz || 1); y++) for (let x = t.x - sz; x <= t.x + (t.sz || 1); x++) {
      const c = { x, y, sz }; if (gap(c, t, distOf(g)) > 5 || !clear(g.map, c, t, distOf(g)) || !flankedBy({ ...g, pos: { ...g.pos, [key]: { ...me, x, y } } }, key, f, at)) continue;
      const p = findPath(g.map, me, c, oth, diag, 0, undefined, distOf(g)); if (!p || !p.path.length || p.ft > budgetFt || (best && best.ft <= p.ft)) continue;
      if ([me, ...p.path].every((q, i, all) => !all[i + 1] || beside(q).every(k => beside(all[i + 1]).includes(k)))) best = p;
    }
  }
  return best;
}
/** MD-112: where an archer or a caster stands to shoot from: the square within `budgetFt` with the most cover from the foes, less what cover the target has from there. `shot(c)` = the attack it could make from c, or null.
    Null = stay (nothing at least a point of AC better), or nowhere to shoot from. Never next to a foe or past one, nor closer to them than it is, once they are within 30 ft. */
function post(g, key, foes, shot, budgetFt, diag) {
  const D = distOf(g), me = g.pos[key], sz = me.sz || 1, oth = others(g, key), near = c => Math.min(...foes.map(k => gap(c, g.pos[k], D))), now = shot(me), least = now ? Math.min(near(me), 30) : 10;
  const up = Object.keys(g.pos).filter(k => k !== key && !isOut(g, k)), bodies = not => up.filter(k => k !== not).map(k => g.pos[k]), some = [...foes].sort((a, b) => gap(me, g.pos[a], D) - gap(me, g.pos[b], D) || (a < b ? -1 : 1)).slice(0, 6), behind = Object.fromEntries(some.map(k => [k, bodies(k)]));
  const safe = c => some.reduce((n, k) => n + (clear(g.map, g.pos[k], c, D) ? coverOf(g.map, g.pos[k], c, behind[k], D).ac : 5), 0) / some.length, open = (c, s) => coverOf(g.map, c, g.pos[s.target], bodies(s.target), D).ac;
  let best = now ? { w: safe(me) - open(me, now) + 1 } : null;
  const list = [...walks(g.map, me, oth, budgetFt, D).values()].filter(c => c.ft && !Object.entries(g.pos).some(([k, o]) => k !== key && overlaps(c.x, c.y, sizeAt(me, c), o))).map(({ x, y, ft }) => ({ x, y, sz, ft })).filter(c => near(c) >= least).map(c => ({ ...c, w: safe(c) - c.ft / 50 })).sort((a, b) => b.w - a.w || a.ft - b.ft);
  for (const c of list) {
    if (best && c.w < best.w) break; const s = shot(c); if (!s) continue; const w = c.w - open(c, s); if (best && w < best.w + (best.p ? 1e-9 : 0)) continue;
    const p = findPath(g.map, me, { x: c.x, y: c.y }, oth, diag, 0, undefined, D); if (p && p.path.length && p.ft <= budgetFt && p.path.every(q => near({ ...q, sz }) > 5)) best = { w, p };
  }
  return best && best.p ? best.p : null;
}
/** Trim a path to the feet we may spend (steps cost 5, difficult 10: re-sum with the cheap rule that a path's ft is the total, so walk it by prefix). */
export function trim(g, key, p, budgetFt, diag) {
  const me = g.pos[key], oth = others(g, key);
  let best = []; if (me.big || p.path.some(c => c.q)) { for (let n = 1; n <= p.path.length; n++) { const cut = p.path.slice(0, n), r = pathCost(g.map, me, cut, oth, diag, 0, distOf(g)); if (r.ft > budgetFt) break; if (!r.error) best = cut; } return best; }   // MD-87
  for (let n = 1; n <= p.path.length; n++) { const sub = findPath(g.map, me, p.path[n - 1], oth, diag, 0, undefined, distOf(g)); if (!sub) continue; if (sub.ft > budgetFt) break; best = p.path.slice(0, n); }   // a cell someone lies or stands in is walked through, never stopped on
  return best;
}
/** The farthest reachable cell from the foes within budget (a retreat). */
function away(g, key, foes, budgetFt, diag) {
  const me = g.pos[key], oth = others(g, key); let best = null, bd = cheb(me, g.pos[foes[0]]) / 5 * 0;
  const r = Math.max(1, Math.floor(budgetFt / 5));
  for (let y = me.y - r; y <= me.y + r; y++) for (let x = me.x - r; x <= me.x + r; x++) {
    if (x < 0 || y < 0 || x >= g.map.w || y >= g.map.h || (x === me.x && y === me.y)) continue;
    const dist = Math.min(...foes.map(f => gap({x, y, sz: me.sz}, g.pos[f], distOf(g))));
    if (best && dist <= bd) continue;
    const p = findPath(g.map, me, {x, y}, oth, diag, 0, undefined, distOf(g));
    if (p && p.ft <= budgetFt) { best = p; bd = dist; }
  }
  return best;
}

/** The table as `key` walks it: ground that does not slow them is no hindrance (MD-234). */
export const afoot = (g, key) => { const map = g.map && groundFor(g, key); return map === g.map ? g : {...g, map}; };
/** The turn. A rage is kept for a turn with an attack in it: without one it would end with the turn (MD-50). */
export function plan(g, me, opts = {}) {
  g = afoot(g, me.key);
  const steps = turnPlan(g, me, opts), rage = steps.some(s => s.t === 'attack') ? null : (me.powers || []).find(p => p.kind === 'rage'); return rage ? steps.filter(s => !(s.t === 'power' && s.power === rage.id)) : steps;
}
function turnPlan(g, me, opts) {
  const key = me.key, steps = [], diag = (g.mode && g.mode.diag) || '555', pos = g.pos[key];
  if (!pos || !g.map) return [{t: 'endturn'}];
  const foes = awake(g, key), role = me.role || 'melee', hurt = !me.formed && key[0] !== 'n' && (me.routed || me.hp <= Math.ceil(me.maxHp / 4));   // a rescued captive told to fight stands, however hurt: the DM decides when they run (run 13 friction 019)
  if (!foes.length) return [{t: 'endturn'}];
  if (me.flee) {   // a rescued captive who does not fight: away from every foe, by Disengage when one is next to it, else at a dash
    const close = Math.min(...foes.map(f => gap(pos, g.pos[f], distOf(g)))) <= 5, sp = me.speed ?? 30, pals = alliesOf(g, key).filter(k => k[0] === 'c').map(k => g.pos[k]);
    const out = pull => wayOut(g.map, pos, foes.map(f => g.pos[f]), others(g, key), pals.length ? pals : null, pull, distOf(g)), near = out(2), w = near || !close || !pals.length ? near : out(0.5), path = w && w !== 'safe' ? trim(g, key, w, close ? sp : sp * 2, diag) : [];
    return path.length ? [{t: close ? 'disengage' : 'dash'}, {t: 'move', path}, {t: 'endturn'}] : close ? [{t: 'dodge'}, {t: 'endturn'}] : [{t: 'endturn'}];   // a foe at their side counts for more than staying close to the party (run 16, 030); cornered, they dodge (027)
  }
  const sortA = list => [...list].sort((a, b) => role === 'ranged' ? rangeOf(b) - rangeOf(a) : (!!a.ranged - !!b.ranged) || (b.reach || 5) - (a.reach || 5));
  const free = (me.attacks || []).filter(a => !a.slot);   // a bot does not spend spell slots on attacks
  let atks = sortA((free.length ? free : me.attacks || []).filter(a => !a.acts));   // MD-141: a spell that rolls to hit is weighed with the others (castplan.js)
  const dud = (k, at) => !!(opts.immune && at.type && opts.immune(k, at.type)), some = atks.filter(at => foes.some(k => !dud(k, at))); if (some.length) atks = some;   // what a foe was seen to shrug off is not tried on it again (run 10)
  let atk = atks[0] || null;   // the preferred attack first
  // PD-365: only what is in hand attacks. A free change of weapon once a turn (a draw or a stow); dropping is free.
  const hands = me.hands || [], held = hands.filter(h => h.kind === 'weapon' && h.state === 'held'), spare = hands.filter(h => h.kind === 'weapon' && (h.state === 'stowed' || h.state === 'carried')), shieldNeed = hands.filter(h => h.kind === 'shield' && h.state === 'held').length;
  let freeUsed = !!(g.enc && g.enc.acts && g.enc.acts[key] && g.enc.acts[key].free);
  const asAttack = h => ({key: h.key, label: h.name, reach: h.reach, range: h.range, ranged: h.ranged, thrown: h.thrown, bonus: 0});
  const names = (drop, draw) => ({drop: drop.map(h => h.name.toLowerCase()), draw: draw ? draw.name.toLowerCase() : ''});
  let gone = 0, dashed = false, speed = me.speed ?? 30, here = {...pos}, state = g;
  const move = (p, ft) => { const path = trim(state, key, p, ft, diag); if (!path.length) return 0; steps.push({t: 'move', path}); gone += path.length < p.path.length ? ft : p.ft; here = landed(g.map, here, path[path.length - 1], others(state, key)); state = {...state, pos: {...state.pos, [key]: here}}; return p.ft; };
  const near = () => nearest(state, key, awake(state, key));
  // MD-294 (owner): a monster knows the place it lives in, whatever the party has seen of it. `opts.real` (the DM's device only): the map as it is.
  const real = opts.real && isMonsterKey(key) && opts.real.w === g.map.w && opts.real.h === g.map.h ? afoot({...g, map: opts.real}, key).map : null, known = () => real ? {...state, map: real} : state;
  /** Walk `p` of the known map: what the party sees of it is an ordinary move, the rest a step {t:'dark', x, y, ft, lit: it ends in their sight}. True when the monster is out of sight then. */
  const stalk = (p, ft) => {
    const w = known(), cut = trim(w, key, p, ft, diag), n = cut.findIndex(c => unlit(g.map, c, here.sz || 1)); if (n < 0) { move(p, ft); return false; }
    const cost = l => l.length ? pathCost(w.map, here, l, others(w, key), diag, 0, distOf(g)).ft : 0, end = cut.at(-1), lit = !unlit(g.map, end, here.sz || 1) || awake(state, key).some(k => gap({...end, sz: here.sz}, state.pos[k], distOf(g)) <= 5 && clear(w.map, end, state.pos[k], distOf(g))), all = cost(cut);
    if (n) steps.push({t: 'move', path: cut.slice(0, n)}); steps.push({t: 'dark', x: end.x, y: end.y, ft: all - cost(cut.slice(0, n)), ...(lit ? {lit} : {})});
    gone += all; here = landed(w.map, here, end, others(w, key)); state = {...state, pos: {...state.pos, [key]: here}}; return !lit;
  };
  const option = (from = here, far = false) => { if (aimed && !far) for (const at of atks) if (!(some.length && dud(aimed, at)) && !gripWhy(g, key, aimed, at) && !whyNot(g.map, from, state.pos[aimed], at, false, distOf(g))) return {t: 'attack', target: aimed, attack: at.key}; const fs = awake(state, key).map(k => ({k, d: gap(from, state.pos[k], distOf(g)), fl: flankedBy({...state, pos: {...state.pos, [key]: from}}, key, k, atk) ? 0 : 1})).sort((a, b) => a.d - b.d || a.fl - b.fl || (a.k < b.k ? -1 : 1)); for (const at of atks) for (const f of fs) if (!(some.length && dud(f.k, at)) && !gripWhy(g, key, f.k, at) && !whyNot(g.map, from, state.pos[f.k], at, far && at.ranged, distOf(g))) return {t: 'attack', target: f.k, attack: at.key}; return null; };   // in range and in sight
  const aimed = opts.focus && foes.includes(opts.focus) ? opts.focus : '';   // MD-59: the foe the party was told to go for
  const strike = () => { const o = option() || option(here, true); if (!o) return false; steps.push(o); return true; };

  let worded = false;   // a spell cast as a bonus action leaves only a cantrip for the action (SRD), so no Cure Wounds after Healing Word (run 7, verdict 014)
  const woundedAlly = patientsOf(state, key).map(k => ({k, f: fraction(state, k, opts.hp)})).filter(x => x.f <= 0.35).sort((x, y) => x.f - y.f)[0];
  // MD-203: Mass Healing Word when three are at half or less, or two and one of them badly off.
  const ailing = me.mass && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).bonus && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).leveled ? [key, ...patientsOf(state, key)].map(k => ({k, f: k === key ? me.hp / me.maxHp : fraction(state, k, opts.hp)})).filter(x => x.f <= .5 && (x.k === key || (gap(here, state.pos[x.k], distOf(g)) <= me.mass.range && clear(g.map, here, state.pos[x.k], distOf(g))))).sort((a, b) => a.f - b.f || (a.k < b.k ? -1 : 1)).slice(0, me.mass.many) : [];
  if (ailing.length > 2 || (ailing.length === 2 && ailing[0].f <= .35)) { steps.push({t: 'mass', spell: me.mass, on: ailing.map(x => x.k)}); worded = true; }
  // 0. Healing Word is a bonus action at range: spend it on a badly hurt ally before anything else, the action stays free.
  if (!worded && woundedAlly && me.word && gap(here, state.pos[woundedAlly.k], distOf(g)) <= (me.word.range || 60) && clear(g.map, here, state.pos[woundedAlly.k], distOf(g))) { steps.push({t: 'word', target: woundedAlly.k}); worded = true; }
  // MD-196: a priest's weapon of force strikes for the bonus action; the turn it is cast leaves only cantrips and weapons for the action.
  const busy = (g.enc && g.enc.acts && g.enc.acts[key]) || {}, cast1 = !!(me.blade && me.blade.spell);
  // MD-197: a hero casts it for a fight that will last (two foes, or a fresh one), and not while a friend needs the healing.
  const later = cast1 && key[0] === 'c' && (patientsOf(state, key).some(k => fraction(state, k, opts.hp) <= .5) || !(foes.length > 1 || ((opts.hp || {})[foes[0]] ?? 1) > .5));
  // MD-234: a priest among the party calls up guardian spirits: two foes within 15 ft, after a walk if need be, or the only one there is, still fresh. Before the weapon of force: casting that leaves only a cantrip for the action.
  const spirits = !worded && !hurt && !me.routed && !busy.action && !busy.bspell && (me.spirits || (me.casts || []).find(s => s.boon === 'spirit-guardians')); if (spirits) {
    const inside = () => awake(state, key).filter(k => gap(here, state.pos[k], distOf(g)) <= (spirits.around || spirits.r)).length, enough = foes.length > 1 ? 2 : (me.thrift || 1) > 1 ? 9 : ((opts.hp || {})[foes[0]] ?? 1) > .5 ? 1 : 9, was = [here, state, steps.length];
    if (inside() < enough && enough < 9 && speed > 0) { const f = near(), p = f && approach(state, key, f.k, 10, speed, diag); if (p && p.ft <= speed) move(p, speed); }
    if (inside() >= enough) return [...steps, ...(me.blade && !cast1 && !busy.bonus ? [{t: 'blade', aim: me.blade}] : []), {t: me.spirits ? 'boon' : 'foecast', spell: spirits, on: [key]}, {t: 'endturn'}];
    [here, state] = was; steps.length = was[2];
  }
  if (me.blade && !worded && !later && !busy.bonus && !(cast1 && (hurt || busy.leveled))) { steps.push({t: 'blade', aim: me.blade}); if (cast1) worded = true; }
  // MD-196: a healer among the monsters sees to a friend, or itself, at a third of its hit points or less, when it can get there this turn.
  const cure = !worded && !me.routed && !busy.action && (me.casts || []).find(s => s.kind === 'heal'); if (cure) {
    const f = k => k === key ? me.hp / me.maxHp : fraction(state, k, opts.hp), beside = k => k === key || gap(here, state.pos[k], distOf(g)) <= cure.range;
    for (const k of (me.mends || []).filter(k => (k === key || !apart(state, key, k)) && f(k) <= .35).sort((a, b) => f(a) - f(b) || (a < b ? -1 : 1))) {
      if (!beside(k)) { const p = approach(state, key, k, cure.range, speed, diag); if (!p || p.ft > speed) continue; move(p, speed); if (!beside(k)) continue; }
      return [...steps, {t: 'foecast', spell: cure, on: [k]}, {t: 'endturn'}];
    }
  }
  // MD-231: an acolyte's Bless, early in a fight, on whoever of its own stands nearest to the foes.
  const bless = !worded && !hurt && g.enc && g.enc.round <= 2 && !busy.action && !busy.bspell && (me.casts || []).find(s => s.boon === 'bless'); if (bless) {
    const on = [key, ...alliesOf(state, key)].filter(k => !spellsOn(g, k).bless && (k === key || (gap(here, state.pos[k], distOf(g)) <= bless.range && clear(g.map, here, state.pos[k], distOf(g))))).map(k => ({k, d: Math.min(...foes.map(f => gap(state.pos[k], g.pos[f], distOf(g))))})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1)).slice(0, bless.many).map(x => x.k);
    if (on.length > 1) return [...steps, {t: 'foecast', spell: bless, on}, {t: 'endturn'}];
  }
  // MD-194: a friend is dissolving in a cube: whoever can stand the acid gets there and pulls. It takes the action.
  if (key[0] === 'c' && !me.formed && !hurt && !pos.in && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action) for (const s of stuckFriends(g, key)) {
    if (me.hp <= Math.ceil(average(s.dmg)) || !(s.down || fraction(state, s.k, opts.hp) <= .75)) continue;
    const beside = () => gap(here, state.pos[s.by], distOf(g)) <= 5; if (!beside()) { const p = approach(state, key, s.by, 5, speed, diag); if (!p || p.ft > speed) continue; move(p, speed); if (!beside()) continue; }
    return [...steps, {t: 'pull', target: s.k}, {t: 'endturn'}];
  }
  // 0b. MD-28: what the class can do. One of them takes the bonus action.
  const power = kind => (me.powers || []).find(p => p.kind === kind && !powerWhy(g, key, p)), quick = p => { if (!p || worded) return false; const nf = nearest(g, key, foes);
    if (p.kind === 'rage') { if (hurt || !nf || nf.d > (me.speed ?? 30) + 5) return false; steps.push({t: 'power', power: p.id}); return true; }
    if (p.kind === 'heal') { if (me.hp > me.maxHp / 2) return false; steps.push({t: 'power', power: p.id}); return true; }
    const to = powerTargets(g, key, p).filter(x => (g.npcs || {})[x.k] ? g.npcs[x.k].mode === 'fight' : true).map(x => ({k: x.k, d: Math.min(...foes.map(f => gap(g.pos[x.k], g.pos[f], distOf(g))))})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1))[0];   // whoever is nearest to the foes
    if (!to) return false; steps.push({t: 'power', power: p.id, target: to.k}); return true; };
  quick(power('rage')) || quick(power('heal')) || quick(power('die'));
  // MD-52: Wild Shape with a fight close at hand and better numbers in the beast (botrun.js). Not with a friend to patch up: a beast casts nothing. It takes the action; the walk is the beast's.
  const change = me.beast && !worded && !woundedAlly && power('shape');
  if (change && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action && nearest(g, key, foes).d <= me.beast.speed + 10) {
    steps.push({t: 'power', power: change.id, target: me.beast.name}); const f = nearest(g, key, foes); if (f.d > 5) { const p = approach(state, key, f.k, 5, me.beast.speed, diag); if (p) move(p, me.beast.speed); }
    return [...steps, {t: 'endturn'}];
  }
  const act = (kind, least) => { const p = !worded && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action && power(kind); return p && (p.n ?? 0) >= least ? [...steps, {t: 'power', power: p.id, kind}, {t: 'endturn'}] : null; };   // MD-50: Channel Divinity takes the action
  const divine = act('share', Math.max(6, Math.ceil(me.maxHp / 3))) || act('turn', 2); if (divine) return divine;
  // MD-52: Sacred Weapon early in a fight worth it: three foes or more, or two that cannot be reached this turn anyway. It takes the action, the walk is still free.
  const far = nearest(g, key, foes).d > speed + 5, shine = g.enc && g.enc.round <= 2 && !hurt && (foes.length >= 3 || (foes.length === 2 && far)) && !spellsOn(g, key)['sacred-weapon'] && act('sacred', 0);
  if (shine) { steps.push(shine[shine.length - 2]); const f = nearest(g, key, foes); if (f.d > 5) { const p = approach(state, key, f.k, 5, speed, diag); if (p) move(p, speed); } return [...steps, {t: 'endturn'}]; }
  const touch = power('touch'); if (touch && hurt) return [...steps, {t: 'power', power: touch.id, target: key}, {t: 'endturn'}];
  if (touch && woundedAlly) {
    if (gap(here, state.pos[woundedAlly.k], distOf(g)) > 5) { const p = approach(state, key, woundedAlly.k, 5, speed, diag); if (p && p.ft <= speed) move(p, speed); }
    if (gap(here, state.pos[woundedAlly.k], distOf(g)) <= 5) return [...steps, {t: 'power', power: touch.id, target: woundedAlly.k}, {t: 'endturn'}];
  }
  // MD-140: healing by one, two or three actions. Three when it helps three friends and no foe is near enough to have a share; two from where it stands, or after a walk; a touch when that is all there is time for.
  const mend = power('mend'); if (mend) {
    const f = k => k === key ? me.hp / me.maxHp : fraction(state, k, opts.hp), [touchIt, throwIt, burst] = mend.ways, can = n => affords(g, key, n), at = (c, k, ft) => k === key || (gap(c, state.pos[k], distOf(g)) <= ft && clear(g.map, c, state.pos[k], distOf(g)));
    const hurtOnes = [key, ...patientsOf(state, key)].map(k => ({k, f: f(k)})).filter(x => x.f <= 0.5).sort((a, b) => a.f - b.f || (a.k < b.k ? -1 : 1)), one = hurtOnes[0], use = (w, k) => [...steps, {t: 'power', power: mend.id, kind: 'mend', acts: w.acts, target: k}];
    if (hurtOnes.filter(x => at(here, x.k, burst.range)).length >= 3 && can(burst.acts) && !foes.some(k => at(here, k, burst.range))) return [...use(burst, one.k), {t: 'endturn'}];
    if (one) {
      const reach = w => { if (at(here, one.k, w.range)) return can(w.acts); if (!can(w.acts + 1)) return false; const p = approach(state, key, one.k, w.range, speed, diag); return !!p && p.ft <= speed && move(p, speed) > 0; };
      const w = [throwIt, touchIt].find(reach); if (w) { steps.push(...use(w, one.k).slice(steps.length)); if (!steps.some(s => s.t === 'move')) strike(); return [...steps, {t: 'endturn'}]; }
    }
  }
  // MD-50: Cunning Action, Step of the Wind: Dash or Disengage for the bonus action, where nothing else has taken it.
  const fast = a => { const p = (me.powers || []).find(q => q.kind === 'quick' && q.acts.includes(a) && (q.left === undefined || q.left > 0)); return p && !worded && !steps.some(s => s.t === 'power') && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).bonus ? {bonus: true, ...(p.left === undefined ? {} : {pay: p.id})} : null; };
  // 1. Badly hurt and not a lone last stand: break away (disengage, then run); a support with a heal tries that first.
  if (hurt && opts.retreat !== false) {
    if (role === 'support' && me.heal && !worded && !me.routed && (nearest(state, key, foes) || {d: 99}).d > 5) {   // a healer nobody stands next to stays and heals whoever is lowest (a fallen ally, or itself), instead of running
      const f = k => k === key ? me.hp / me.maxHp : isOut(state, k) ? 0 : (opts.hp && opts.hp[k]) ?? 1;
      const pick = [key, ...Object.keys(state.pos).filter(k => k !== key && isMonsterKey(k) === isMonsterKey(key) && !(state.dying && state.dying[k] && state.dying[k].st === 'dead'))]
        .filter(k => state.pos[k] && !apart(state, key, k) && f(k) <= 0.35 && gap(here, state.pos[k], distOf(g)) <= me.heal.range).sort((a, b) => f(a) - f(b))[0];
      if (pick) return [...steps, {t: 'heal', target: pick, heal: me.heal.key}, {t: 'endturn'}];
    }
    // PD-366: toward a way out at full speed: Disengage when a foe is next to us, else Dash. Out of everyone's reach it waits. MD-264: a hero hemmed in slips out to where fewer can follow; cornered for good, it fights on below.
    const off = wayOut(state.map, here, foes.map(k => state.pos[k]), others(state, key), null, 2, distOf(g)), w = off || (!isMonsterKey(key) ? breakOut(state.map, here, foes.map(k => state.pos[k]), others(state, key), alliesOf(state, key).map(k => state.pos[k]), speed, distOf(g)) : null);
    if (w === 'safe' || (!w && me.routed && (nearest(state, key, foes) || {d: 99}).d > 30)) return [...steps, {t: 'endturn', ...(me.routed ? {away: true} : {})}];   // MD-132: whoever lost heart does not come back from the far corner; out of reach counts as running, so it is soon gone
    if (w) {
      const nr = near(), close = nr && nr.d <= 5, slip = close && isMonsterKey(key) && fast('disengage'), budget = (close && !slip) || w.ft <= speed ? speed : speed * 2, n = steps.length;   // MD-163: a goblin slips away and still has its action to run
      if (close) steps.push({t: 'disengage', ...(slip || {})}); if (budget > speed) steps.push({t: 'dash'});
      if (move(w, budget)) { steps[steps.length - 1].flee = true; return [...steps, {t: 'endturn'}]; }
      steps.length = n;
    }
  }
  // 2. Support: a wounded ally in heal range (or reachable) gets the action.
  if (role === 'support' && me.heal && !worded) {
    const wounded = patientsOf(state, key).map(k => ({k, f: fraction(state, k, opts.hp)})).filter(a => a.f <= 0.5).sort((a, b) => a.f - b.f)[0];
    if (wounded) {
      const gapNow = gap(here, state.pos[wounded.k], distOf(g));
      if (gapNow > me.heal.range) { const p = approach(state, key, wounded.k, me.heal.range, speed, diag); if (p) move(p, speed); }
      if (gap(here, state.pos[wounded.k], distOf(g)) <= me.heal.range) { steps.push({t: 'heal', target: wounded.k, heal: me.heal.key}); return [...steps, {t: 'endturn'}]; }
    }
  }
  // 2a. MD-50: Bless early in a fight, on whoever stands nearest to the foes.
  if (me.boon && !worded && !hurt && g.enc && g.enc.round <= 2 && !((g.enc.acts || {})[key] || {}).action) {
    const on = spellTargets(state, key, me.boon).filter(x => !spellsOn(g, x.k).bless && !((g.npcs || {})[x.k] && g.npcs[x.k].mode !== 'fight')).map(x => ({k: x.k, d: Math.min(...foes.map(f => gap(state.pos[x.k], g.pos[f], distOf(g))))})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1)).slice(0, me.boon.many).map(x => x.k);
    if (on.length > 1) return [...steps, {t: 'boon', spell: me.boon, on}, {t: 'endturn'}];
  }
  // 2b. A healing potion in the pack goes to a badly hurt ally next to us (or one we can walk up to), unless we are in trouble ourselves.
  if (me.potion && woundedAlly && !hurt) {
    if (gap(here, state.pos[woundedAlly.k], distOf(g)) > 5) { const p = approach(state, key, woundedAlly.k, 5, speed, diag); if (p) move(p, speed); }
    if (gap(here, state.pos[woundedAlly.k], distOf(g)) <= 5) { steps.push({t: 'give', target: woundedAlly.k}); return [...steps, {t: 'endturn'}]; }
  }
  // 2b'. MD-141: a spell, where it does more than the weapon: from here, or after one walk. With an action left and a foe at their side whoever fights by spells steps away.
  const mine = (me.spells || []).filter(s => s.acts && (!s.level || s.slots.length)).map(s => s.kind === 'attack' ? {...s, bonus: ((me.attacks || []).find(a => a.key === s.key) || {}).bonus || 0} : s); if (mine.length) {
    const left = [3, 2, 1].find(n => affords(g, key, n)) || 0, look = acts => bestCast(state, key, mine, {acts, hp: opts.hp, focus: aimed, immune: opts.immune, tough: opts.tough, thrift: me.thrift}), foe = near(), blade = Math.max(...atks.map(a => a.bonus || 0)), arm = atk && foe && foe.d <= rangeOf(atk) + (left > 2 ? speed : 0) ? strikeWorth(blade) : 0;
    let c = look(left), walked = false; const was = [here, state, steps.length];
    if (!c && !arm && left > 2 && foe && speed > 0) { const far = Math.max(...mine.map(s => s.range)), p = approach(state, key, foe.k, far, speed, diag); if (p && p.ft <= speed && move(p, speed)) { walked = true; c = look(left - 1); } if (!c) { [here, state] = was; steps.length = was[2]; } }
    if (c && c.worth > arm) {
      const {worth: _w, ...cast} = c; steps.push(c.spell.kind === 'attack' ? {t: 'attack', target: c.on[0], attack: c.spell.key} : {t: 'cast', ...cast});
      if (!walked && left - c.acts > 0) { if (role !== 'support' && foe && foe.d <= 5 && speed > 0) { const w = away(state, key, awake(state, key), speed, diag); if (w) move(w, speed); } else if (option()) strike(); }
      return [...steps, {t: 'endturn'}];
    }
  }
  // 2d. MD-150: a breath weapon, from here or after a walk, where it does more than the blows would.
  if (me.areas && me.areas.length && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action) {
    const look = () => bestArea(state, key, me.areas, {immune: opts.immune}), foe = near(), was = [here, state, steps.length], per = a => average(a.dmg) + (a.plus || []).reduce((n, x) => n + average(x.damage), 0), blows = typeof me.multi === 'number' ? me.multi : Array.isArray(me.multi) ? Math.max(...me.multi.map(w => w.length)) : 1;
    const arm = foe && atks.some(a => foe.d <= rangeOf(a) + speed) ? Math.max(...atks.map(per)) * blows * .6 : 0; let c = look(), path = null;
    if (foe && speed > 0) for (const ft of new Set([Math.max(...me.areas.map(s => s.size)), 10, 5])) {
      const p = approach(state, key, foe.k, ft, speed, diag); if (!p || p.ft > speed) continue; if (move(p, speed)) { const x = look(); if (x && x.worth > (c ? c.worth : 0) + 2) { c = x; path = steps.at(-1); } } [here, state] = was; steps.length = was[2]; }
    if (c && c.worth > arm) return [...steps, ...(path ? [path] : []), {t: 'breath', spell: c.spell, area: c.area}, {t: 'endturn'}];
  }
  // MD-203: a shield of faith goes on whoever has the most foes at their side: {k, n}.
  const faithOn = shield => { const beside = k => foes.filter(f => gap(state.pos[k], state.pos[f], distOf(g)) <= 5).length; return [key, ...alliesOf(state, key)].filter(k => k === key || (gap(here, state.pos[k], distOf(g)) <= shield.range && clear(g.map, here, state.pos[k], distOf(g)))).filter(k => !spellsOn(g, k)['shield-of-faith'] && !((g.npcs || {})[k] && g.npcs[k].mode !== 'fight')).map(k => ({k, n: beside(k), f: k === key ? me.hp / me.maxHp : fraction(state, k, opts.hp)})).sort((a, b) => b.n - a.n || a.f - b.f || (a.k < b.k ? -1 : 1))[0]; };
  // 2e. MD-167: a monster's spell, the same way. It walks for one only when that is well worth it.
  // MD-204: a hero's damage spells too; no slot for a last foe who is nearly down.
  const spent = !!((g.enc && g.enc.acts && g.enc.acts[key]) || {}).bspell || worded, harm = (me.casts || me.harm || []).filter(s => !['heal', 'blade', 'boon'].includes(s.kind) && !(s.kind === 'area' && s.boon) && !(spent && s.level) && !(me.harm && s.level && foes.length === 1 && ((opts.hp || {})[foes[0]] ?? 1) <= .35)), slow = spent || hurt ? [] : me.hinder || [], all = [...harm, ...slow]; if (all.length && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).action) {
    const look = () => { const a = harm.length ? bestSpell(state, key, harm, {hp: opts.hp, focus: aimed, immune: opts.immune}) : null, b = slow.length ? bestHinder(state, key, slow, {hp: opts.hp, points: me.points, immune: opts.immune, tough: opts.tough}) : null; return b && (!a || b.worth > a.worth) ? b : a; }, foe = near(), was = [here, state, steps.length], per = a => (average(a.dmg) + (a.plus || []).reduce((n, x) => n + average(x.damage), 0)) * Math.max(.05, Math.min(.95, ((a.bonus || 0) + 5) / 20)), blows = typeof me.multi === 'number' ? me.multi : Array.isArray(me.multi) ? Math.max(...me.multi.map(w => w.length)) : 1;
    const arm = foe && atks.some(a => foe.d <= rangeOf(a) + speed) ? Math.max(...atks.map(per)) * blows : 0; let c = look(), path = null;
    if (foe && speed > 0) for (const ft of new Set([Math.max(...all.map(s => s.range || s.size)), 30, 5])) {
      const p = approach(state, key, foe.k, ft, speed, diag); if (!p || (p.ft > speed && c)) continue; if (move(p, speed)) { const x = look(); if (x && x.worth > (c ? c.worth : 0) + 2) { c = x; path = steps.at(-1); } } [here, state] = was; steps.length = was[2]; }
    const faith = c && c.worth > arm && me.casts && !c.spell.level && !spent && !busy.bonus && !busy.leveled && !steps.some(s => s.bonus || s.t === 'blade') && (me.wards || {})['shield-of-faith'], under = faith && (foes.length > 1 || ((opts.hp || {})[foes[0]] ?? 1) > .5) && faithOn(faith);   // MD-231: beside a cantrip the bonus action is free for it
    if (c && c.worth > arm) return [...steps, ...(path ? [path] : []), ...(under && under.n ? [{t: 'ward', boon: 'shield-of-faith', spell: faith, on: under.k}] : []), me.casts ? {t: 'foecast', spell: c.spell, on: c.on, ...(c.area ? {area: c.area} : {})} : c.spell.kind === 'attack' ? {t: 'attack', target: c.on[0], attack: c.spell.key} : {t: 'cast', spell: c.spell, at: c.spell.at, dmg: c.spell.dmg, on: c.on, ...(c.area ? {area: c.area} : {})}, {t: 'endturn'}];
  }
  const n0 = near();
  if (hands.length && !freeUsed && !held.length) {   // 2c. Empty hands: draw before anything else (the free interaction)
    const c = spare.filter(h => h.need <= 2 - shieldNeed).sort((a, b) => role === 'ranged' ? (b.ranged - a.ranged) || b.range - a.range : (a.ranged - b.ranged) || b.reach - a.reach)[0];
    if (c) { steps.push({t: 'hands', drop: [], draw: c.id, names: names([], c)}); freeUsed = true; atks = [asAttack(c)]; atk = atks[0]; }
  }
  // 3. Ranged: do not stand in melee; step back first (disengage), then shoot.
  if (role === 'ranged' && atk && atk.ranged && n0 && n0.d <= 5) {   // Disengage is an action, so it cannot be followed by a shot: use a melee weapon when there is one, else step back (it may be hit for it) and shoot
    let blade = atks.find(a => !a.ranged && n0.d <= (a.reach || 5));
    if (!blade && hands.length && !freeUsed) {   // PD-365: drop the bow (free) and draw a melee weapon (the turn's free interaction)
      const c = spare.filter(h => !h.ranged && h.need <= 2 - shieldNeed)[0];
      if (c) { steps.push({t: 'hands', drop: held.map(h => h.id), draw: c.id, names: names(held, c)}); freeUsed = true; atks = [asAttack(c)]; blade = atks[0]; }
    }
    if (blade) { steps.push({t: 'attack', target: n0.k, attack: blade.key}); return [...steps, {t: 'endturn'}]; }
    const w = away(state, key, awake(state, key), Math.min(speed, 15), diag);
    if (w) { const b = fast('disengage'); if (b) steps.push({t: 'disengage', ...b}); move(w, 15); }
  }
  // 4. Close the distance: walk, and dash when a normal move would not arrive.
  const beside = near(), walk = aimed && atk && approach(state, key, aimed, rangeOf(atk.thrown ? {reach: atk.reach} : atk), speed, diag), told = !!walk && (!beside || beside.d > 5 || walk.ft <= speed);   // MD-59: to the one they were told to go for; not past somebody at their side when it is too far for this turn
  let gate = null; const n1 = told ? {k: aimed, d: gap(here, state.pos[aimed], distOf(g))} : beside, side = n1 && flankWay(state, key, awake(state, key).filter(k => !told || k === aimed).filter(k => !(some.length && dud(k, atk || {}))), atk, speed, diag);
  const spot = !side && atk && atk.ranged && !me.formed && !g.pos[key].big && speed > 0 && beside && beside.d > 5 && !steps.some(s => s.t === 'move') ? post(state, key, awake(state, key), c => { const o = option(c), at = o && atks.find(a => a.key === o.attack); return at && at.ranged && (!told || o.target === aimed) ? o : null; }, speed, diag) : null;   // MD-112
  if (side) move(side, speed);
  else if (spot) move(spot, speed);
  else if (n1 && atk && whyNot(g.map, here, state.pos[n1.k], atk, false, distOf(g))) {
    const p = approach(known(), key, n1.k, rangeOf(atk.thrown ? {reach: atk.reach} : atk), speed, diag); let hope = null;
    if (p) {
      if (p.ft > speed) { const cut = trim(known(), key, p, speed, diag), end = cut.length ? landed(known().map, here, cut[cut.length - 1], others(state, key)) : here; if (p.ft <= speed * 2 && (!option(end) || (isMonsterKey(key) && !atk.ranged && fast('dash')))) { const b = fast('dash'); steps.push({t: 'dash', ...(b || {})}); speed *= 2; dashed = !b; } }   // a javelin thrown on the way beats a dash, unless the dash costs no action (MD-163: an orc)
      if (stalk(p, speed)) return steps;
    } else if ((key[0] === 'c' || me.doors) && speed > 0 && !option() && (gate = doorWay(known(), key, awake(state, key), speed, diag))) {   // MD-146
      if (gate.path.length && stalk({path: gate.path, ft: speed}, speed)) return steps;
      return [...steps, ...(cheb(here, gate.door) <= (here.sz || 1) * 5 ? [{t: 'door', ...gate.door}, {t: 'on', ...gate.door}] : []), {t: 'endturn'}];
    } else if (key[0] === 'c' && speed > 0 && !option() && (hope = hopeWay(state, key, awake(state, key), rangeOf(atk.thrown ? {reach: atk.reach} : atk), speed, diag))) {   // MD-294
      move(hope, speed); const at = {x: here.x, y: here.y}, end = hope.path.at(-1), there = !end || (end.x === at.x && end.y === at.y);
      if (there && hope.door) return [...steps, {t: 'door', ...hope.door}, {t: 'on', ...hope.door}, {t: 'endturn'}];
      if (there && speed - gone >= 5) return [...steps, {t: 'on', ...at, look: true}, {t: 'endturn'}];
    } else if (isMonsterKey(key) && speed > 0 && !option()) {
      const o = noWay(known(), key, awake(state, key), rangeOf(atk.thrown ? {reach: atk.reach} : atk), speed, diag);
      if (o && o.path) { if (o.path.ft > speed) { steps.push({t: 'dash'}); speed *= 2; dashed = true; } if (stalk(o.path, speed)) return steps; }
      else if (o && o.dodge) return [...steps, {t: 'dodge'}, {t: 'endturn'}];
    }
  }
  // MD-52: Patient Defense. With several foes at its side a monk would rather be hard to hit than strike once more: hurt, or three of them.
  const beset = () => { const n = awake(state, key).filter(k => gap(here, state.pos[k], distOf(g)) <= 5).length; return n >= 3 || (n === 2 && me.hp <= me.maxHp / 2); };
  const struck = (!dashed || rulesetOfTable(g).turn.dashStrikes) && strike(), guard = beset() && fast('dodge'); if (guard) steps.push({t: 'dodge', ...guard});
  if (struck) { if (me.twin && atk && !atk.ranged && !steps.some(s => s.bonus)) steps.push({t: (me.powers || []).some(p => p.kind === 'flurry' && p.left > 0) ? 'flurry' : 'second'}); const more = (me.powers || []).find(p => p.kind === 'again' && p.left > 0); if (more && !((g.enc && g.enc.acts && g.enc.acts[key]) || {}).surged && (foes.length > 1 || me.hp <= me.maxHp / 2)) steps.push({t: 'power', power: more.id}); }   // Dash was the action
  // MD-163: Nimble Escape. With two foes or more at its side a goblin strikes, then slips off with what is left of its walk.
  if (struck && isMonsterKey(key) && speed - gone >= 10 && awake(state, key).filter(k => gap(here, state.pos[k], distOf(g)) <= 5).length > 1) { const b = !steps.some(s => s.bonus) && fast('disengage'), w = b && away(state, key, awake(state, key), speed - gone, diag); if (w) { steps.push({t: 'disengage', ...b}); move(w, speed - gone); } }
  // MD-189: a berserker throws caution to the wind when it is about to strike in melee, unless it has advantage anyway; a gnoll that drops somebody bites the next one.
  const blow = steps.find(s => s.t === 'attack'), arm1 = blow && (me.attacks || []).find(a => a.key === blow.attack), close = !!arm1 && !arm1.ranged && gap(here, state.pos[blow.target], distOf(g)) <= (arm1.reach || 5);
  // MD-190: a barbarian does it with Strength, and while it can take what comes back: raging (half of it) down to a quarter of its hit points, else above half; never with three foes at its side.
  const raging = !!(((g.boons || {})[key]) || {}).rage || steps.some(s => s.t === 'power' && (me.powers || []).some(p => p.kind === 'rage' && p.id === s.power));
  const bold = isMonsterKey(key) || (!!arm1 && arm1.str && me.hp > me.maxHp * (raging ? .25 : .5) && awake(state, key).filter(k => gap(here, state.pos[k], distOf(g)) <= 5).length < 3);
  // MD-203: a spell for the bonus action where nothing better takes it, in a fight that will last: a hunter's mark or divine favor before the blow; a shield of faith on whoever has the most foes at their side.
  const acts = (g.enc && g.enc.acts && g.enc.acts[key]) || {}, W = me.wards, last = foes.length > 1 || ((opts.hp || {})[foes[0]] ?? 1) > .5;
  if (W && !me.formed && !worded && !acts.bonus && !acts.leveled && !steps.some(s => s.bonus || s.t === 'blade' || (s.t === 'power' && (me.powers || []).some(p => p.id === s.power && p.kind !== 'again')))) {
    const mark = W['hunters-mark'], favor = W['divine-favor'], shield = W['shield-of-faith'], arms = blow && !(arm1 && (arm1.spell || arm1.slot));
    const ward = (boon, spell, on) => { const i = blow ? steps.indexOf(blow) : steps.length; steps.splice(i, 0, {t: 'ward', boon, spell, on}); for (let j = steps.length; j--;) if (['second', 'flurry'].includes(steps[j].t)) steps.splice(j, 1); };
    if (mark && arms && (mark.free || last) && gap(here, state.pos[blow.target], distOf(g)) <= mark.range) ward('hunters-mark', mark, blow.target);
    else if (favor && arms && last) ward('divine-favor', favor, key);
    else if (shield && last) {
      const to = faithOn(shield);
      if (to && to.n >= (favor ? 2 : 1)) ward('shield-of-faith', shield, to.k);
    }
  }
  if (close && me.reckless && bold && mayReckless(g, key) && !edges(state, key, blow.target).adv.length) steps.unshift({t: 'reckless'});
  if (close && me.rampage) steps.push({t: 'rampage'});
  return [...steps, {t: 'endturn'}];
}

/** MD-146 (owner): not every monster can open a door: it takes hands and a little wit. `info`: pd.monsterInfo's. */
const HANDS = new Set(['humanoid', 'giant', 'fiend', 'fey', 'celestial', 'undead']), PAWS = /hound|dog|nightmare|pegasus|unicorn|couatl|wisp|warhorse/i, HANDY = /minotaur|centaur|doppelganger|medusa|lamia|drider|mephit|azer|efreeti|djinni|salamander/i;
export const opensDoors = info => !!info && ((info.mods || {}).int ?? -5) >= -3 && (HANDS.has(info.kind) ? !PAWS.test(info.name || '') : HANDY.test(info.name || ''));
/** MD-146: nobody can be got at, but there is a shut door on the way to them (not a locked one): {path: the squares up to it, door: {x, y}}, or null. */
export function doorWay(g, key, foes, speed, diag) {
  const me = g.pos[key], sz = me.sz || 1; if (me.big || !g.map.cells.includes('D')) return null;
  const free = {...g, map: {...g.map, cells: g.map.cells.map(c => c === 'D' ? 'O' : c)}};
  for (const {k} of foes.map(k => ({k, d: gap(me, g.pos[k], distOf(g))})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1))) {
    const p = approach(free, key, k, 5, speed, diag), path = []; if (!p) continue;
    for (const c of p.path) { for (let y = c.y; y < c.y + sz; y++) for (let x = c.x; x < c.x + sz; x++) if (g.map.cells[y * g.map.w + x] === 'D') return {path, door: {x, y}}; path.push(c); }
  }
  return null;
}

const over = (map, c, sz, f) => { for (let y = c.y; y < c.y + sz; y++) for (let x = c.x; x < c.x + sz; x++) if (f(map.cells[y * map.w + x])) return {x, y}; return null; };
/** Would any of a body of `sz` at `c` stand where the party has not looked? */
const unlit = (map, c, sz) => !!over(map, c, sz, k => k === 'u');
/** MD-294 (owner): a hero sees a foe, say through a gap, and knows no way there: what nobody has looked at yet may well be floor. {path: the known squares up to where the dark begins, ft, door?: a shut one they come to first}, or null: nowhere to go for a better look. */
export function hopeWay(g, key, foes, reach, speed, diag) {
  const me = g.pos[key], sz = me.sz || 1, D = distOf(g); if (me.big || !g.map.cells.includes('u')) return null;
  for (const shut of [false, true]) {   // a way without doors first
    const free = {...g, map: {...g.map, cells: g.map.cells.map(c => c === 'u' ? 'o' : shut && c === 'D' ? 'O' : c)}};
    for (const {k} of foes.map(k => ({k, d: gap(me, g.pos[k], D)})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1))) {
      const p = approach(free, key, k, reach, speed, diag), path = []; if (!p) continue; let door = null;
      for (const c of p.path) { door = over(g.map, c, sz, q => q === 'D'); if (door || unlit(g.map, c, sz)) break; path.push({x: c.x, y: c.y}); }
      if (path.length || door) return {path, ft: path.length ? pathCost(g.map, me, path, others(g, key), diag, 0, D).ft : 0, ...(door ? {door} : {})};
    }
  }
  return null;
}
/** MD-77: a monster with no way to its nearest foe. Another foe it can get to; else, when only its own side is in the way (standing, not a body: that stays), up close behind them; else out of the foes' line of sight.
    {path: findPath's or null, dodge: nowhere to go and in somebody's sight}; null = it is hidden already. */
export function noWay(g, key, foes, reach, speed, diag) {
  const pos = g.pos[key], D = distOf(g), byWay = foes.map(k => ({k, d: gap(pos, g.pos[k], D)})).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1));
  for (const {k} of byWay.slice(1)) { const p = approach(g, key, k, reach, speed, diag); if (p) return {path: p}; }
  const own = {...g, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => k === key || isMonsterKey(k) !== isMonsterKey(key) || isOut(g, k)))}, cells = [...walks(g.map, pos, others(g, key), speed * 2, D).values()].filter(c => !Object.entries(g.pos).some(([k, o]) => k !== key && overlaps(c.x, c.y, sizeAt(pos, c), o)));
  const best = (list, worth) => { let b = null; for (const c of list) { const w = worth(c); if (!b || w < b.w || (w === b.w && c.ft < b.c.ft)) b = {c, w}; } return b && b.c.ft ? {path: findPath(g.map, pos, {x: b.c.x, y: b.c.y}, others(g, key), diag, 0, undefined, D)} : null; };
  for (const {k} of byWay) if (approach(own, key, k, reach, speed, diag)) return best(cells.filter(c => c.ft <= speed), c => gap({...c, sz: pos.sz}, g.pos[k], D)) || {path: null};
  const seen = c => foes.some(k => clear(g.map, g.pos[k], {...c, sz: pos.sz}, D)); if (!seen(pos)) return null;
  return best(cells.filter(c => !seen(c)), c => c.ft) || {path: null, dodge: true};
}

/** Free-movement phase (no tracked turns): a bot queues one step toward the nearest hidden or visible point of interest `goal` ({x, y}), if any. */
export function wander(g, key, goal, diag = '555') {
  const me = g.pos[key]; if (!me || !goal || !g.map) return null;
  const p = findPath(g.map, me, goal, others(g, key), diag, 0, undefined, distOf(g));
  return p ? p.path.slice(0, 6) : null;
}
