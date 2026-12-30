/* MD-186: swallowed whole. Whoever a monster swallows (threat.swallows) stays on the map in the monster's own space and goes where it goes: `g.pos[k].in` = the monster's key, `maw` = the same on the monster itself.
   Nothing passes between inside and outside (`sealed` in src/map/path.js, which every reach, line and area asks); what being in there does to them is the rules' conditions.INSIDE (conds.js namesOn). `at` = the turn it happened on: the acid waits for the next one.
   They come out prone next to it: spat out (g/spit), or when the monster is down or gone, or the fight is over. Pure; the acid and the monster's save are gutrun.js's, on the DM's device.
   Ops, the DM's: g/swallow {key: the monster, target}, g/spit {key: the monster}. */
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isOut, openCell, dropAll, tidOf } from './encounter.js';
import { besideSpot } from './npc.js';
import { heldBy } from './conds.js';
import { dropStance, lieProne } from './stance.js';
import { whyNot, distOf } from './range.js';
import { tell } from './events.js';

const fighting = g => !!g.enc && g.enc.phase === 'combat';
const cardOf = (g, k) => (Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {}).card || {};
const nameOf = (g, k) => k[0] === 'c' ? cardOf(g, k).name || '?' : k.slice(2);
/** What the monster swallows and how, or null. */
export const swallowsOf = (g, by) => (isMonsterKey(by) && rulesetOfTable(g).threat.swallows(by.slice(2).replace(/\s+\d+$/, ''))) || null;
/** Whom it has inside. */
export const insideOf = (g, by) => Object.keys(g.pos).filter(k => g.pos[k].in === by);
/** Could it swallow `k` now: on its feet, small enough, room for one more, and held by it (or a save decides)? */
export function canSwallow(g, by, k) {
  const S = swallowsOf(g, by), p = g.pos[k]; if (!S || !fighting(g) || !p || !g.pos[by] || p.in || isMonsterKey(k) || isOut(g, k) || isOut(g, by)) return false;
  return S.fits(k[0] === 'c' ? cardOf(g, k).species : '') && !(S.one && insideOf(g, by).length) && (!!S.save || heldBy(g, by).includes(k));
}
/** Is this the attack it swallows with? */
export const isBite = (S, at) => !!S && /^bite\b/i.test(String((at && at.label) || ''));
/** The one to swallow this turn, for a monster whose Swallow is all it does then: {target, attack} or null. */
export function preyOf(g, by, attacks) {
  const S = swallowsOf(g, by), at = S && S.alone && (attacks || []).find(a => isBite(S, a)); if (!at || !g.map) return null;
  const k = heldBy(g, by).find(x => canSwallow(g, by, x) && !whyNot(g.map, g.pos[by], g.pos[x], at, false, distOf(g))); return k ? { target: k, attack: at.key } : null;
}
function swallow(g, by, k) {
  if (!canSwallow(g, by, k)) return g; const m = g.pos[by];
  g = dropStance(dropAll(g, k), k); const { [k]: _c, ...carry } = g.carry || {}, pos = { ...g.pos };
  for (const w of Object.keys(carry)) if (carry[w] === k) { delete carry[w]; if (pos[w]) pos[w] = { ...pos[w], ...besideSpot({ ...g, pos }, pos[k], openCell) }; }
  pos[k] = { ...pos[k], x: m.x, y: m.y, in: by, at: tidOf(g) }; pos[by] = { ...m, maw: by };
  return tell({ ...g, carry, pos, oa: (g.oa || []).filter(o => o.reactor !== k && o.mover !== k) }, `${nameOf(g, by)} swallows ${nameOf(g, k)} whole.`, { k: 'cond', a: by, t: k, w: 'swallows' });
}
const bare = p => { const { in: _i, at: _a, ...rest } = p; return rest; };
function letOut(g, k, at, how) {
  const pos = { ...g.pos, [k]: bare(g.pos[k]) }; pos[k] = { ...pos[k], ...besideSpot({ ...g, pos }, at, openCell, true) };
  const o = lieProne({ ...g, pos }, k), w = how === 'spat' ? 'is spat out' : how === 'dead' ? `crawls out of ${g.pos[k].in.slice(2)}` : 'is free again';
  return tell(o, `${nameOf(g, k)} ${w}.`, { k: 'cond', t: k, w });
}
/** After every op: a failed save swallows; whoever is inside goes along, or comes out. */
export function runGut(was, g, op) {
  if (g === was) return g;
  if (g.tpl !== was.tpl) for (const e of g.tpl || []) if (e.swallow && e.on && e.saves[e.on] === false && ((was.tpl || []).find(x => x.id === e.id) || { saves: {} }).saves[e.on] !== false) g = swallow(g, e.by, e.on);
  if (g.pos === was.pos && g.enc === was.enc) return g;
  for (const k of Object.keys(g.pos)) {
    const p = g.pos[k], by = p.in, m = by && g.pos[by]; if (!by) continue;
    if (op.k === 'g/move' && op.d && op.d.forced === true && op.d.key === k) { g = { ...g, pos: { ...g.pos, [k]: bare(p) } }; continue; }   // the DM drags them out
    if (!fighting(g) || !m || isOut(g, by)) { g = letOut(g, k, m || was.pos[by] || p, (fighting(g) && (g.enc.down || {})[by]) || (op.k === 'g/down' && op.d && op.d.key === by && op.d.fled !== true) ? 'dead' : ''); continue; }
    if (p.x !== m.x || p.y !== m.y) g = { ...g, pos: { ...g.pos, [k]: { ...p, x: m.x, y: m.y } } };
  }
  for (const k of Object.keys(g.pos)) if (!!g.pos[k].maw !== insideOf(g, k).length > 0) { const { maw: _m, ...rest } = g.pos[k]; g = { ...g, pos: { ...g.pos, [k]: _m ? rest : { ...rest, maw: k } } }; }
  return g;
}
export function reduceGut(g, op, dm) {
  if (op.k !== 'g/swallow' && op.k !== 'g/spit') return undefined;
  const d = op.d || {}, key = typeof d.key === 'string' ? d.key : ''; if (op.a !== dm || !fighting(g) || !g.pos[key]) return g;
  switch (op.k) {
    case 'g/swallow': return typeof d.target === 'string' ? swallow(g, key, d.target) : g;
    case 'g/spit': return insideOf(g, key).reduce((o, k) => letOut(o, k, o.pos[key], 'spat'), g);
  }
}
/** What of it a saved place keeps. */
export const gutOf = q => ({ ...(typeof q.in === 'string' && isMonsterKey(q.in) ? { in: q.in, ...(Number.isInteger(q.at) ? { at: q.at } : {}) } : {}), ...(typeof q.maw === 'string' ? { maw: q.maw } : {}) });
