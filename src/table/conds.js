/* PD-421, PD-420: conditions the table itself puts on a creature for the length of a fight: the DM's pick in the fight list, a grapple that comes with a hit, a failed save. Pure (no DOM, no dice).
   They live in g.enc.stance[key].conds = {poisoned: {by, src, save, dc, again}, grappled: {by, dc, ft, also: ['restrained']}, ...}; a sheet or a tracker row keeps its own (stance.js condsIn reads all three).
   A grapple holds as long as the one that holds is up, able to act and within `ft`. `again`: the save is repeated at the end of each of its turns (`on`: that turn has begun, `due`: the card is still to be laid). */
import { kindName } from './kinds.js';   // MD-285
import { gap, distOf } from './range.js';
import { houseRule } from './allow.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { spellConds, tearable } from './boons.js';

/** 5e's list, for the screens. Who checks a mark asks the table's rules (rulesetOfTable(g).conditions, MD-15). */
export const TABLE_CONDS = rulesetOfTable(null).conditions.LIST;
const raw = (g, k) => ((((g.enc || {}).stance || {})[k] || {}).conds) || {};
const up = (g, k) => !!g.pos[k] && !((g.enc.down || {})[k]) && !(g.dying && g.dying[k]);
/** Does this mark still hold? Only a grapple by somebody can end by itself. */
export const holds = (g, k, name, c) => rulesetOfTable(g).conditions.holds(name, c, ft => up(g, c.by) && !!g.pos[k] && gap(g.pos[k], g.pos[c.by], distOf(g)) <= ft, () => [...Object.keys(raw(g, c.by)), ...spellConds(g, c.by)]);
/** The marks that hold on a creature: {name: mark}. */
export const marksOn = (g, k) => Object.fromEntries(Object.entries(raw(g, k)).filter(([n, c]) => holds(g, k, n, c)));
/** Their names, with what comes along (grappled and restrained). */
export const namesOn = (g, k) => [...new Set([...((g.pos[k] || {}).in ? (swallowsOf(g, g.pos[k].in) || {}).conds || rulesetOfTable(g).conditions.INSIDE : []), ...Object.entries(marksOn(g, k)).flatMap(([n, c]) => [n, ...(c.also || [])]), ...spellConds(g, k)])];   // MD-186: and what comes of being swallowed
/** MD-186: what the monster swallows or engulfs and how (threat.swallows), or null. */
export const swallowsOf = (g, by) => (String(by)[0] === 'm' && rulesetOfTable(g).threat.swallows(kindName(g, by))) || null;
/** What somebody can break out of with an action: {by, dc}, `gut` when it is a monster's body (MD-187), `str` when only Strength counts. Null for none. */
export function gripOf(g, k) { const c = marksOn(g, k).grappled; if (c && c.dc) return c; const V = tearable(g, k); if (V) return { dc: V.dc, str: true, spell: V.name }; const by = (g.pos[k] || {}).in, S = by && swallowsOf(g, by); return S && S.esc ? { by, dc: S.esc, gut: true, str: !!S.str, dire: !S.open } : null; }
/** Whoever `by` holds in a grapple. */
export const heldBy = (g, by) => Object.keys((g.enc || {}).stance || {}).filter(k => (marksOn(g, k).grappled || {}).by === by);
/** Why this attack cannot be made on `target`, or '': "the snake can't constrict another target" while its grapple holds somebody (P26-1). Its other attacks stay open; one whose text only limits the grapple (a crab's two claws) does too. */
export function gripWhy(g, key, target, at) {
  if (!at || !rulesetOfTable(g).conditions.onlyOne(at.rider)) return '';
  const k = heldBy(g, key).find(x => x !== target && [undefined, at.label].includes(marksOn(g, x).grappled.src)); if (!k || heldBy(g, key).includes(target)) return '';
  const c = k[0] === 'c' && Object.values(g.cards || {}).find(x => x.card && x.card.cid === k.slice(2)); return `it already holds ${k[0] === 'c' ? (c && c.card.name) || 'somebody' : k.slice(2)}`;
}
/** A mark as it comes in an op, checked; null when it is none. */
export const cleanMark = (d, g = null) => rulesetOfTable(g).conditions.clean(d);
/** What the words of an attack put on whoever it hits: {grapple: {dc, also, one}} at once, {cond, again} on a failed save. */
export const fromRider = (text, hasSave, g = null) => rulesetOfTable(g).conditions.fromRider(text, hasSave);
/** Do the words of an attack leave this one alone (an elf and a ghoul's claws)? */
export const spared = (text, who, g = null) => rulesetOfTable(g).conditions.spared(text, who);
/** Does the straight line between the middles of `a` and `b` pass through opposite sides or corners of `q`? The grid rule for flanking, for any size. */
export function opposite(a, b, q) {
  const mid = p => [p.x + (p.sz || 1) / 2, p.y + (p.sz || 1) / 2], [ax, ay] = mid(a), [bx, by] = mid(b), s = q.sz || 1; let t0 = 0, t1 = 1;
  for (const [o, d, lo] of [[ax, bx - ax, q.x], [ay, by - ay, q.y]]) { if (Math.abs(d) < 1e-9) { if (o <= lo || o >= lo + s) return false; continue; } const u = (lo - o) / d, v = (lo + s - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
  if (t1 - t0 < 1e-9) return false;
  const near = (v, w) => Math.abs(v - w) < 1e-6, across = (o, d, lo) => { const p = o + d * t0, r = o + d * t1; return (near(p, lo) && near(r, lo + s)) || (near(p, lo + s) && near(r, lo)); };
  return across(ax, bx - ax, q.x) || across(ay, by - ay, q.y);
}
/** Does flanking count at this table: by its rules, or by the house rule? */
export const flanking = g => rulesetOfTable(g).check.flanks || houseRule(g, 'flank') === 'adv';
/** Is somebody of `key`'s side, able to fight, next to `target`? */
export function palBeside(g, key, target, able = () => true) {
  const q = g.pos[target], foe = k => k[0] === 'm'; return !!q && Object.keys(g.pos).some(k => k !== key && k !== target && foe(k) === foe(key) && (k[0] !== 'n' || ((g.npcs || {})[k] || {}).mode === 'fight') && up(g, k) && able(k) && gap(g.pos[k], q, distOf(g)) <= 5);
}
/** Who flanks `target` together with `key`, for a melee attack `at`: the friend's key or ''. Both stand next to it, on opposite sides, and the friend can fight. Off in 5e unless the house rule is on. */
export function flankedBy(g, key, target, at, able = () => true) {
  const p = g.pos[key], q = g.pos[target]; if (!flanking(g) || !p || !q || !at || at.ranged || gap(p, q, distOf(g)) > 5) return '';
  const foe = k => k[0] === 'm', fights = k => k[0] !== 'n' || ((g.npcs || {})[k] || {}).mode === 'fight';
  return Object.keys(g.pos).find(k => k !== key && k !== target && foe(k) === foe(key) && fights(k) && up(g, k) && able(k) && gap(g.pos[k], q, distOf(g)) <= 5 && opposite(p, g.pos[k], q)) || '';
}
/** Does a hero or an ally miss any hit points? From what the table shares. */
const wounded = (g, k) => { const hp = k[0] === 'n' ? ((g.npcs || {})[k] || {}).hp : ((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {card: {}}).card || {}).hp; return !!hp && (hp.cur ?? hp.max) < hp.max; };
/** What a monster's traits add to its attack (PD-420): why it has advantage, extra damage, and the save of a charge. `run`: its last straight stretch this turn, {dx, dy, ft}. */
export function tacticsFor(g, key, target, at, tactics, run, able = () => true) {
  const o = { adv: [], plus: [], charge: null }, p = g.pos[key], q = g.pos[target]; if (flankedBy(g, key, target, at, able)) o.adv.push('flanking');
  if (p && q && ((g.enc || {}).stance || {})[key]?.reckless && g.enc.order[g.enc.turn] === key && !at.ranged && (key[0] === 'm' || at.str) && gap(p, q, distOf(g)) <= (at.reach || 5)) o.adv.push('reckless');   // MD-189; a hero with Strength only (MD-190)
  if (!tactics || !p || !q) return o;
  const pal = (tactics.pack || tactics.martial) && Object.keys(g.pos).some(k => k !== key && k[0] === key[0] && up(g, k) && able(k) && gap(g.pos[k], q, distOf(g)) <= 5);
  if (pal && tactics.pack) o.adv.push('Pack Tactics'); if (pal && tactics.martial) o.plus.push({ damage: tactics.martial, type: at.type || 'weapon', why: 'Martial Advantage' });
  if (tactics.frenzy && !at.ranged && gap(p, q, distOf(g)) <= (at.reach || 5) && wounded(g, target)) o.adv.push('Blood Frenzy');   // MD-163
  if (tactics.first && g.enc && g.enc.phase === 'combat' && g.enc.round === 1 && g.enc.order[g.enc.turn] === key && g.enc.order.indexOf(target) > g.enc.turn) o.adv.push('Assassinate');   // MD-191
  const c = tactics.charge; if (!c || !run || run.ft < c.ft || !String(at.label || '').toLowerCase().includes(c.with.replace(/s$/, ''))) return o;
  const n = c.ft / 5, back = { ...p, x: p.x - run.dx * n, y: p.y - run.dy * n }; if (gap(back, q, distOf(g)) - gap(p, q, distOf(g)) < c.ft) return o;   // straight toward it
  if (c.damage) o.plus.push({ damage: c.damage, type: c.type, why: c.name }); o.charge = c; return o;
}
/** The last straight stretch of a move, added to the one before it when the direction is the same. */
export function runOf(from, path, was) { let r = was || null, p = from; for (const s of path) { const dx = s.x - p.x, dy = s.y - p.y; r = r && r.dx === dx && r.dy === dy ? { ...r, ft: r.ft + 5 } : { dx, dy, ft: 5 }; p = s; } return r; }
