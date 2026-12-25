/* MD-50: class features that work on several creatures at once (the kinds `turn` and `share`: Turn Undead, Turn the Unholy, Preserve Life), and MD-52 the other Channel Divinity, `sacred`. Whom they reach and how they are done; no DOM. What a character has comes from the rule set (host powersOf). */
import { gap, clear, distOf } from './range.js';
import { out, nameOf, powerWhy } from './powers.js';
import { spellsOn } from './boons.js';
import { areaFor } from './burst.js';
import { castTemplate } from './castrun.js';

const base = k => k.slice(2).replace(/\s+\d+$/, '');
const inReach = (g, key, k, ft) => k === key || (gap(g.pos[key], g.pos[k], distOf(g)) <= ft && (!g.map || clear(g.map, g.pos[key], g.pos[k], distOf(g))));
/** The foes of the kind it works on, near enough and in sight, that are not turned yet. */
export const turnable = (g, key, p, pd) => !g.pos[key] || !pd || !pd.monsterInfo ? [] : Object.keys(g.pos).filter(k => k[0] === 'm' && !out(g, k) && !spellsOn(g, k).turned && inReach(g, key, k, p.range) && [].concat(p.foe).includes((pd.monsterInfo(base(k)) || {}).kind)).sort((a, b) => gap(g.pos[key], g.pos[a], distOf(g)) - gap(g.pos[key], g.pos[b], distOf(g)) || (a < b ? -1 : 1)).slice(0, 8);
const hpOn = (g, k) => k[0] === 'n' ? ((g.npcs || {})[k] || {}).hp : ((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {card: {}}).card || {}).hp;
/** Who gets how much of a pool that heals up to half of the maximum: the fallen first, then the worst hurt. [{k, n}] */
export function shares(g, key, p) {
  let left = p.pool || 0; if (!g.pos[key]) return [];
  return Object.keys(g.pos).filter(k => k[0] !== 'm' && ((g.dying || {})[k] || {}).st !== 'dead' && inReach(g, key, k, p.range)).map(k => ({k, hp: hpOn(g, k)})).filter(x => x.hp && x.hp.max).map(x => ({k: x.k, f: Math.max(0, x.hp.cur ?? x.hp.max) / x.hp.max, room: Math.floor(x.hp.max / 2) - Math.max(0, x.hp.cur ?? x.hp.max)}))
    .filter(x => x.room > 0).sort((a, b) => a.f - b.f || (a.k < b.k ? -1 : 1)).map(x => { const n = Math.min(left, x.room); left -= n; return {k: x.k, n}; }).filter(x => x.n > 0);
}
export const isChannel = p => ['turn', 'share', 'sacred'].includes(p.kind);
/** Why it cannot be used now, or ''. */
export const channelWhy = (g, key, p, pd) => powerWhy(g, key, p) || (p.kind === 'turn' && !turnable(g, key, p, pd).length ? `No ${[].concat(p.foe).join(' or ')} within ${p.range} ft.` : p.kind === 'share' && !shares(g, key, p).length ? `Nobody within ${p.range} ft is below half their HP.` : p.kind === 'sacred' && spellsOn(g, key)['sacred-weapon'] ? 'Your weapon already shines.' : '');
/** Use it: pay, tell, and lay the saves or give the healing (`heal(k, n)`). Returns why not, or ''. */
export function doChannel(t, g, key, p, { pd, heal }) {
  const why = channelWhy(g, key, p, pd); if (why) return why; const foes = p.kind === 'turn' ? turnable(g, key, p, pd) : [], list = p.kind === 'share' ? shares(g, key, p) : [];
  if (!(pd.usePower(key.slice(2), p.id, 1) || {}).ok) return 'That cannot be used now.';
  t.submit('g/power', { key, kind: p.kind, name: p.name });
  if (p.kind === 'sacred') t.submit('g/boon', { key, name: 'sacred-weapon', on: [key] });
  for (const k of foes) castTemplate(t, { ...areaFor(g.pos[k], { r: 0 }), by: key, spell: p.name, save: p.save, dc: p.dc, on: k, boon: 'turned', ...(p.destroy ? { destroy: p.destroy } : {}) });
  for (const x of list) heal(x.k, x.n, `${nameOf(g, key)}'s ${p.name} heals ${x.k === key ? 'themselves' : nameOf(g, x.k)}`);
  return '';
}
