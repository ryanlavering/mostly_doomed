/* PD-421, PD-420: conditions the table itself puts on a creature for the length of a fight: the DM's pick in the fight list, a grapple that comes with a hit, a failed save. Pure (no DOM, no dice).
   They live in g.enc.stance[key].conds = {poisoned: {by, src, save, dc, again}, grappled: {by, dc, ft, also: ['restrained']}, ...}; a sheet or a tracker row keeps its own (stance.js condsIn reads all three).
   A grapple holds as long as the one that holds is up, able to act and within `ft`. `again`: the save is repeated at the end of each of its turns (`on`: that turn has begun, `due`: the card is still to be laid). */
import { gap } from './range.js';

export const TABLE_CONDS = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
const LOST = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'], ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const raw = (g, k) => ((((g.enc || {}).stance || {})[k] || {}).conds) || {};
const up = (g, k) => !!g.pos[k] && !((g.enc.down || {})[k]) && !(g.dying && g.dying[k]);
/** Does this mark still hold? Only a grapple by somebody can end by itself. */
export const holds = (g, k, name, c) => name !== 'grappled' || !c.by || (up(g, c.by) && !!g.pos[k] && gap(g.pos[k], g.pos[c.by]) <= (c.ft || 5) && !Object.keys(raw(g, c.by)).some(n => LOST.includes(n)));
/** The marks that hold on a creature: {name: mark}. */
export const marksOn = (g, k) => Object.fromEntries(Object.entries(raw(g, k)).filter(([n, c]) => holds(g, k, n, c)));
/** Their names, with what comes along (grappled and restrained). */
export const namesOn = (g, k) => [...new Set(Object.entries(marksOn(g, k)).flatMap(([n, c]) => [n, ...(c.also || [])]))];
/** Whoever `by` holds in a grapple. */
export const heldBy = (g, by) => Object.keys((g.enc || {}).stance || {}).filter(k => (marksOn(g, k).grappled || {}).by === by);
/** Why this attack cannot be made on `target`, or '': "the snake can't constrict another target" while its grapple holds somebody (P26-1). Its other attacks stay open; one whose text only limits the grapple (a crab's two claws) does too. */
export function gripWhy(g, key, target, at) {
  if (!at || !/\bgrappled\b[\s\S]*can't [^.]*\banother target/i.test(String(at.rider || ''))) return '';
  const k = heldBy(g, key).find(x => x !== target && [undefined, at.label].includes(marksOn(g, x).grappled.src)); if (!k || heldBy(g, key).includes(target)) return '';
  const c = k[0] === 'c' && Object.values(g.cards || {}).find(x => x.card && x.card.cid === k.slice(2)); return `it already holds ${k[0] === 'c' ? (c && c.card.name) || 'somebody' : k.slice(2)}`;
}
/** A mark as it comes in an op, checked; null when it is none. */
export function cleanMark(d) {
  const name = String(d.name || '').toLowerCase(); if (!TABLE_CONDS.includes(name)) return null; const c = {};
  if (typeof d.by === 'string' && /^[cmn]:.{1,38}$/.test(d.by)) c.by = d.by; if (typeof d.src === 'string' && d.src.trim()) c.src = d.src.trim().slice(0, 40);
  if (Number.isInteger(d.dc) && d.dc >= 1 && d.dc <= 30) c.dc = d.dc; if (Number.isInteger(d.ft) && d.ft >= 5 && d.ft <= 60) c.ft = d.ft;
  const also = (Array.isArray(d.also) ? d.also : []).filter(x => TABLE_CONDS.includes(x) && x !== name && x !== 'prone').slice(0, 3); if (also.length) c.also = also;
  if (d.again === true && ABIL.includes(d.save) && c.dc) Object.assign(c, { save: d.save, again: true });
  return [name, c];
}
/** What the words of an attack put on whoever it hits: {grapple: {dc, also, one}} at once, {cond, again} on a failed save. */
export function fromRider(text, hasSave) {
  const s = String(text || ''), o = {}, m = /\bgrappled \(escape DC (\d+)\)/i.exec(s);
  if (m) o.grapple = { dc: +m[1], also: /\brestrained\b[^.]*until|until this grapple ends, the (?:target|creature) is restrained/i.test(s) ? ['restrained'] : [], one: /already (?:constricting|grappling)|can't [^.]*\b(?:another target|other targets)/i.test(s) };
  if (!hasSave) return o;
  const c = /saving throw[^.]*? (?:or|and) (?:be|become) (poisoned|paralyzed|stunned|blinded|frightened|restrained|petrified|unconscious)\b/i.exec(s) || /On a failed save, [^.]*\bis (restrained|paralyzed|poisoned|stunned|blinded)\b/i.exec(s);
  if (c) { o.cond = c[1].toLowerCase(); if (/can repeat the saving throw at the end of each of its turns/i.test(s)) o.again = true; }
  return o;
}
/** What a monster's traits add to its attack (PD-420): why it has advantage, extra damage, and the save of a charge. `run`: its last straight stretch this turn, {dx, dy, ft}. */
export function tacticsFor(g, key, target, at, tactics, run, able = () => true) {
  const o = { adv: [], plus: [], charge: null }, p = g.pos[key], q = g.pos[target]; if (!tactics || !p || !q) return o;
  const pal = (tactics.pack || tactics.martial) && Object.keys(g.pos).some(k => k !== key && k[0] === key[0] && up(g, k) && able(k) && gap(g.pos[k], q) <= 5);
  if (pal && tactics.pack) o.adv.push('Pack Tactics'); if (pal && tactics.martial) o.plus.push({ damage: tactics.martial, type: at.type || 'weapon', why: 'Martial Advantage' });
  const c = tactics.charge; if (!c || !run || run.ft < c.ft || !String(at.label || '').toLowerCase().includes(c.with.replace(/s$/, ''))) return o;
  const n = c.ft / 5, back = { ...p, x: p.x - run.dx * n, y: p.y - run.dy * n }; if (gap(back, q) - gap(p, q) < c.ft) return o;   // straight toward it
  if (c.damage) o.plus.push({ damage: c.damage, type: c.type, why: c.name }); o.charge = c; return o;
}
/** The last straight stretch of a move, added to the one before it when the direction is the same. */
export function runOf(from, path, was) { let r = was || null, p = from; for (const s of path) { const dx = s.x - p.x, dy = s.y - p.y; r = r && r.dx === dx && r.dy === dy ? { ...r, ft: r.ft + 5 } : { dx, dy, ft: 5 }; p = s; } return r; }
