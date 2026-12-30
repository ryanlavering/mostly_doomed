/* MD-60: a boss before a new level (owner, 2026-12-24): one large enemy with a few helpers, in the next new scene once half the living party or more is a fight away from a level. Once per level.
   What the DM's device knows of it stays there: who has had theirs, and which token leads, until the party sees it. */
import { scenesFor, dueLevel } from './trail.js';
import { houseRule } from './allow.js';

const KEY = t => 'md.table.boss.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
const living = g => Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => c.card);

/** Is a boss due? `left(cid)`: the XP missing to the next level, null when not known; `fight`: what a boss fight brings each; `had`: {cid: the level at which they had theirs}. Pure. */
export function bossDue(g, { left = () => null, fight = 0, had = {} } = {}) {
  if (houseRule(g, 'boss') === 'off') return false;
  const near = c => {
    const lv = c.level || 1; if (had[c.cid] >= lv || dueLevel(g, c.cid)) return false;
    const n = left(c.cid); if (Number.isFinite(n) && n <= 0) return false;   // the level is there to be taken
    const by = ((g.trail || {}).by || {})[c.cid], miles = houseRule(g, 'mile') !== 'off' && by && by.lv === lv && !by.due && by.n + 1 >= scenesFor(lv);
    return !!miles || (Number.isFinite(n) && n <= fight);
  }, l = living(g);
  return l.length > 0 && l.filter(near).length * 2 >= l.length;
}
export const bossNow = (t, g, pd, fight) => bossDue(g, { left: cid => pd && pd.xpLeft ? pd.xpLeft(cid) : null, fight, had: load(t).had || {} });
/** It stands in the scene, still unseen: `key` is its token. Only one the party has seen counts as theirs (MD-201): who left before that meets another. */
export function bossLaid(t, g, key) { keep(t, { had: load(t).had || {}, key }); }
export const LEADS = 'leads the enemies here';
/** The party sees it: the log says so, once, and a banner on every device (cheer.js). */
export function tickBoss(t, g) {
  if (!g.enc) return; const r = load(t); if (!r.key || !(g.pos || {})[r.key]) return;
  keep(t, { had: { ...r.had, ...Object.fromEntries(living(g).map(c => [c.cid, c.level || 1])) } }); const w = LEADS;
  t.submit('g/elog', { text: `${r.key.slice(2)} ${w}.`, ev: { k: 'cond', t: r.key, w } });
}
